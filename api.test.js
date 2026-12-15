// npm test — 메모리 DB로 API 전체 흐름을 확인한다 (todo.db는 건드리지 않음)
process.env.DB_PATH = ':memory:';
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('./server');

test('할 일 CRUD + 태그 + 검증', async t => {
  const server = app.listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}/api/todos`;
  const call = async (method, path = '', body) => {
    const res = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    });
    return { status: res.status, body: res.status === 204 ? null : await res.json() };
  };

  // 추가: 공백 정리, # 떼기, 중복 태그 합치기
  const a = await call('POST', '', { title: '  AI 공부하기 ', due_date: '2026-12-16', tags: ['#공부', 'AIFFEL', '공부'] });
  assert.equal(a.status, 201);
  assert.equal(a.body.title, 'AI 공부하기');
  assert.equal(a.body.done, false);
  assert.deepEqual(a.body.tags.map(x => x.name), ['AIFFEL', '공부']);

  // 같은 이름 태그는 같은 색을 다시 쓴다
  const b = await call('POST', '', { title: '운동하기', tags: ['공부', '운동'] });
  const color = name => b.body.tags.find(x => x.name === name).color;
  assert.equal(color('공부'), a.body.tags.find(x => x.name === '공부').color);
  assert.notEqual(color('운동'), color('공부'));

  // 수정: 완료, 마감일 지우기, 태그 통째로 바꾸기
  const u = await call('PATCH', `/${a.body.id}`, { done: true, due_date: null, tags: ['일'] });
  assert.equal(u.status, 200);
  assert.equal(u.body.done, true);
  assert.equal(u.body.due_date, null);
  assert.deepEqual(u.body.tags.map(x => x.name), ['일']);
  assert.equal(u.body.title, 'AI 공부하기'); // 안 보낸 칸은 그대로

  // 목록
  const list = await call('GET');
  assert.equal(list.body.length, 2);

  // 잘못된 입력은 400
  for (const bad of [{ title: '   ' }, { title: 'x'.repeat(201) }, { title: 'x', due_date: '2026-02-30' },
                     { title: 'x', due_date: '2026-2-3' }, { title: 'x', tags: ['a'.repeat(21)] },
                     { title: 'x', tags: Array.from({ length: 11 }, (_, i) => `t${i}`) }, { title: 'x', parent_id: 999 }])
    assert.equal((await call('POST', '', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await call('PATCH', `/${a.body.id}`, { done: 'yes' })).status, 400);

  // 하위 할 일은 1단계 깊이까지
  const child = await call('POST', '', { title: '수업 듣기', parent_id: a.body.id });
  assert.equal(child.status, 201);
  assert.equal((await call('POST', '', { title: '손자', parent_id: child.body.id })).status, 400);

  // 오늘 할 일 순서: ids 순서대로 sort_order가 0, 1, 2…
  assert.equal((await call('PUT', '/order', { ids: [b.body.id, a.body.id, child.body.id] })).status, 204);
  const order = Object.fromEntries((await call('GET')).body.map(x => [x.id, x.sort_order]));
  assert.deepEqual([order[b.body.id], order[a.body.id], order[child.body.id]], [0, 1, 2]);
  for (const bad of [{}, { ids: 'x' }, { ids: [1, 1] }, { ids: [1.5] }])
    assert.equal((await call('PUT', '/order', bad)).status, 400, JSON.stringify(bad));

  // 삭제: 하위 할 일도 함께 지워진다. 없는 할 일은 404
  assert.equal((await call('DELETE', `/${a.body.id}`)).status, 204);
  assert.deepEqual((await call('GET')).body.map(x => x.id), [b.body.id]);
  assert.equal((await call('DELETE', `/${a.body.id}`)).status, 404);
  assert.equal((await call('PATCH', '/999', { done: true })).status, 404);
});
