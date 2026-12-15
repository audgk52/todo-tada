const DEFAULT_TAGS = ['공부', '운동', '개인', '일', '건강', '집안일', '금융', '약속'];
// 태그 색 번호(0~7) → [배경, 글자]
const COLORS = [['#eeedfe','#3c3489'], ['#e1f5ee','#085041'], ['#faece7','#712b13'], ['#fbeaf0','#72243e'],
                ['#e6f1fb','#0c447c'], ['#eaf3de','#27500a'], ['#faeeda','#633806'], ['#f1efe8','#444441']];
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const ICON = {
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9-9-9z"/><circle cx="7.5" cy="7.5" r="1.3" fill="currentColor"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9.5 2.5h5"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4.5h4.5"/></svg>',
  sub: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4v9a3 3 0 0 0 3 3h11M15 12l4 4-4 4"/></svg>',
  grip: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
};

let todos = [];
let newTags = [];
let newDue = null;
let query = '';
const activeFilters = new Set();
const $ = id => document.getElementById(id);

// 로컬 시간대 기준 YYYY-MM-DD (toISOString은 UTC라 쓰지 않음)
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayStr = () => ymd(new Date());
const cleanTag = s => s.trim().replace(/^#+/, '').trim();

// 'YYYY-MM-DD'(저장 형식) → 'YYYY/MM/DD (요일)'(화면 표시). 오늘·내일·어제는 앞에 붙인다.
function dueLabel(s) {
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const rel = { 0: '오늘 · ', 1: '내일 · ', '-1': '어제 · ' }[Math.round((date - now) / 86400000)] || '';
  return `${rel}${s.replaceAll('-', '/')} (${WEEKDAYS[date.getDay()]})`;
}

// 요소 만들기. 사용자 글자는 항상 textContent로 넣는다. html은 위의 고정 아이콘에만 쓴다.
function h(tag, props = {}, ...children) {
  const { html, ...rest } = props;
  const el = Object.assign(document.createElement(tag), rest);
  if (html) el.innerHTML = html;
  el.append(...children.filter(c => c != null));
  return el;
}

// 로그인 토큰. 서버가 이 토큰으로 Supabase를 호출해서 RLS가 "내 할 일만" 거른다.
let token = localStorage.getItem('tada_token');

async function api(method, path, body) {
  $('error').textContent = '';
  const headers = body ? { 'Content-Type': 'application/json' } : {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && path.startsWith('/api/todos')) { logout('로그인이 만료되었습니다. 다시 로그인하세요'); throw new Error('401'); }
  if (!res.ok) {
    const msg = (await res.json().catch(() => ({}))).error || `요청 실패 (${res.status})`;
    $('error').textContent = msg;
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

async function load() {
  const asked = token;
  const list = await api('GET', '/api/todos');
  if (token !== asked) return; // 그사이 로그아웃·다른 계정 로그인이면 버린다
  todos = list;
  loadTimers();
  render();
}

// 이미 있는 태그면 그 색을, 처음 보는 태그면 임시 색을 쓴다 (저장되면 서버 값으로 바뀜)
const guessTags = names => names.map(name => todos.flatMap(t => t.tags).find(x => x.name === name) || { name, color: 7 });

// 화면을 먼저 바꾸고(낙관적 업데이트) 서버에 저장한다. 실패하면 되돌린다.
async function update(id, patch) {
  if (patch.done === true) {
    stopTimer(id); // 완료하면 타이머를 멈추고 걸린 시간을 확정한다
    // 상위 할 일을 완료하면 남은 하위 할 일도 함께 완료한다 (완료를 풀 때는 하위를 건드리지 않음)
    todos.filter(k => k.parent_id === id && !k.done).forEach(k => update(k.id, { done: true }));
  }
  const before = todos;
  todos = todos.map(t => (t.id === id ? { ...t, ...patch, ...(patch.tags && { tags: guessTags(patch.tags) }) } : t));
  render();
  try {
    const updated = await api('PATCH', `/api/todos/${id}`, patch);
    todos = todos.map(t => (t.id === id ? updated : t));
  } catch {
    todos = before;
  }
  render();
}

function chip(tag, onRemove) {
  const [bg, fg] = COLORS[tag.color ?? 7];
  const el = h('span', { className: 'chip' }, '#' + tag.name);
  el.style.background = bg;
  el.style.color = fg;
  if (onRemove) el.append(h('button', { type: 'button', html: ICON.x, ariaLabel: `${tag.name} 태그 빼기`, onclick: onRemove }));
  return el;
}

// 숨긴 date 입력 + 버튼. 버튼을 누르면 브라우저 날짜 선택 창이 열린다.
function datePicker(button, value, onPick) {
  const input = h('input', { type: 'date', className: 'hidden-date', value: value || '', tabIndex: -1, ariaHidden: 'true' });
  input.onchange = () => onPick(input.value || null);
  button.style.position = 'relative';
  button.append(input);
  button.addEventListener('click', () => { try { input.showPicker(); } catch { input.click(); } });
}

// 전체 목록: 미완료 먼저 → 마감일 빠른 순 → 마감일 없는 것은 뒤
const byDue = (a, b) =>
  a.done - b.done ||
  (a.due_date === null) - (b.due_date === null) ||
  (a.due_date || '').localeCompare(b.due_date || '') ||
  a.id - b.id;
// 오늘 할 일: 미완료 먼저 → 사용자가 정한 순서 → 순서가 없는 새 할 일은 뒤
const byOrder = (a, b) =>
  a.done - b.done ||
  (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity) ||
  a.id - b.id;

function item(t, opts = {}) {
  const kids = todos.filter(x => x.parent_id === t.id);
  const li = h('li', { className: 'todo' + (t.done ? ' done' : '') + (t.pending ? ' pending' : '') + (opts.child ? ' child' : '') });
  li.dataset.id = t.id;

  if (opts.rank) {
    const grip = h('button', { type: 'button', className: 'grip', html: ICON.grip, ariaLabel: `${t.title} 순서 옮기기 (위·아래 화살표)` });
    grip.onpointerdown = () => { li.draggable = true; };
    grip.onkeydown = e => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      moveInToday(t.id, e.key === 'ArrowUp' ? -1 : 1);
    };
    li.append(grip, h('span', { className: 'rank', textContent: opts.rank }));
  }

  const check = h('button', { type: 'button', className: 'check', html: ICON.check, role: 'checkbox', ariaChecked: String(t.done), ariaLabel: `${t.title} 완료` });
  check.onclick = () => update(t.id, { done: !t.done });

  const title = h('div', { className: 'title', textContent: t.title, title: '더블클릭해서 수정' });
  title.ondblclick = () => {
    const input = h('input', { type: 'text', className: 'edit', value: t.title, maxLength: 200, ariaLabel: '제목 수정' });
    let cancelled = false;
    input.onkeydown = e => {
      if (e.isComposing) return; // 한글 조합 중 Enter는 무시
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { cancelled = true; input.blur(); }
    };
    input.onblur = () => {
      const v = input.value.trim();
      if (cancelled || !v || v === t.title) return render();
      update(t.id, { title: v }).catch(render);
    };
    title.replaceWith(input);
    input.focus();
    input.select();
  };

  const names = t.tags.map(x => x.name);
  const meta = h('div', { className: 'meta' });
  if (kids.length) { // 부모: 하위 진행률
    const doneKids = kids.filter(x => x.done).length;
    meta.append(h('span', { className: 'progress' + (doneKids === kids.length ? ' full' : ''), title: '하위 할 일 진행률' }, `${doneKids}/${kids.length}`));
  }
  if (t.parent_id && !opts.child) { // 오늘 목록 등 부모와 떨어져 보일 때 부모 이름
    const parent = todos.find(x => x.id === t.parent_id);
    if (parent) meta.append(h('span', { className: 'parent-name' }, '↳ ' + parent.title));
  }
  if (t.done && !t.parent_id && spentMs(t.id) >= 1000) meta.append(h('span', { className: 'total', title: '끝낼 때까지 걸린 총 시간' }, `⏱ 총 ${totalLabel(spentMs(t.id))}` + (timers[t.id]?.target ? ` (예상 ${totalLabel(timers[t.id].target)})` : '')));
  if (t.due_date && !opts.rank) { // 오늘 목록에서는 날짜가 모두 오늘이라 생략
    const cls = t.due_date === todayStr() ? ' today' : (!t.done && t.due_date < todayStr() ? ' over' : '');
    meta.append(h('span', { className: 'due' + cls, html: ICON.cal }, dueLabel(t.due_date)));
  }
  meta.append(...t.tags.map(tag => chip(tag, () => update(t.id, { tags: names.filter(n => n !== tag.name) }))));

  const tagBtn = h('button', { type: 'button', className: 'icon', html: ICON.tag, ariaLabel: '태그 붙이기', title: '태그 붙이기' });
  tagBtn.onclick = () => {
    const input = h('input', { type: 'text', className: 'tag-input', placeholder: '태그', ariaLabel: '태그 이름', maxLength: 21 });
    input.setAttribute('list', 'tagList');
    input.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'Escape') return render();
      if (e.key !== 'Enter') return;
      const name = cleanTag(input.value);
      if (name && !names.includes(name)) update(t.id, { tags: [...names, name] });
      else render();
    };
    input.onblur = () => setTimeout(render, 150);
    meta.append(input);
    input.focus();
  };

  const dateBtn = h('button', { type: 'button', className: 'icon', html: ICON.cal, ariaLabel: '마감일 바꾸기', title: '마감일 (지우려면 선택 창에서 삭제)' });
  datePicker(dateBtn, t.due_date, v => update(t.id, { due_date: v }));

  // 하위 할 일 추가: 오늘 목록에서만 (1단계까지만: 하위 할 일에는 버튼이 없다)
  const subBtn = opts.rank && !t.parent_id && h('button', { type: 'button', className: 'icon', html: ICON.sub, ariaLabel: '하위 할 일 추가', title: '하위 할 일 추가' });
  if (subBtn) subBtn.onclick = () => openSubInput(t);

  const del = h('button', { type: 'button', className: 'icon del', html: ICON.trash, ariaLabel: '삭제', title: '삭제' });
  del.onclick = () => removeTodo(t);

  li.append(check, h('div', { className: 'body' }, title, meta), h('div', { className: 'actions' }, subBtn || null, tagBtn, dateBtn, del));
  if (opts.timer && !t.done && !t.pending) li.append(timerControls(t));
  return li;
}

