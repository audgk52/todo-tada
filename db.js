// 2단계: Supabase(Postgres) 저장소. 1단계 SQLite 버전은 Git 첫 커밋에 있다.
// 이 파일은 서버에서만 실행된다. 접속 키는 .env에서 읽고 브라우저로 보내지 않는다.
const { createClient } = require('@supabase/supabase-js');

const URL = process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
if (!URL || !KEY) throw new Error('.env에 SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY를 넣어 주세요 (.env.example 참고)');

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const anon = createClient(URL, KEY, options);

// 요청마다 "그 사용자의 토큰"을 실은 클라이언트를 만든다. 그래야 Supabase가 RLS를 그 사용자 기준으로 적용한다.
// service_role(secret) 키는 RLS를 건너뛰므로 쓰지 않는다.
const as = token => createClient(URL, KEY, { ...options, global: { headers: { Authorization: `Bearer ${token}` } } });

class DbError extends Error {
  constructor(error, status) {
    super(error.message);
    this.code = error.code;
    this.status = error.status ?? status; // 401이면 토큰이 틀렸거나 만료됨
  }
}
const ok = ({ data, error, status }) => {
  if (error) throw new DbError(error, status);
  return data;
};

const COLS = 'id, title, done, due_date, parent_id, sort_order, created_at';
// 할 일과 붙은 태그를 요청 한 번에 함께 읽는다 (todo_tags → tags 외래 키를 따라감)
const WITH_TAGS = `${COLS}, todo_tags(tags(name, color))`;
const shape = ({ todo_tags, ...row }) => ({
  ...row,
  tags: todo_tags.map(x => x.tags).sort((a, b) => a.name.localeCompare(b.name)),
});

// ---- 로그인 ----
async function signUp(email, password) {
  const data = ok(await anon.auth.signUp({ email, password }));
  return { email: data.user?.email, access_token: data.session?.access_token ?? null };
}

async function signIn(email, password) {
  const data = ok(await anon.auth.signInWithPassword({ email, password }));
  return { email: data.user.email, access_token: data.session.access_token };
}

// ---- 할 일 ----
// 서버가 토큰을 따로 검사하지 않는다. Supabase(PostgREST)가 요청마다 토큰 서명을 검사하고,
// 틀리거나 만료됐으면 401을 돌려준다. 그래서 요청 한 번(왕복 0.3초 이상)을 아낀다.

// 태그 연결을 names 목록으로 통째로 바꾼다. 없는 태그는 새로 만든다. fresh면 지울 연결이 없다.
// ponytail: 여러 요청이라 중간에 실패하면 일부만 바뀔 수 있음. 필요해지면 Postgres 함수(RPC) 하나로 묶는다.
// 사용자가 입력한 태그 이름은 주소(URL)에 넣지 않는다. 내 태그를 전부 읽어 와서 코드에서 이름을 비교한다.
// (Supabase 앞단 방화벽이 URL 속 SQL처럼 생긴 글자를 차단하기 때문. 이름은 요청 본문(JSON)으로만 보낸다)
const myTags = async db => ok(await db.from('tags').select('id, name')); // RLS로 내 태그만, 사용자당 수십 개 수준
async function setTags(db, todoId, names, fresh = false) {
  const [, all] = await Promise.all([
    fresh ? null : db.from('todo_tags').delete().eq('todo_id', todoId).then(ok),
    names.length ? myTags(db) : [],
  ]);
  if (!names.length) return;
  const have = all.filter(t => names.includes(t.name));
  const missing = names.filter(n => !have.some(t => t.name === n));
  if (missing.length) {
    const made = ok(await db.from('tags')
      .upsert(missing.map((name, i) => ({ name, color: (all.length + i) % 8 })), { onConflict: 'user_id,name', ignoreDuplicates: true })
      .select('id, name'));
    have.push(...made);
    // 동시에 같은 태그가 만들어져 upsert가 건너뛴 경우를 위해 한 번 더 읽는다
    if (have.length < names.length) have.push(...(await myTags(db)).filter(t => missing.includes(t.name)));
  }
  const ids = [...new Set(names.map(n => have.find(t => t.name === n)?.id).filter(Boolean))];
  ok(await db.from('todo_tags').insert(ids.map(tag_id => ({ todo_id: todoId, tag_id }))));
}

async function listTodos(token) {
  return ok(await as(token).from('todos').select(WITH_TAGS)).map(shape);
}

async function getTodo(token, id, db = as(token)) {
  const row = ok(await db.from('todos').select(WITH_TAGS).eq('id', id).maybeSingle());
  return row ? shape(row) : null; // 없거나, 남의 할 일이라 RLS가 숨기면 null
}

async function addTodo(token, { title, due_date = null, parent_id = null, tags = [] }) {
  const db = as(token);
  const row = ok(await db.from('todos').insert({ title, due_date, parent_id }).select(WITH_TAGS).single());
  if (!tags.length) return shape(row); // 태그가 없으면 요청 1번으로 끝
  try {
    await setTags(db, row.id, tags, true);
  } catch (err) {
    await db.from('todos').delete().eq('id', row.id); // 태그 저장이 실패하면 반쯤 만든 할 일을 남기지 않는다
    throw err;
  }
  return getTodo(token, row.id, db);
}

// patch에 들어온 칸만 바꾼다. 없는 할 일이거나 남의 할 일이면 null.
async function updateTodo(token, id, patch) {
  const db = as(token);
  const cols = Object.fromEntries(['title', 'done', 'due_date'].filter(k => k in patch).map(k => [k, patch[k]]));
  const q = Object.keys(cols).length
    ? db.from('todos').update(cols).eq('id', id).select(WITH_TAGS)
    : db.from('todos').select(WITH_TAGS).eq('id', id);
  const [row] = ok(await q);
  if (!row) return null;
  if (!patch.tags) return shape(row); // 태그를 안 바꾸면 요청 1번으로 끝
  await setTags(db, id, patch.tags);
  return getTodo(token, id, db);
}

// 지운 행이 없으면(없거나 남의 할 일) false
async function deleteTodo(token, id) {
  return ok(await as(token).from('todos').delete().eq('id', id).select('id')).length > 0;
}

// ids 순서대로 sort_order를 0, 1, 2…로 매긴다. 남의 할 일은 RLS 때문에 바뀌지 않는다.
async function reorderTodos(token, ids) {
  const db = as(token);
  await Promise.all(ids.map(async (id, i) => ok(await db.from('todos').update({ sort_order: i }).eq('id', id))));
}

module.exports = { DbError, signUp, signIn, listTodos, getTodo, addTodo, updateTodo, deleteTodo, reorderTodos };
