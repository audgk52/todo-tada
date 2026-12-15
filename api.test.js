// npm test — 실제 Supabase에 테스트 계정 A, B로 로그인해서 계정 분리(RLS)를 확인한다.
// .env에 TEST_A_EMAIL, TEST_A_PASSWORD, TEST_B_EMAIL, TEST_B_PASSWORD가 없으면 건너뛴다.
try { process.loadEnvFile(); } catch {}
const test = require('node:test');
const assert = require('node:assert/strict');

const { TEST_A_EMAIL, TEST_A_PASSWORD, TEST_B_EMAIL, TEST_B_PASSWORD } = process.env;
const ready = TEST_A_EMAIL && TEST_A_PASSWORD && TEST_B_EMAIL && TEST_B_PASSWORD;

test('A의 할 일을 B가 보거나 바꾸거나 지울 수 없다', { skip: !ready && '.env에 TEST_A_*/TEST_B_* 계정이 없음' }, async t => {
  const app = require('./server');
  const server = app.listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}/api`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };
  const login = async (email, password) => {
    const r = await call('POST', '/auth/login', { email, password });
    assert.equal(r.status, 200, `${email} 로그인 실패: ${JSON.stringify(r.body)}`);
    return r.body.access_token;
  };
  const a = await login(TEST_A_EMAIL, TEST_A_PASSWORD);
  const b = await login(TEST_B_EMAIL, TEST_B_PASSWORD);

  // A가 할 일을 만든다
  const made = await call('POST', '/todos', { title: 'A의 비밀 할 일', due_date: '2026-12-16', tags: ['테스트'] }, a);
  assert.equal(made.status, 201);
  const id = made.body.id;
  try {

    // 토큰 없이: 401
    assert.equal((await call('GET', '/todos')).status, 401);
    assert.equal((await call('GET', '/todos', null, 'not-a-token')).status, 401);

    // B: 목록에 안 보이고, 수정·삭제는 404 (데이터가 반환되지 않음)
    assert.ok(!(await call('GET', '/todos', null, b)).body.some(x => x.id === id), 'B 목록에 A의 할 일이 보임');
    const patch = await call('PATCH', `/todos/${id}`, { title: 'B가 바꿈', done: true, tags: ['해킹'] }, b);
    assert.equal(patch.status, 404);
    assert.ok(!('title' in patch.body), '수정 응답에 데이터가 담겨 옴');
    assert.equal((await call('DELETE', `/todos/${id}`, null, b)).status, 404);
    await call('PUT', '/todos/order', { ids: [id] }, b);                                   // 순서를 바꾸려 해도
    assert.equal((await call('POST', '/todos', { title: '끼워넣기', parent_id: id }, b)).status, 400); // 하위로 끼어들 수도 없음

    // A: 원래 할 일이 그대로
    const mine = (await call('GET', '/todos', null, a)).body.find(x => x.id === id);
    assert.equal(mine.title, 'A의 비밀 할 일');
    assert.equal(mine.done, false);
    assert.equal(mine.sort_order, null);
    assert.deepEqual(mine.tags.map(x => x.name), ['테스트']);
  } finally {
    await call('DELETE', `/todos/${id}`, null, a); // 테스트로 만든 할 일 지우기 (서버가 꺼지기 전에)
  }
});