// 확인 창: confirm() 대신 쓴다. 예를 누르면 true, 취소·Esc·바깥을 누르면 false.
function ask(message, yesLabel = '확인', danger = false) {
  const box = $('ask');
  $('askMsg').textContent = message;
  $('askYes').textContent = yesLabel;
  $('askYes').classList.toggle('danger', danger);
  box.returnValue = '';
  box.showModal();
  $('askNo').focus(); // 실수로 Enter를 눌러도 취소되게
  return new Promise(resolve => box.addEventListener('close', () => resolve(box.returnValue === 'yes'), { once: true }));
}
$('askYes').onclick = () => $('ask').close('yes');
$('askNo').onclick = () => $('ask').close();
$('ask').addEventListener('click', e => { if (e.target === $('ask')) $('ask').close(); });

// ---- 타이머: 예상 시간을 정해 두고 거꾸로 센다. 이 브라우저(localStorage)에 계정별로 저장한다. ----
// timers[id] = { target: 정한 시간(ms), spent: 지금까지 쓴 ms, startedAt: 세는 중이면 시작 시각, 아니면 null, rang: 시간 끝 알림을 울렸는지 }
// 남은 시간 = target - 쓴 시간. 0을 넘기면 초과 시간을 빨갛게 계속 센다 (완료할 때 실제 걸린 시간을 남기려고).
// ponytail: 브라우저에만 저장. 다른 기기에서도 보려면 todos 표에 칸을 추가해 서버에 저장한다.
const timerKey = () => 'tada_timers:' + (localStorage.getItem('tada_email') || '');
let timers = {};
const loadTimers = () => { try { timers = JSON.parse(localStorage.getItem(timerKey())) || {}; } catch { timers = {}; } };
const saveTimers = () => localStorage.setItem(timerKey(), JSON.stringify(timers));
const spentMs = id => { const x = timers[id]; return x ? x.spent + (x.startedAt ? Date.now() - x.startedAt : 0) : 0; };
const leftMs = id => (timers[id]?.target ?? 0) - spentMs(id);

