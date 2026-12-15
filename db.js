// 1단계: SQLite 저장소. 2단계에서 이 파일만 Supabase 버전으로 교체한다.
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(process.env.DB_PATH || path.join(__dirname, 'todo.db'));
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

db.exec(`
CREATE TABLE IF NOT EXISTS todos (
  id         INTEGER PRIMARY KEY,
  title      TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  due_date   TEXT    CHECK (due_date IS NULL OR date(due_date) IS due_date),
  parent_id  INTEGER REFERENCES todos(id) ON DELETE CASCADE,
  sort_order INTEGER,  -- 오늘 할 일 안에서 사용자가 정한 순서 (작을수록 위)
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_todos_due    ON todos(due_date);
CREATE INDEX IF NOT EXISTS idx_todos_parent ON todos(parent_id);

CREATE TABLE IF NOT EXISTS tags (
  id    INTEGER PRIMARY KEY,
  name  TEXT    NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 20),
  color INTEGER NOT NULL CHECK (color BETWEEN 0 AND 7)
) STRICT;

CREATE TABLE IF NOT EXISTS todo_tags (
  todo_id INTEGER NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (todo_id, tag_id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_todo_tags_tag ON todo_tags(tag_id);
`);

// 이미 만들어진 todo.db에는 sort_order 칸이 없으므로 추가한다
if (!db.prepare("SELECT 1 FROM pragma_table_info('todos') WHERE name = 'sort_order'").get())
  db.exec('ALTER TABLE todos ADD COLUMN sort_order INTEGER');

const q = {
  todos: db.prepare('SELECT id, title, done, due_date, parent_id, sort_order, created_at FROM todos'),
  todo: db.prepare('SELECT id, title, done, due_date, parent_id, sort_order, created_at FROM todos WHERE id = ?'),
  links: db.prepare('SELECT tt.todo_id, t.name, t.color FROM todo_tags tt JOIN tags t ON t.id = tt.tag_id ORDER BY t.name'),
  linksOf: db.prepare('SELECT t.name, t.color FROM todo_tags tt JOIN tags t ON t.id = tt.tag_id WHERE tt.todo_id = ? ORDER BY t.name'),
  insertTodo: db.prepare('INSERT INTO todos (title, due_date, parent_id) VALUES (?, ?, ?)'),
  deleteTodo: db.prepare('DELETE FROM todos WHERE id = ?'),
  insertTag: db.prepare('INSERT OR IGNORE INTO tags (name, color) VALUES (?, (SELECT count(*) FROM tags) % 8)'),
  tagId: db.prepare('SELECT id FROM tags WHERE name = ?'),
  clearLinks: db.prepare('DELETE FROM todo_tags WHERE todo_id = ?'),
  link: db.prepare('INSERT INTO todo_tags (todo_id, tag_id) VALUES (?, ?)'),
  setOrder: db.prepare('UPDATE todos SET sort_order = ? WHERE id = ?'),
};

const shape = (row, tags) => ({ ...row, done: row.done === 1, tags });

// 태그 연결을 names 목록으로 통째로 바꾼다. 없는 태그는 새로 만든다.
function setTags(todoId, names) {
  q.clearLinks.run(todoId);
  for (const name of names) {
    q.insertTag.run(name);
    q.link.run(todoId, q.tagId.get(name).id);
  }
}

function listTodos() {
  const tagsByTodo = new Map();
  for (const { todo_id, name, color } of q.links.all()) {
    if (!tagsByTodo.has(todo_id)) tagsByTodo.set(todo_id, []);
    tagsByTodo.get(todo_id).push({ name, color });
  }
  return q.todos.all().map(r => shape(r, tagsByTodo.get(r.id) || []));
}

function getTodo(id) {
  const row = q.todo.get(id);
  return row ? shape(row, q.linksOf.all(id)) : null;
}

const addTodo = db.transaction(({ title, due_date = null, parent_id = null, tags = [] }) => {
  const id = Number(q.insertTodo.run(title, due_date, parent_id).lastInsertRowid);
  setTags(id, tags);
  return getTodo(id);
});

// patch에 들어온 칸만 바꾼다. 없는 할 일이면 null.
const updateTodo = db.transaction((id, patch) => {
  if (!q.todo.get(id)) return null;
  const cols = ['title', 'done', 'due_date'].filter(k => k in patch);
  if (cols.length) {
    const vals = cols.map(k => (k === 'done' ? (patch.done ? 1 : 0) : patch[k]));
    db.prepare(`UPDATE todos SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...vals, id);
  }
  if (patch.tags) setTags(id, patch.tags);
  return getTodo(id);
});

const deleteTodo = id => q.deleteTodo.run(id).changes > 0;

// ids 순서대로 sort_order를 0, 1, 2…로 매긴다. 없는 id는 건너뛴다.
const reorderTodos = db.transaction(ids => ids.forEach((id, i) => q.setOrder.run(i, id)));

module.exports = { listTodos, getTodo, addTodo, updateTodo, deleteTodo, reorderTodos };
