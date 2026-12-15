try { process.loadEnvFile(); } catch {} // .env가 없으면 기본값으로 실행
const path = require('path');
const express = require('express');
const db = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

class BadRequest extends Error {}
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

// 요청 본문을 검사해서 DB에 넘길 값만 골라낸다. creating이면 title이 필수.
function parseTodo(body, creating) {
  const out = {};
  if (creating || 'title' in body) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 1 || title.length > 200) throw new BadRequest('제목은 1~200자여야 합니다');
    out.title = title;
  }
  if ('done' in body) {
    if (typeof body.done !== 'boolean') throw new BadRequest('done은 true/false여야 합니다');
    out.done = body.done;
  }
  if ('due_date' in body) {
    if (body.due_date !== null && !(typeof body.due_date === 'string' && isDate(body.due_date)))
      throw new BadRequest('마감일은 YYYY-MM-DD 형식이어야 합니다');
    out.due_date = body.due_date;
  }
  if ('tags' in body) {
    if (!Array.isArray(body.tags)) throw new BadRequest('tags는 배열이어야 합니다');
    const names = [...new Set(body.tags.map(t => (typeof t === 'string' ? t.trim().replace(/^#+/, '').trim() : '')))];
    if (names.some(n => n.length < 1 || n.length > 20)) throw new BadRequest('태그 이름은 1~20자여야 합니다');
    if (names.length > 10) throw new BadRequest('태그는 할 일 하나에 10개까지입니다');
    out.tags = names;
  }
  if (creating && body.parent_id != null) {
    const parent = Number.isInteger(body.parent_id) && db.getTodo(body.parent_id);
    if (!parent) throw new BadRequest('부모 할 일이 없습니다');
    if (parent.parent_id !== null) throw new BadRequest('하위 할 일 밑에는 하위 할 일을 만들 수 없습니다');
    out.parent_id = body.parent_id;
  }
  return out;
}

const idOf = req => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new BadRequest('잘못된 id입니다');
  return id;
};

app.get('/api/todos', (req, res) => res.json(db.listTodos()));

app.post('/api/todos', (req, res) => res.status(201).json(db.addTodo(parseTodo(req.body ?? {}, true))));

app.patch('/api/todos/:id', (req, res) => {
  const todo = db.updateTodo(idOf(req), parseTodo(req.body ?? {}, false));
  todo ? res.json(todo) : res.status(404).json({ error: '할 일을 찾을 수 없습니다' });
});

// 오늘 할 일 순서 저장: { ids: [3, 1, 2] } → 위에서부터 이 순서
app.put('/api/todos/order', (req, res) => {
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || ids.length > 1000 || !ids.every(Number.isInteger) || new Set(ids).size !== ids.length)
    throw new BadRequest('ids는 중복 없는 정수 배열이어야 합니다');
  db.reorderTodos(ids);
  res.status(204).end();
});

app.delete('/api/todos/:id', (req, res) => {
  db.deleteTodo(idOf(req)) ? res.status(204).end() : res.status(404).json({ error: '할 일을 찾을 수 없습니다' });
});

app.use((err, req, res, next) => {
  if (err instanceof BadRequest) return res.status(400).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: '잘못된 JSON입니다' });
  console.error(err);
  res.status(500).json({ error: '서버 오류' });
});

if (require.main === module) {
  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log(`Todo 앱: http://localhost:${port}`));
}

module.exports = app;