function stopTimer(id) {
  const x = timers[id];
  if (!x?.startedAt) return;
  x.spent += Date.now() - x.startedAt;
  x.startedAt = null;
  saveTimers();
}
function toggleTimer(id) {
  const x = timers[id];
  if (x.startedAt) stopTimer(id);
  else {
    Object.keys(timers).forEach(stopTimer); // 한 번에 하나만 센다
    x.startedAt = Date.now();
    saveTimers();
  }
  render();
}
async function resetTimer(id, title) {
  if (!(await ask(`"${title}"의 타이머를 처음(${clock(timers[id].target)})으로 되돌릴까요?`, '리셋'))) return;
  Object.assign(timers[id], { spent: 0, startedAt: null, rang: false });
  saveTimers();
  render();
}

// "1:30" → 1시간 30분, "90" → 90분, "1시간 30분", "45분" 도 받는다. 못 읽으면 null.
function parseDuration(text) {
  const v = text.trim().replace(/\s+/g, '');
  let m;
  if ((m = v.match(/^(\d+):(\d{1,2})$/))) return (+m[1] * 60 + +m[2]) * 60000;
  if ((m = v.match(/^(\d+)$/))) return +m[1] * 60000;
  if ((m = v.match(/^(?:(\d+)시간)?(?:(\d+)분)?$/)) && (m[1] || m[2])) return ((+m[1] || 0) * 60 + (+m[2] || 0)) * 60000;
  return null;
}
function editTarget(t, box) {
  const x = timers[t.id];
  const input = h('input', { type: 'text', className: 'tag-input timer-input', value: x?.target ? clock(x.target).replace(/:00$/, '') : '', placeholder: '1:30 또는 90', ariaLabel: `${t.title} 예상 시간 (시:분 또는 분)`, title: '예상 시간: 1:30(1시간 30분) 또는 90(분)' });
  let done = false;
  const finish = save => {
    if (done) return;
    done = true;
    const ms = save && parseDuration(input.value);
    if (ms) {
      timers[t.id] = { target: ms, spent: x?.spent || 0, startedAt: x?.startedAt || null, rang: false };
      saveTimers();
    } else if (save && input.value.trim()) $('error').textContent = '예상 시간은 1:30(1시간 30분) 또는 90(분)처럼 적어 주세요';
    render();
  };
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  };
  input.onblur = () => finish(true);
  box.replaceChildren(input);
  input.focus();
  input.select();
}

