try { process.loadEnvFile(); } catch {} // .env가 없으면 db.js가 안내 메시지와 함께 멈춘다
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const db = require('./db');

const app = express();
// 보안 헤더 (X-Powered-By 숨김, 클릭재킹·MIME 스니핑 방지, CSP: 스크립트·글꼴은 이 서버 것만)
app.use(helmet({
  contentSecurityPolicy: { directives: { 'script-src': ["'self'"], 'font-src': ["'self'"], 'img-src': ["'self'", 'data:'] } },
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API 문서 (Swagger UI): http://localhost:3000/api-docs
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(require('./openapi.json'), { customSiteTitle: 'Todo Tada! API' }));

// 로그인·가입 시도 제한: 같은 IP에서 1분에 10번까지 (비밀번호 무작위 대입 방지)
app.use('/api/auth', rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: '로그인 시도가 너무 많습니다. 1분 뒤에 다시 시도해 주세요' },
}));

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = message => new HttpError(400, message);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

// 요청 본문을 검사해서 DB에 넘길 값만 골라낸다. creating이면 title이 필수.
async function parseTodo(token, body, creating) {
  const out = {};
  if (creating || 'title' in body) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 1 || title.length > 200) throw bad('제목은 1~200자여야 합니다');
    out.title = title;
  }
  if ('done' in body) {
    if (typeof body.done !== 'boolean') throw bad('done은 true/false여야 합니다');
    out.done = body.done;
  }
  if ('due_date' in body) {
    if (body.due_date !== null && !(typeof body.due_date === 'string' && isDate(body.due_date)))
      throw bad('마감일은 YYYY-MM-DD 형식이어야 합니다');
    out.due_date = body.due_date;
  }
  if ('tags' in body) {
    if (!Array.isArray(body.tags)) throw bad('tags는 배열이어야 합니다');
    const names = [...new Set(body.tags.map(t => (typeof t === 'string' ? t.trim().replace(/^#+/, '').trim() : '')))];
    if (names.some(n => n.length < 1 || n.length > 20)) throw bad('태그 이름은 1~20자여야 합니다');
    if (names.length > 10) throw bad('태그는 할 일 하나에 10개까지입니다');
    out.tags = names;
  }
  if (creating && body.parent_id != null) {
    // 남의 할 일은 RLS가 숨기므로 "없음"과 똑같이 처리된다
    const parent = Number.isInteger(body.parent_id) && await db.getTodo(token, body.parent_id);
    if (!parent) throw bad('부모 할 일이 없습니다');
    if (parent.parent_id !== null) throw bad('하위 할 일 밑에는 하위 할 일을 만들 수 없습니다');
    out.parent_id = body.parent_id;
  }
  return out;
}

const idOf = req => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw bad('잘못된 id입니다');
  return id;
};

// ---- 로그인 (Supabase Auth가 처리. 비밀번호는 여기서 저장하지 않는다) ----
// 회원가입 비밀번호 조건 (화면 index.html의 PASSWORD_RULES와 같아야 한다)
const PASSWORD_RULES = [
  ['8자 이상', p => p.length >= 8],
  ['영문 대문자', p => /[A-Z]/.test(p)],
  ['영문 소문자', p => /[a-z]/.test(p)],
  ['숫자', p => /[0-9]/.test(p)],
  ['특수문자', p => /[^A-Za-z0-9\s]/.test(p)],
  ['공백 없음', p => p.length > 0 && !/\s/.test(p)],
];

// signingUp이면 비밀번호 조건을 모두 검사한다. 로그인은 이미 있는 계정이라 비어 있지만 않으면 된다.
function credentials(body, signingUp = false) {
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw bad('이메일 형식이 아닙니다');
  if (!password || password.length > 72) throw bad('비밀번호를 입력하세요 (72자 이하)');
  const missing = signingUp ? PASSWORD_RULES.filter(([, test]) => !test(password)).map(([label]) => label) : [];
  if (missing.length) throw bad(`비밀번호 조건을 만족하지 않습니다: ${missing.join(', ')}`);
  return [email, password];
}

app.post('/api/auth/signup', async (req, res) => {
  const result = await db.signUp(...credentials(req.body, true));
  // 이메일 인증이 켜져 있으면 토큰 없이 돌아온다
  res.status(201).json(result.access_token ? result : { ...result, message: '가입 확인 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인하세요' });
});

app.post('/api/auth/login', async (req, res) => res.json(await db.signIn(...credentials(req.body))));

// ---- 여기부터는 로그인한 사용자만 ----
app.use('/api/todos', (req, res, next) => {
  // 토큰이 맞는지는 Supabase가 요청마다 검사한다 (틀리면 아래 오류 처리에서 401)
  const token = req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new HttpError(401, '로그인이 필요합니다');
  req.token = token;
  next();
});

app.get('/api/todos', async (req, res) => res.json(await db.listTodos(req.token)));

app.post('/api/todos', async (req, res) =>
  res.status(201).json(await db.addTodo(req.token, await parseTodo(req.token, req.body ?? {}, true))));

app.patch('/api/todos/:id', async (req, res) => {
  const todo = await db.updateTodo(req.token, idOf(req), await parseTodo(req.token, req.body ?? {}, false));
  todo ? res.json(todo) : res.status(404).json({ error: '할 일을 찾을 수 없습니다' });
});

// 오늘 할 일 순서 저장: { ids: [3, 1, 2] } → 위에서부터 이 순서
app.put('/api/todos/order', async (req, res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length)
    throw bad('ids는 중복 없는 정수 배열이어야 합니다');
  await db.reorderTodos(req.token, ids);
  res.status(204).end();
});

app.delete('/api/todos/:id', async (req, res) => {
  (await db.deleteTodo(req.token, idOf(req))) ? res.status(204).end() : res.status(404).json({ error: '할 일을 찾을 수 없습니다' });
});

// Supabase 오류 코드 → 사용자에게 보여 줄 응답
const AUTH_ERRORS = {
  invalid_credentials: [401, '이메일 또는 비밀번호가 틀렸습니다'],
  email_not_confirmed: [403, '이메일 인증을 먼저 마쳐 주세요'],
  user_already_exists: [409, '이미 가입한 이메일입니다'],
  weak_password: [400, '비밀번호가 너무 약합니다'],
  over_email_send_rate_limit: [429, '인증 메일 발송 한도(시간당 몇 통)를 넘었습니다. 잠시 뒤에 다시 시도해 주세요'],
  over_request_rate_limit: [429, '요청이 너무 많습니다. 잠시 뒤에 다시 시도해 주세요'],
  email_address_invalid: [400, 'Supabase가 받지 않는 이메일 주소입니다. 실제로 메일을 받을 수 있는 주소를 쓰세요'],
};
const DB_ERRORS = {
  23514: [400, '입력값이 규칙에 맞지 않습니다'],   // CHECK 위반
  23503: [400, '연결할 할 일이나 태그가 없습니다'], // 외래 키 위반 (남의 할 일 포함)
  23505: [409, '이미 있는 값입니다'],              // UNIQUE 위반
  PGRST301: [401, '로그인이 만료되었습니다'],       // 토큰 만료
};

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: '잘못된 JSON입니다' });
  const known = err instanceof HttpError ? [err.status, err.message]
    : AUTH_ERRORS[err.code] || DB_ERRORS[err.code] || (err.status === 401 && [401, '로그인이 필요합니다']);
  if (known) return res.status(known[0]).json({ error: known[1] });
  console.error(err);
  res.status(500).json({ error: '서버 오류' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Todo Tada!: http://localhost:${port}`));
}

module.exports = app;