const clock = ms => { // 0:05, 12:34, 1:30:00
  const sec = Math.floor(Math.abs(ms) / 1000), hh = Math.floor(sec / 3600), mm = Math.floor(sec / 60) % 60, ss = String(sec % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
};
const totalLabel = ms => { // 40초, 12분, 1시간 5분
  const sec = Math.floor(ms / 1000), hh = Math.floor(sec / 3600), mm = Math.floor(sec / 60) % 60;
  return hh ? `${hh}시간${mm ? ' ' + mm + '분' : ''}` : mm ? `${mm}분` : `${sec}초`;
};
// 남은 시간 글자: 남았으면 1:29:58, 넘겼으면 +5:00
const leftText = id => (leftMs(id) >= 0 ? '' : '+') + clock(Math.sign(leftMs(id)) >= 0 ? Math.ceil(leftMs(id) / 1000) * 1000 : leftMs(id));

function timerControls(t) {
  const x = timers[t.id];
  const box = h('div', { className: 'timer' });
  if (!x?.target) { // 아직 시간을 안 정함 (예전 방식으로 잰 기록도 여기로)
    const set = h('button', { type: 'button', className: 'set-timer', html: ICON.clock, title: '예상 시간을 정하고 거꾸로 세기' }, '시간');
    set.ariaLabel = `${t.title} 타이머 시간 정하기`;
    set.onclick = () => editTarget(t, box);
    box.append(set);
    return box;
  }
  const running = Boolean(x.startedAt);
  box.classList.toggle('running', running);
  box.classList.toggle('over', leftMs(t.id) < 0);
  box.classList.toggle('has-time', spentMs(t.id) > 0);
  const time = h('button', { type: 'button', className: 'timer-time', textContent: leftText(t.id), title: `남은 시간 (예상 ${totalLabel(x.target)}) · 눌러서 바꾸기` });
  time.dataset.timer = t.id;
  time.ariaLabel = `${t.title} 남은 시간, 눌러서 예상 시간 바꾸기`;
  time.onclick = () => editTarget(t, box);
  const play = h('button', { type: 'button', className: 'icon play', html: running ? ICON.pause : ICON.play, ariaLabel: `${t.title} 타이머 ${running ? '멈추기' : '시작'}`, title: running ? '멈추기' : '시작' });
  play.onclick = () => toggleTimer(t.id);
  const reset = h('button', { type: 'button', className: 'icon reset', html: ICON.reset, ariaLabel: `${t.title} 타이머 리셋`, title: '처음으로' });
  reset.onclick = () => resetTimer(t.id, t.title);
  box.append(time, play, reset);
  return box;
}

// 시간 끝 알림: 짧은 '띵' 소리 + 탭 제목 (브라우저가 막으면 소리는 생략)
function ring(id) {
  const t = todos.find(x => x.id === id);
  try {
    const ctx = new AudioContext(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.2, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.2);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 1.2);
  } catch {}
  if (t) document.title = `⏰ 시간 끝: ${t.title}`;
}

// 세는 중인 타이머의 숫자만 1초마다 바꾼다 (목록 전체를 다시 그리지 않음)
setInterval(() => {
  for (const [id, x] of Object.entries(timers)) {
    if (x.target && x.startedAt && !x.rang && leftMs(id) <= 0) { x.rang = true; saveTimers(); ring(Number(id)); }
  }
  document.querySelectorAll('.timer.running .timer-time').forEach(el => {
    el.textContent = leftText(el.dataset.timer);
    el.parentElement.classList.toggle('over', leftMs(el.dataset.timer) < 0);
  });
}, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = 'Todo Tada!'; });

// 삭제: 하위 할 일이 있으면 함께 지워진다고 묻는다. 화면에서 먼저 빼고, 실패하면 되돌린다.
async function removeTodo(t) {
  const kidCount = todos.filter(x => x.parent_id === t.id).length;
  const extra = kidCount ? `\n하위 할 일 ${kidCount}개도 함께 삭제됩니다.` : '';
  if (!(await ask(`"${t.title}"을(를) 삭제할까요?${extra}`, '삭제', true))) return false;
  const before = todos;
  todos = todos.filter(x => x.id !== t.id && x.parent_id !== t.id);
  render();
  try { await api('DELETE', `/api/todos/${t.id}`); delete timers[t.id]; saveTimers(); } catch { todos = before; render(); }
  return true;
}

// 하위 할 일 입력창. 저장이 끝나 화면을 다시 그려도 닫히지 않게 상태로 기억한다.
let subFor = null;   // 입력창이 열린 부모 id
let subDraft = '';   // 입력 중인 글자
function openSubInput(parent) { subFor = parent.id; subDraft = ''; render(); }
function closeSubInput() { subFor = null; render(); }

// render() 끝에서 부른다: 부모 줄 바로 아래(기존 하위 할 일 뒤)에 입력창을 넣는다
function mountSubInput() {
  const parent = todos.find(x => x.id === subFor);
  let last = parent && document.querySelector(`#today [data-id="${subFor}"]`);
  if (!last) { subFor = null; return; }
  while (last.nextElementSibling?.classList.contains('child')) last = last.nextElementSibling;
  const input = h('input', { type: 'text', className: 'sub-input', value: subDraft, placeholder: '하위 할 일 입력 후 Enter (Esc로 닫기)', ariaLabel: `${parent.title}의 하위 할 일`, maxLength: 200 });
  last.after(h('li', { className: 'todo child' }, input));
  input.focus();
  input.setSelectionRange(subDraft.length, subDraft.length);
  input.oninput = () => { subDraft = input.value; };
  input.onkeydown = e => {
    if (e.isComposing) return; // 한글 조합 중 Enter는 무시
    if (e.key === 'Escape') return closeSubInput();
    if (e.key !== 'Enter' || !input.value.trim()) return;
    subDraft = '';
    createTodo({ title: input.value.trim(), parent_id: parent.id, due_date: null, tags: [] }); // 입력창은 열린 채로 다음 것을 입력
  };
  input.onblur = () => setTimeout(() => { if (!document.querySelector('.sub-input:focus') && subFor === parent.id) closeSubInput(); }, 150);
}

// 화면에 임시 항목을 먼저 넣고 저장한다. 실패하면 빼고 false를 돌려준다.
async function createTodo(draft) {
  const temp = { id: Number.MAX_SAFE_INTEGER - todos.length, title: draft.title, done: false, due_date: draft.due_date ?? null, parent_id: draft.parent_id ?? null, sort_order: null, tags: guessTags(draft.tags ?? []), pending: true };
  todos.push(temp);
  render();
  try {
    const saved = await api('POST', '/api/todos', draft);
    todos = todos.map(t => (t === temp ? saved : t));
    render();
    return true;
  } catch {
    todos = todos.filter(t => t !== temp);
    render();
    return false;
  }
}

// 오늘 순위 목록: 마감일이 오늘인 할 일. 단, 부모도 오늘이면 부모 아래에 들어가므로 빼고,
// 부모가 오늘이 아닌 하위 할 일은 따로 한 줄로 보인다 (↳ 부모 이름).
const todayList = () => {
  const today = todayStr();
  const parentToday = t => t.parent_id && todos.find(x => x.id === t.parent_id)?.due_date === today;
  return todos.filter(t => t.due_date === today && !parentToday(t)).sort(byOrder);
};

// 오늘 할 일 순서를 ids 순서로 저장한다
async function saveTodayOrder(ids) {
  ids.forEach((id, i) => { const t = todos.find(x => x.id === id); if (t) t.sort_order = i; });
  render();
  await api('PUT', '/api/todos/order', { ids }).catch(load);
}

async function moveInToday(id, step) {
  const ids = todayList().map(t => t.id);
  const i = ids.indexOf(id), j = i + step;
  if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await saveTodayOrder(ids);
  document.querySelector(`#today [data-id="${id}"] .grip`)?.focus();
}

// 드래그: 끄는 동안 줄을 실제로 옮겨 보여 주고, 놓으면 그 순서를 저장한다
const todayUl = $('today');
let dragged = null;
todayUl.addEventListener('dragstart', e => {
  dragged = e.target.closest('.todo');
  if (!dragged) return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragged.dataset.id);
  requestAnimationFrame(() => { dragged?.classList.add('dragging'); todayUl.classList.add('sorting'); });
});
todayUl.addEventListener('dragover', e => {
  if (!dragged) return;
  e.preventDefault();
  const over = e.target.closest('.todo');
  if (!over || over === dragged || over.classList.contains('child')) return;
  const r = over.getBoundingClientRect();
  todayUl.insertBefore(dragged, e.clientY < r.top + r.height / 2 ? over : over.nextSibling);
});
todayUl.addEventListener('drop', e => e.preventDefault());
todayUl.addEventListener('dragend', () => {
  if (!dragged) return;
  dragged.draggable = false;
  dragged = null;
  todayUl.classList.remove('sorting');
  const ids = [...todayUl.querySelectorAll('.todo:not(.child)')].map(li => Number(li.dataset.id));
  const before = todayList().map(t => t.id);
  ids.join() === before.join() ? render() : saveTodayOrder(ids);
});
document.addEventListener('pointerup', () => { if (!dragged) todayUl.querySelectorAll('[draggable="true"]').forEach(li => (li.draggable = false)); });

function render() {
  const now = new Date();
  const today = todayStr();
  $('dateline').textContent = `${now.getMonth() + 1}월 ${now.getDate()}일 ${WEEKDAYS[now.getDay()]}요일`;
  $('today-date').textContent = `${today.replaceAll('-', '/')} (${WEEKDAYS[now.getDay()]})`;

  const todays = todayList();
  const left = todos.filter(t => !t.done).length;
  const todayLeft = todays.filter(t => !t.done).length;
  $('stats').replaceChildren(
    h('span', { className: 'stat' }, '남은 일', h('b', { textContent: left })),
    h('span', { className: 'stat' }, '오늘', h('b', { textContent: `${todays.length - todayLeft}/${todays.length}` })));

  // 할 일에 붙어 있는 태그 (이름 → 색)
  const used = new Map();
  for (const t of todos) for (const tag of t.tags) used.set(tag.name, tag);
  for (const name of activeFilters) if (!used.has(name)) activeFilters.delete(name);

  $('tagList').replaceChildren(...[...new Set([...DEFAULT_TAGS, ...used.keys()])].map(v => h('option', { value: v })));

  $('filters').replaceChildren(...[...used.values()].sort((a, b) => a.name.localeCompare(b.name)).map(tag => {
    const on = activeFilters.has(tag.name);
    const b = h('button', { type: 'button', className: 'filter' + (on ? ' on' : ''), textContent: '#' + tag.name, ariaPressed: String(on) });
    if (on) { b.style.background = COLORS[tag.color][0]; b.style.color = COLORS[tag.color][1]; }
    b.onclick = () => { on ? activeFilters.delete(tag.name) : activeFilters.add(tag.name); render(); };
    return b;
  }));

  // 전체 목록: 최상위 할 일만 (하위 할 일은 진행률로만 보이고, 내용은 오늘 목록·상세 창에서). 하위가 검색에 걸리면 부모가 보인다.
  const q = query.toLowerCase();
  const matches = t => t.title.toLowerCase().includes(q) && (!activeFilters.size || t.tags.some(tag => activeFilters.has(tag.name)));
  const tops = todos.filter(t => !t.parent_id);
  const rows = tops.filter(p => matches(p) || todos.some(k => k.parent_id === p.id && matches(k))).sort(byDue).map(p => item(p));
  $('master-count').textContent = rows.length === tops.length ? `${tops.length}` : `${rows.length} / ${tops.length}`;
  $('master').replaceChildren(...(rows.length ? rows
    : [h('li', { className: 'empty', textContent: todos.length ? '검색 결과가 없습니다' : '할 일이 없습니다. 위에서 첫 할 일을 추가해 보세요' })]));

  // 오늘 목록: 순위가 붙은 할 일 아래에 그 하위 할 일을 들여 쓴다 (하위의 마감일과 상관없이).
  // 타이머는 상위 할 일에만 (하위는 동시에 진행할 수 있어서 시간을 더하면 실제와 달라진다)
  todayUl.replaceChildren(...(todays.length
    ? todays.flatMap((t, i) => [item(t, { rank: i + 1, timer: !t.parent_id }), ...(t.parent_id ? [] : todos.filter(k => k.parent_id === t.id).sort(byDue).map(k => item(k, { child: true })))])
    : [h('li', { className: 'empty', textContent: '오늘 마감인 할 일이 없습니다' })]));
  if (subFor !== null) mountSubInput();
  renderWeek();
  renderMonth();
  if ($('detail').open) renderDetail();
}

// ---- 상세 창 (보드 블록을 누르면 열림). 바꾸는 즉시 저장한다. ----
let detailId = null;
function openDetail(id) {
  detailId = id;
  renderDetail();
  $('detail').showModal();
  $('dTitle').blur();
}

function renderDetail() {
  const t = todos.find(x => x.id === detailId);
  if (!t) { $('detail').close(); return; } // 지워졌으면 닫는다
  $('detailBody').classList.toggle('done', t.done);
  $('dCheck').innerHTML = ICON.check;
  $('dCheck').ariaChecked = String(t.done);
  if (document.activeElement !== $('dTitle')) $('dTitle').value = t.title; // 입력 중이면 건드리지 않는다
  $('dDue').value = t.due_date || '';

  const parent = t.parent_id && todos.find(x => x.id === t.parent_id);
  $('dParent').hidden = !parent;
  $('dParent').textContent = parent ? '↳ ' + parent.title + '의 하위 할 일' : '';

  const names = t.tags.map(x => x.name);
  const tagInput = h('input', { type: 'text', placeholder: '+ 태그', ariaLabel: '태그 추가', maxLength: 21 });
  tagInput.setAttribute('list', 'tagList');
  tagInput.onkeydown = e => {
    if (e.isComposing || e.key !== 'Enter') return;
    const name = cleanTag(tagInput.value);
    if (name && name.length <= 20 && !names.includes(name)) update(t.id, { tags: [...names, name] }).then(() => $('dTags').querySelector('input')?.focus());
    tagInput.value = '';
  };
  $('dTags').replaceChildren(...t.tags.map(tag => chip(tag, () => update(t.id, { tags: names.filter(n => n !== tag.name) }))), tagInput);

  // 하위 할 일은 최상위 할 일에만 (1단계까지)
  const kids = todos.filter(x => x.parent_id === t.id).sort(byDue);
  $('dKidsWrap').hidden = Boolean(t.parent_id);
  $('dKidsHead').textContent = kids.length ? `하위 할 일 ${kids.filter(k => k.done).length}/${kids.length}` : '하위 할 일';
  $('dKids').replaceChildren(...kids.map(k => item(k, { child: true })));
}

$('dCheck').onclick = () => { const t = todos.find(x => x.id === detailId); if (t) update(t.id, { done: !t.done }); };
$('dTitle').onkeydown = e => { if (!e.isComposing && e.key === 'Enter') $('dTitle').blur(); };
$('dTitle').onblur = () => {
  const t = todos.find(x => x.id === detailId);
  const v = $('dTitle').value.trim();
  if (!t) return;
  if (!v) { $('dTitle').value = t.title; return; } // 빈 제목은 저장하지 않는다
  if (v !== t.title) update(t.id, { title: v });
};
$('dDue').onchange = () => update(detailId, { due_date: $('dDue').value || null });
$('dSub').onkeydown = e => {
  if (e.isComposing || e.key !== 'Enter' || !$('dSub').value.trim()) return;
  createTodo({ title: $('dSub').value.trim(), parent_id: detailId, due_date: null, tags: [] });
  $('dSub').value = '';
};
$('dDelete').onclick = async () => {
  const t = todos.find(x => x.id === detailId);
  if (t && (await removeTodo(t))) $('detail').close();
};
$('dClose').onclick = () => $('detail').close();
$('detail').addEventListener('click', e => { if (e.target === $('detail')) $('detail').close(); }); // 바깥(어두운 곳) 누르면 닫기
$('detail').addEventListener('close', () => { $('dTitle').blur(); detailId = null; });

// ---- 주간·월간 보드 ----
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); };
let weekStart = mondayOf(new Date());
let monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let openDay = null; // 월간 달력에서 '+N개'를 눌러 펼친 날짜

const onDay = date => todos.filter(t => t.due_date === date).sort(byOrder);

// 할 일 블록: 왼쪽 띠 = 첫 태그 색 (없으면 회색). 끌어서 다른 날 칸에 놓으면 마감일이 바뀐다.
function block(t) {
  const b = h('div', { className: 'block' + (t.done ? ' done' : ''), draggable: !t.pending, textContent: t.title, title: t.title });
  b.dataset.id = t.id;
  b.style.setProperty('--stripe', COLORS[t.tags[0]?.color ?? 7][1]);
  if (!t.tags.length) b.style.setProperty('--stripe', '#c9c8c2');
  if (!t.pending) {
    b.tabIndex = 0;
    b.role = 'button';
    b.onclick = () => openDetail(t.id); // 끌어서 놓으면 click이 생기지 않는다
    b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(t.id); } };
  }
  return b;
}

function dayCell(date, label, { limit = Infinity, other = false } = {}) {
  const list = onDay(ymd(date));
  const key = ymd(date);
  const cell = h('div', { className: 'day' + (key === todayStr() ? ' is-today' : '') + (other ? ' other' : '') }, h('div', { className: 'day-name' }, label));
  cell.dataset.date = key;
  const max = openDay === key ? Infinity : limit;
  cell.append(...list.slice(0, max).map(block));
  if (list.length > max) {
    const more = h('button', { type: 'button', className: 'more', textContent: `+${list.length - max}개` });
    more.onclick = () => { openDay = key; render(); };
    cell.append(more);
  }
  return cell;
}

const md = d => `${d.getMonth() + 1}/${d.getDate()}`;

function renderWeek() {
  const days = [...Array(7)].map((_, i) => addDays(weekStart, i));
  $('week-range').textContent = `${md(days[0])} – ${md(days[6])}`;
  $('week').replaceChildren(...days.map(d => dayCell(d, `${md(d)} (${WEEKDAYS[d.getDay()]})`)));
}

function renderMonth() {
  $('month-label').textContent = `${monthStart.getFullYear()}년 ${monthStart.getMonth() + 1}월`;
  const first = mondayOf(monthStart);
  const last = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0);
  const weeks = Math.ceil(((last - first) / 86400000 + 1) / 7);
  $('month').replaceChildren(
    ...['월', '화', '수', '목', '금', '토', '일'].map(w => h('div', { className: 'dow', textContent: w })),
    ...[...Array(weeks * 7)].map((_, i) => {
      const d = addDays(first, i);
      return dayCell(d, String(d.getDate()), { limit: 3, other: d.getMonth() !== monthStart.getMonth() });
    }));
}

$('weekPrev').onclick = () => { weekStart = addDays(weekStart, -7); render(); };
$('weekNext').onclick = () => { weekStart = addDays(weekStart, 7); render(); };
$('weekNow').onclick = () => { weekStart = mondayOf(new Date()); render(); };
$('monthPrev').onclick = () => { monthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() - 1, 1); openDay = null; render(); };
$('monthNext').onclick = () => { monthStart = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1); openDay = null; render(); };
$('monthNow').onclick = () => { monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1); openDay = null; render(); };

// 보드 드래그: 블록을 날짜 칸(data-date)에 놓으면 마감일을 그 날로 바꾼다 (update가 화면 먼저 반영, 실패하면 되돌림)
let blockDrag = null;
document.addEventListener('dragstart', e => {
  const b = e.target.closest?.('.block');
  if (!b) return;
  blockDrag = b;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', b.dataset.id);
  requestAnimationFrame(() => b.classList.add('dragging'));
});
document.addEventListener('dragover', e => {
  const cell = blockDrag && e.target.closest?.('[data-date]');
  document.querySelectorAll('.day.over').forEach(c => c !== cell && c.classList.remove('over'));
  if (!cell) return;
  e.preventDefault();
  cell.classList.add('over');
});
document.addEventListener('drop', e => {
  const cell = blockDrag && e.target.closest?.('[data-date]');
  if (!cell) return;
  e.preventDefault();
  const id = Number(blockDrag.dataset.id);
  const t = todos.find(x => x.id === id);
  if (t && t.due_date !== cell.dataset.date) update(id, { due_date: cell.dataset.date });
});
document.addEventListener('dragend', () => {
  if (!blockDrag) return;
  blockDrag.classList.remove('dragging');
  blockDrag = null;
  document.querySelectorAll('.day.over').forEach(c => c.classList.remove('over'));
});

function renderComposer() {
  $('newTags').replaceChildren(
    ...newTags.map(name => chip({ name, color: 7 }, () => { newTags = newTags.filter(n => n !== name); renderComposer(); })),
    $('tagInput'));
  const pill = $('duePill');
  pill.replaceChildren();
  pill.className = 'pill' + (newDue ? ' set' : '');
  pill.ariaLabel = newDue ? `마감일 ${newDue}, 바꾸기` : '마감일 정하기';
  pill.insertAdjacentHTML('beforeend', ICON.cal);
  pill.append(newDue ? dueLabel(newDue) : '마감일');
  datePicker(pill, newDue, v => { newDue = v; renderComposer(); });
}

function takeTagInput() {
  const name = cleanTag($('tagInput').value);
  $('tagInput').value = '';
  if (!name) return;
  if (name.length > 20) { $('error').textContent = '태그 이름은 1~20자여야 합니다'; return; }
  if (!newTags.includes(name)) newTags.push(name);
  renderComposer();
  $('tagInput').focus();
}

$('tagInput').onkeydown = e => {
  if (e.isComposing) return; // 한글 조합 중 Enter는 무시 (마지막 글자가 남는 문제 방지)
  if (e.key === 'Enter' && $('tagInput').value.trim()) { e.preventDefault(); takeTagInput(); }
  if (e.key === 'Backspace' && !$('tagInput').value && newTags.length) { newTags.pop(); renderComposer(); $('tagInput').focus(); }
};

$('add').onsubmit = async e => {
  e.preventDefault();
  takeTagInput();
  const title = $('title').value.trim();
  if (!title) { $('title').focus(); return; }
  // 요청을 기다리는 동안 새로 입력한 내용이 지워지지 않게, 폼을 먼저 비우고 실패하면 되돌린다
  const draft = { title, due_date: newDue, tags: newTags };
  $('title').value = '';
  newTags = [];
  newDue = null;
  renderComposer();
  $('title').focus();
  // 저장되기 전에도 바로 보이게 한다 (임시 id는 가장 커서 정렬상 맨 뒤, 저장 중에는 누를 수 없음)
  if (!(await createTodo(draft)) && !$('title').value) {
    $('title').value = draft.title; newTags = draft.tags; newDue = draft.due_date; renderComposer();
  }
};

$('search').oninput = () => { query = $('search').value.trim(); render(); };

// ---- 로그인 화면 ----
function showApp(loggedIn) {
  $('auth').hidden = loggedIn;
  $('app').hidden = !loggedIn;
  $('headRight').hidden = !loggedIn;
  $('meEmail').textContent = loggedIn ? localStorage.getItem('tada_email') || '' : '';
}

function logout(message = '') {
  token = null;
  localStorage.removeItem('tada_token');
  localStorage.removeItem('tada_email');
  todos = [];
  render(); // 이전 계정의 목록을 화면에서도 바로 지운다
  showApp(false);
  $('authMsg').className = 'msg';
  $('authMsg').textContent = message;
  $('email').focus();
}

async function authenticate(path) {
  const form = $('auth');
  if (!form.reportValidity()) return;
  $('authMsg').className = 'msg';
  $('authMsg').textContent = '';
  const res = await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: $('email').value, password: $('password').value }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { $('authMsg').textContent = data.error || `요청 실패 (${res.status})`; return; }
  if (!data.access_token) { $('authMsg').className = 'msg info'; $('authMsg').textContent = data.message; return; }
  token = data.access_token;
  localStorage.setItem('tada_token', token);
  localStorage.setItem('tada_email', data.email);
  $('password').value = '';
  showApp(true);
  load();
}

// 회원가입 비밀번호 조건 (서버 server.js의 PASSWORD_RULES와 같아야 한다)
const PASSWORD_RULES = [
  ['8자 이상', p => p.length >= 8],
  ['영문 대문자', p => /[A-Z]/.test(p)],
  ['영문 소문자', p => /[a-z]/.test(p)],
  ['숫자', p => /[0-9]/.test(p)],
  ['특수문자', p => /[^A-Za-z0-9\s]/.test(p)],
  ['공백 없음', p => p.length > 0 && !/\s/.test(p)],
];
function checkPassword() {
  const p = $('password').value;
  $('rules').hidden = !p;
  $('rules').replaceChildren(...PASSWORD_RULES.map(([label, test]) =>
    h('li', { className: test(p) ? 'ok' : '' }, label)));
  return PASSWORD_RULES.every(([, test]) => test(p));
}
$('password').oninput = checkPassword;

$('auth').onsubmit = e => { e.preventDefault(); authenticate('/api/auth/login'); };
$('signupBtn').onclick = () => {
  if (!checkPassword()) {
    $('authMsg').className = 'msg';
    $('authMsg').textContent = '비밀번호가 아래 조건을 모두 만족해야 가입할 수 있습니다';
    $('password').focus();
    return;
  }
  authenticate('/api/auth/signup');
};
$('logout').onclick = () => logout();

renderComposer();
showApp(Boolean(token));
if (token) load();

// 인증 메일 링크를 누르고 돌아오면 Supabase가 주소 # 뒤에 결과를 붙인다
const linkResult = new URLSearchParams(location.hash.slice(1));
if (linkResult.has('error_code') || linkResult.has('access_token')) {
  history.replaceState(null, '', location.pathname);
  if (!token) {
    const expired = linkResult.get('error_code') === 'otp_expired';
    $('authMsg').className = linkResult.has('error_code') ? 'msg' : 'msg info';
    $('authMsg').textContent = linkResult.has('error_code')
      ? (expired ? '인증 링크가 만료되었거나 이미 사용되었습니다. 가장 최근 메일의 링크를 쓰거나, 이미 인증했다면 바로 로그인하세요' : '인증에 실패했습니다: ' + linkResult.get('error_description'))
      : '이메일 인증이 끝났습니다. 로그인하세요';
  }
}
