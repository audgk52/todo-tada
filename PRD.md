# PRD: Todo Tada! — 로컬 DB(SQLite)에서 Supabase까지

## 0. 요약

| 항목 | 내용 |
|---|---|
| 무엇 | 내 컴퓨터에서 도는 Todo(할 일) 앱 **Todo Tada!**. 브라우저에서 `localhost`로 연다 |
| 기본 기능(CRUD) | 할 일 추가 / 목록 보기 / 완료 표시 / 삭제 |
| 저장 | 1단계: 내 컴퓨터의 SQLite 파일(`todo.db`) → 2단계: Supabase(무료 클라우드 Postgres) |
| 내가 넣고 싶은 기능 | 검색, 태그(바로 만들어 여러 개 붙이기), 마감일(년-월-일), 마스터 덤프 리스트, 오늘 할 일 / (선택) 하위 할 일, 주간 보드, 월간 달력 |
| 규칙 | 무료 도구만. 비밀값은 `.env`로. 로그인은 직접 만들지 않고 검증된 서비스(Supabase Auth)로 |
| 구조 원칙 | DB에 접근하는 코드는 **백엔드에만** 둔다. 화면은 백엔드 API에만 요청한다 |

### 단계와 확인 항목

| 단계 | 할 일 | 끝났다고 판단하는 기준 | 과제 필수 |
|---|---|---|---|
| 1 | 로컬 SQLite로 만들기 (로그인 없음) | 새로고침하고 앱을 다시 켜도 할 일이 남는다. DB 뷰어에서 `todos` 표에 행이 쌓인다 | ✅ |
| 2 | 저장 위치를 Supabase로 바꾸기 + 로그인 + RLS | Supabase Table Editor에 행이 쌓이고, `todos`·`tags`·`todo_tags`에 RLS가 켜져 있고 정책이 있다 | ✅ |
| 3 | 계정 분리 검증 | A 계정으로 만든 할 일을 B 계정에서 바꾸거나 지우려 해도 데이터가 반환되지 않고, 원래 할 일도 그대로다 | ✅ |
| 4 | 일정 기능: 하위 할 일, 주간 보드, 월간 달력 | 4장 4단계 스토리의 인수 조건 | 선택 |

4단계를 못 넣어도 1~3단계만으로 과제를 제출할 수 있어야 한다. 각 단계가 잘 동작하면 Git 커밋을 한다.

---

## 1. 개요

할 일을 추가·조회·완료·삭제하는 개인용 Todo 앱이다. 처음에는 내 컴퓨터의 SQLite 파일 하나에 저장하고, 다음 단계에서 저장 위치만 Supabase로 바꾼다. 화면과 백엔드는 두 단계 모두 내 컴퓨터에서 실행된다.

Supabase 단계에서는 로그인을 붙이고, 각 할 일에 주인(사용자)을 기록한다. 그리고 DB의 RLS(Row Level Security, 행 수준 보안) 규칙으로 **로그인한 사용자가 자기 할 일만** 조회·추가·수정·삭제할 수 있게 한다.

화면은 위에서 아래로 **마스터 덤프 리스트 → 오늘 할 일**을 두고, 4단계에서 **주간 보드 → 월간 달력**을 덧붙인다.

## 2. 목표

- 할 일 CRUD를 만들고, 새로고침이나 재시작 뒤에도 데이터가 남게 한다
- 검색, 태그, 마감일, 오늘 할 일을 제공한다
- 화면 코드는 그대로 둔 채 저장소만 SQLite에서 Supabase로 바꾼다
- Supabase Auth로 로그인하고, RLS로 계정마다 데이터를 분리한다
- 다른 계정의 할 일을 수정·삭제할 수 없음을 브라우저 콘솔과 curl로 직접 확인한다
- 비밀값(Supabase 키)은 `.env`에만 두고 Git에 올리지 않는다

---

## 3. 단계별 사용자 스토리

### 1단계: 로컬 SQLite로 만들기

#### US-101: 프로젝트 뼈대와 DB 준비
**설명:** 개발자로서 서버와 SQLite DB를 준비해서 할 일이 파일로 저장되게 하고 싶다.

**인수 조건:**
- [ ] `npm install` 다음 `npm start`로 서버가 뜨고, `http://localhost:{PORT}`에서 화면이 열린다
- [ ] `PORT`는 `.env`에서 읽는다. `.env.example`(키 이름만)은 커밋하고 `.env`는 커밋하지 않는다
- [ ] `.gitignore`에 `.env`, `todo.db`, `todo.db-*`(DB 보조 파일), `node_modules`가 들어 있다
- [ ] 서버를 처음 실행할 때 `todos` 표가 없으면 자동으로 만든다 (7장 스키마)
- [ ] DB에 접근하는 코드는 백엔드 파일(`server.js` 또는 `db.js`)에만 있고, `public/` 안의 화면 코드에는 없다

#### US-102: 할 일 추가
**설명:** 사용자로서 제목, 태그, 마감일을 넣어 할 일을 추가하고 싶다.

**인수 조건:**
- [ ] 입력창에 제목을 쓰고 Enter를 누르거나 [추가] 버튼을 누르면 저장된다
- [ ] 태그(선택)는 태그 입력칸에서 붙인다 (US-108). 마감일(선택)은 `<input type="date">`로 고른다
- [ ] 제목이 비어 있거나 공백뿐이면 저장하지 않는다. 제목은 최대 200자이고, 서버에서도 검사한다 (위반하면 `400`)
- [ ] 저장하면 바로 목록에 보이고, 마감일이 오늘이면 "오늘 할 일"에도 보인다
- [ ] 브라우저에서 확인

#### US-103: 마스터 덤프 리스트 (목록 보기)
**설명:** 사용자로서 모든 할 일을 한곳에서 보고 싶다.

**인수 조건:**
- [ ] 화면 맨 위에 모든 할 일이 나온다 (마감일 없는 것 포함)
- [ ] 리스트 최대 높이는 약 280px이고, 넘치면 리스트 안에서만 스크롤된다
- [ ] 미완료가 먼저 오고, 그 안에서는 마감일이 빠른 순이며, 마감일 없는 것은 맨 뒤에 온다
- [ ] 각 항목에 체크박스, 제목, 태그 색 배지(여러 개), 마감일(`YYYY/MM/DD (요일)`, 오늘·내일·어제는 앞에 표시, 지난 마감일은 빨간색), 태그·마감일·삭제 버튼(마우스를 올리면 보임)이 있다
- [ ] 할 일이 없으면 "할 일이 없습니다"를 보여준다
- [ ] 브라우저에서 확인

#### US-104: 완료 표시
**설명:** 사용자로서 할 일을 완료로 체크하거나 다시 되돌리고 싶다.

**인수 조건:**
- [ ] 체크박스를 누르면 완료와 미완료가 바뀌고 DB에 저장된다
- [ ] 완료한 항목은 취소선과 회색으로 표시한다
- [ ] 같은 할 일이 보이는 모든 영역(마스터·오늘)에서 함께 바뀐다
- [ ] 브라우저에서 확인

#### US-105: 삭제
**설명:** 사용자로서 필요 없는 할 일을 지우고 싶다.

**인수 조건:**
- [ ] 삭제 버튼을 누르면 `confirm()`으로 한 번 묻고 지운다
- [ ] 모든 영역에서 사라지고, 새로고침해도 다시 나타나지 않는다
- [ ] 브라우저에서 확인

#### US-106: 수정 (제목·태그·마감일)
**설명:** 사용자로서 이미 만든 할 일의 내용을 고치고 싶다.

**인수 조건:**
- [ ] 제목을 더블클릭하면 그 자리에서 고칠 수 있다 (Enter로 저장, Esc로 취소)
- [ ] 태그와 마감일도 항목에서 바로 바꿀 수 있다 (태그 추가, 태그 옆 ✕로 빼기)
- [ ] 마감일을 지우면 "오늘 할 일"에서 빠지고 마스터 리스트에만 남는다
- [ ] 브라우저에서 확인

#### US-107: 검색
**설명:** 사용자로서 제목으로 할 일을 빨리 찾고 싶다.

**인수 조건:**
- [ ] 마스터 리스트 위에 검색창이 있다
- [ ] 입력하는 대로 대소문자 구분 없이, 제목에 검색어가 들어간 할 일만 남는다
- [ ] 검색은 마스터 리스트에만 적용되고 "오늘 할 일"은 그대로다
- [ ] 결과가 없으면 "검색 결과가 없습니다"를 보여준다
- [ ] 브라우저에서 확인

#### US-108: 태그 (바로 만들어 여러 개 붙이기)
**설명:** 사용자로서 할 일에 태그를 여러 개 붙이고, 필요한 태그는 입력하면서 바로 만들고 싶다. 붙인 태그로 할 일을 걸러 보고 싶다.

**인수 조건:**
- [ ] 할 일 입력칸 옆 태그 입력칸에 이름을 쓰고 Enter를 누르면 태그가 붙는다
  - 이미 있는 태그면 그 태그를 붙인다 (입력하는 동안 자동완성 목록이 뜬다)
  - 없는 태그면 새로 만들어서 바로 붙인다. 따로 태그 관리 화면에 가지 않는다
- [ ] 자동완성에는 기본 태그 8개(공부, 운동, 개인, 일, 건강, 집안일, 금융, 약속)와, 할 일에 한 번이라도 붙은 태그가 뜬다. 기본 태그는 처음 붙일 때 DB에 만들어진다
- [ ] 할 일 하나에 태그를 0~10개 붙일 수 있다. 같은 태그를 두 번 붙이지 않는다
- [ ] 태그 이름은 앞뒤 공백을 지우고 1~20자다. 맨 앞의 `#`은 떼고 저장한다 (`#공부` → `공부`). 대소문자까지 같은 이름은 같은 태그다
- [ ] 새 태그를 만들면 정해진 색 8개 중 하나가 차례대로 정해진다. DB에는 색 번호(0~7)를 저장하고, 실제 색(밝은 모드·다크 모드)은 화면이 번호로 고른다
- [ ] 붙인 태그 옆 ✕를 누르면 그 할 일에서만 빠진다. 태그 자체는 남는다
- [ ] 마스터 리스트 위에 필터 칩이 있다. 칩은 할 일에 붙어 있는 태그로 자동으로 만들어진다. 칩을 누르면 그 태그가 붙은 할 일만 보이고, 여러 개를 고르면 고른 태그 중 하나라도 붙은 할 일이 보인다(OR). 검색과 함께 쓸 수 있다
- [ ] 서버는 이름 길이와 개수를 검사하고, 어기면 `400`을 반환한다
- [ ] 브라우저에서 확인

#### US-109: 오늘 할 일
**설명:** 사용자로서 오늘이 마감인 할 일만 따로 보고 싶다.

**인수 조건:**
- [ ] 마스터 리스트 아래에 "오늘 YYYY/MM/DD (요일)" 영역이 있다
- [ ] 마감일이 오늘인 할 일만 보인다. 오늘은 내 컴퓨터 시간대 기준이다
- [ ] 여기서도 체크박스로 완료할 수 있다
- [ ] 없으면 "오늘 마감인 할 일이 없습니다"를 보여준다
- [ ] 브라우저에서 확인

#### US-110: 오늘 할 일 우선순위 (드래그로 순서 바꾸기)
**설명:** 사용자로서 오늘 할 일의 순서를 끌어서 바꿔, 중요한 일을 위로 올리고 싶다.

**인수 조건:**
- [ ] 오늘 할 일 각 줄 왼쪽에 손잡이(⋮⋮)와 순위 번호(1, 2, 3…)가 있다
- [ ] 손잡이를 잡고 끌면 줄이 바로 그 자리로 옮겨 보이고, 놓으면 순서가 저장된다
- [ ] 손잡이에 키보드 초점을 두고 ↑/↓ 키를 눌러도 한 칸씩 옮길 수 있다
- [ ] 새로고침하거나 서버를 껐다 켜도 순서가 그대로다
- [ ] 완료한 할 일은 맨 아래로 간다. 순서를 정하지 않은 새 할 일은 미완료 중 맨 아래에 붙는다
- [ ] 저장에 실패하면 서버의 순서로 다시 그린다
- [ ] 마스터 리스트의 정렬(마감일 순)에는 영향이 없다
- [ ] 브라우저에서 확인

**1단계 완료 확인:**
- [ ] 브라우저에서 할 일을 추가하면 목록에 보인다
- [ ] 새로고침한 뒤에도, 서버를 껐다 켠 뒤에도 할 일이 남아 있다
- [ ] DB 뷰어(DB Browser for SQLite 또는 VS Code SQLite 확장)로 `todo.db`를 열면 `todos` 표에 행이 쌓여 있다
- [ ] Git 커밋

---

### 2단계: 저장 위치를 Supabase로 바꾸기

**시작 전 사용자가 직접 할 일** (Claude가 대신할 수 없음):
1. supabase.com에 무료로 가입하고 새 프로젝트를 만든다. 이때 정한 DB 비밀번호는 따로 적어 둔다
2. Claude가 알려 주는 키 이름과 대시보드 메뉴를 보고 키를 복사해서, `.env` 파일을 텍스트 편집기로 열어 **직접** 붙여 넣는다. 채팅창에는 붙여 넣지 않는다
3. `supabase.sql` 파일(표 + RLS 정책 + 권한)을 대시보드의 SQL Editor에 붙여 넣어 실행한다
4. (테스트용) Authentication → Sign In / Providers → Email에서 "Confirm email"을 끄면 가입 즉시 로그인된다

#### US-201: 저장소를 Supabase로 교체
**설명:** 개발자로서 화면은 그대로 두고 저장 위치만 Supabase로 바꾸고 싶다.

**인수 조건:**
- [ ] 백엔드만 `@supabase/supabase-js`로 Supabase에 접근한다. 화면 코드에는 Supabase 주소, 키, 라이브러리가 전혀 없다
- [ ] `.env`에 `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`(예전 이름: anon key)를 둔다. `.env.example`에는 키 이름만 적는다
- [ ] **`service_role`(secret) 키는 프로젝트 어디에도 쓰지 않는다**
- [ ] 화면이 호출하는 백엔드 API의 경로와 응답 형식은 1단계와 같다
- [ ] 할 일을 추가하면 Supabase Table Editor의 `todos` 표에 행이 생긴다

#### US-202: Supabase Auth 로그인
**설명:** 사용자로서 내 계정으로 로그인해서 내 할 일만 보고 싶다.

**인수 조건:**
- [ ] 로그인하지 않았으면 로그인 화면이 나온다 (이메일 + 비밀번호, [로그인]/[회원가입] 전환)
- [ ] 화면은 백엔드의 `/api/auth/signup`, `/api/auth/login`으로 요청하고, 백엔드가 Supabase Auth를 호출한다
- [ ] 로그인에 성공하면 백엔드가 access token을 돌려주고, 화면은 이후 모든 `/api/todos` 요청에 `Authorization: Bearer <토큰>`을 붙인다
- [ ] 상단에 내 이메일과 [로그아웃] 버튼이 보인다. 로그아웃하면 토큰을 지우고 로그인 화면으로 돌아간다
- [ ] 토큰이 없거나 만료되어 백엔드가 `401`을 주면 로그인 화면으로 돌아간다
- [ ] 비밀번호를 백엔드 로그나 DB에 따로 저장하지 않는다 (Supabase Auth가 관리)
- [ ] 회원가입 비밀번호는 8자 이상 + 영문 대문자 + 영문 소문자 + 숫자 + 특수문자, 공백 없음. 입력하는 동안 조건별로 ✓가 바로 표시되고, 서버도 같은 조건으로 다시 검사한다 (로그인은 검사하지 않음)
- [ ] 브라우저에서 확인

#### US-203: 할 일마다 주인 기록 + RLS 정책
**설명:** 사용자로서 다른 사람이 내 할 일을 보거나 바꾸거나 지울 수 없기를 바란다.

**인수 조건:**
- [ ] `todos` 표에 `user_id`(로그인한 사용자 ID) 열이 있고, 새 할 일에는 DB가 `auth.uid()`로 자동으로 채운다
- [ ] `todos`, `tags`, `todo_tags` 표에도 `user_id`가 있고, 세 표 모두 RLS가 켜져 있다. 모든 정책은 `(select auth.uid()) = user_id` 조건을 쓴다 (7장 SQL)
- [ ] B는 A의 할 일에 태그를 붙이거나 뗄 수 없다 (A의 할 일을 `PATCH`하면 `404`)
- [ ] 백엔드는 요청마다 **그 사용자의 토큰을 실어** Supabase 클라이언트를 만들어 호출한다. 그래서 RLS가 실제로 적용된다
- [ ] 화면이나 요청 본문에서 보낸 `user_id`는 무시한다
- [ ] 수정·삭제 결과 바뀐 행이 0개면(남의 할 일이거나 없는 할 일) 백엔드는 `404`를 반환한다
- [ ] Claude가 DB에 접근하는 코드의 파일 위치를 짚어 주고, 그 코드가 브라우저가 아니라 서버에서 실행되는 이유를 설명한다

**2단계 완료 확인:**
- [ ] Supabase Table Editor의 `todos` 표에 행이 쌓인다
- [ ] Supabase 대시보드에서 `todos`, `tags`, `todo_tags` 표의 RLS가 켜져 있고 정책이 있다
- [ ] 할 일을 추가하고 새로고침해도 남아 있다
- [ ] `.gitignore`에 `.env`가 있고, `git status`에 `.env`가 나오지 않는다
- [ ] Git 커밋

---

### 3단계: 계정 분리 검증

#### US-301: 테스트 계정 2개 준비
**인수 조건:**
- [ ] Claude가 테스트 계정 A와 B를 만드는 방법을 안내한다 (앱 회원가입, 또는 Supabase 대시보드의 Authentication → Users → Add user에서 이메일 자동 확인을 켜고 생성)
- [ ] A로 로그인해서 할 일 2개를 만들고, 그중 하나의 `id`를 적어 둔다

#### US-302: 다른 계정 데이터 접근 시도
**인수 조건:**
- [ ] B로 로그인하면 A의 할 일이 목록에 보이지 않는다
- [ ] B로 로그인한 상태에서 브라우저 개발자 도구(F12) 콘솔로 백엔드 API에 직접 요청을 보낸다:
  - `GET /api/todos` → A의 할 일이 없다
  - `PATCH /api/todos/{A의 id}` (제목 변경) → `404`, 수정된 데이터가 반환되지 않는다
  - `DELETE /api/todos/{A의 id}` → `404`
- [ ] 같은 요청을 curl로 보내도 결과가 같다 (B의 토큰을 `Authorization: Bearer` 헤더에 넣는다)
- [ ] 토큰 없이 요청하면 `401`이 나온다
- [ ] A로 다시 로그인하면 그 할 일의 제목과 상태가 원래 그대로다
- [ ] Supabase Table Editor에서도 그 행이 그대로다
- [ ] 콘솔 명령과 curl 명령, 그리고 각 결과를 `docs/verification.md`에 기록한다

**3단계 완료 확인:**
- [ ] 서로 다른 계정으로 로그인하면 다른 계정의 할 일이 보이지 않는다
- [ ] A 계정으로 만든 할 일을 B 계정에서 바꾸거나 지우려고 해도 데이터가 반환되지 않고, 원래 할 일도 그대로다
- [ ] Git 커밋

---

### 4단계 (선택): 일정 기능

1~3단계가 끝난 뒤 시간이 남으면 한다. 빠져도 과제 제출에는 지장이 없다.

#### US-401: 하위 할 일 (Parent → Child)
**설명:** 사용자로서 큰 할 일 밑에 작은 할 일을 달고 싶다. (예: `AI 공부하기` > `수업 듣기`, `To-do 앱 만들기`)

**인수 조건:**
- [ ] "오늘" 목록의 부모 항목에서 [↳ 하위] 버튼을 누르면 바로 아래에 입력창이 열린다. 주간·월간 블록의 상세 창에서도 추가할 수 있다
- [ ] 깊이는 1단계까지만 허용한다. 하위 할 일 밑에 또 하위 할 일은 만들 수 없고, 서버에서도 `400`으로 거부한다
- [ ] 하위 할 일은 "오늘" 목록과 상세 창에서 부모 아래에 들여쓰기로 보인다. 전체 목록에는 부모만 보이고 진행률(예: `2/3`)로 표시한다 (목록이 복잡해지지 않게)
- [ ] 하위 할 일은 마감일과 태그를 따로 가진다. 모두 완료해도 부모는 자동으로 완료되지 않는다. 반대로 부모를 완료하면 남은 하위 할 일도 함께 완료된다 (부모의 완료를 풀 때는 하위를 그대로 둔다)
- [ ] 부모를 지우면 "하위 할 일 N개도 함께 삭제됩니다"라고 묻고, 하위 할 일도 같이 지운다
- [ ] 다른 계정의 할 일을 부모로 지정할 수 없다 (DB 제약으로 막는다. 7장 참고)
- [ ] 브라우저에서 확인

#### US-402: 주간 보드 (월~일) + 드래그로 마감일 변경
**설명:** 사용자로서 한 주의 할 일을 요일별로 보고, 블록을 끌어 다른 날로 옮기고 싶다.

**인수 조건:**
- [ ] "오늘 할 일" 아래에 월요일부터 일요일까지 7칸이 있다. 칸 머리에 `12/15 (월)`처럼 날짜가 있고, 오늘 칸은 강조한다
- [ ] 각 칸에는 마감일이 그날인 할 일이 블록으로 들어간다. 블록 왼쪽에 첫 번째 태그의 색 띠가 있다 (태그가 없으면 회색)
- [ ] [◀ 이전 주] [이번 주] [다음 주 ▶] 버튼으로 주를 옮긴다
- [ ] 블록을 다른 칸에 놓으면 그 할 일의 마감일이 놓은 날짜로 바뀌어 저장되고, 마스터 리스트와 오늘 할 일에도 바로 반영된다
- [ ] 저장에 실패하면 블록을 원래 칸으로 되돌리고 오류 메시지를 보여준다
- [ ] 브라우저에서 확인

#### US-403: 월간 달력 + 드래그로 마감일 변경
**설명:** 사용자로서 한 달의 할 일을 달력으로 보고, 주간 보드처럼 끌어서 날짜를 바꾸고 싶다.

**인수 조건:**
- [ ] 화면 맨 아래에 월요일로 시작하는 달력이 있다. 앞뒤 달의 날짜는 흐리게 보인다
- [ ] [◀ 이전 달] [이번 달] [다음 달 ▶] 버튼으로 달을 옮긴다
- [ ] 한 칸에 블록이 3개를 넘으면 3개만 보이고 `+N개`로 표시한다. 누르면 그날 전체가 펼쳐진다
- [ ] 드래그 동작과 반영 범위는 US-402와 같다
- [ ] 브라우저에서 확인

#### US-404: 오늘 할 일 타이머 (카운트다운)
**설명:** 사용자로서 오늘 할 일마다 예상 시간을 정해 두고, 남은 시간을 보면서 일하고 싶다. 끝냈을 때는 실제로 걸린 시간을 보고 싶다.

**인수 조건:**
- [ ] "오늘" 목록의 상위 할 일 오른쪽에 [⏱ 시간] 버튼이 있다. 하위 할 일에는 타이머가 없다 (동시에 진행할 수 있어서 시간을 더하면 실제와 달라짐). 누르고 `1:30`(1시간 30분), `90`(분), `45분`처럼 적으면 예상 시간이 정해진다
- [ ] [▶]를 누르면 남은 시간이 1초마다 줄어든다. [⏸]로 멈추고 다시 [▶]를 누르면 이어서 센다. 한 번에 하나만 센다
- [ ] 남은 시간을 누르면 예상 시간을 바꿀 수 있다
- [ ] 0이 되면 '띵' 소리와 탭 제목으로 알리고, 그 뒤로는 `+5:00`처럼 넘긴 시간을 빨갛게 센다
- [ ] [↺]를 누르면 확인 후 처음 정한 시간으로 돌아간다
- [ ] 완료하면 타이머가 멈추고 `⏱ 총 1시간 40분 (예상 1시간 30분)`처럼 실제 걸린 시간이 표시된다 (오늘·전체 목록)
- [ ] 이 브라우저(localStorage)에 계정별로 저장한다. 새로고침해도 유지된다 (다른 기기와는 공유하지 않음)
- [ ] 브라우저에서 확인

---

## 4. 기능 요구사항

- FR-1: 앱은 내 컴퓨터의 Node.js 서버로 실행하고, 브라우저에서 `localhost`로 연다.
- FR-2: 화면(`public/`)은 백엔드 API(`/api/...`)에만 요청한다. DB 접근과 접속 키는 백엔드에만 있다.
- FR-3: 할 일 필드는 다음과 같다: 제목(필수, 1~200자), 완료 여부, 마감일(선택, `YYYY-MM-DD`), 태그(선택, 0~10개), 부모 ID(선택, 4단계부터 사용), 만든 시각. 태그는 `tags` 표에 따로 저장하고 `todo_tags` 표로 할 일과 잇는다.
- FR-4: 검색은 제목 부분 일치이고 대소문자를 무시하며, 마스터 리스트에만 적용한다.
- FR-5: "오늘 할 일"은 `마감일 == 오늘(로컬 날짜)`인 항목만 보여준다.
- FR-6: 사용자 입력은 화면에 `textContent`로만 넣는다. HTML로 해석하지 않는다.
- FR-7: SQLite 쿼리는 항상 파라미터 바인딩(`?`)을 쓴다. 문자열을 이어 붙여 SQL을 만들지 않는다.
- FR-8: 서버는 제목 길이, 태그 이름 길이와 개수, 날짜 형식을 검사하고, 어기면 `400`을 반환한다.
- FR-8a: 할 일을 추가·수정할 때 화면은 태그를 이름 배열(`tags: ["공부", "AIFFEL"]`)로 보낸다. 서버는 없는 태그를 만들고, 그 할 일의 태그 연결을 보낸 목록으로 통째로 바꾼다. SQLite 단계에서는 이 과정을 트랜잭션 하나로 묶는다.
- FR-9 (2단계부터): 모든 `/api/todos` 요청은 `Authorization: Bearer` 토큰이 있어야 한다. 없거나 유효하지 않으면 `401`을 반환한다.
- FR-10 (2단계부터): 백엔드는 사용자 토큰으로 Supabase를 호출해서 RLS가 적용되게 한다. `service_role` 키를 쓰지 않는다.
- FR-11 (2단계부터): 남의 할 일이나 없는 할 일을 수정·삭제하면 `404`를 반환한다. 둘을 구분하지 않아서 다른 사람의 할 일이 존재하는지도 알려주지 않는다.
- FR-11a: 화면에 보이는 날짜는 `YYYY/MM/DD`, 저장·API 형식은 `YYYY-MM-DD`(ISO)다.
- FR-11b: 오늘 할 일 순서는 `todos.sort_order`(정수, 작을수록 위)에 저장한다. `PUT /api/todos/order`에 위에서부터의 id 목록을 보내면 0, 1, 2…로 매긴다.
- FR-12 (4단계): 주간·월간에서 블록을 드롭하면 `PATCH /api/todos/:id`로 `due_date`를 바꾸고, 성공하면 모든 영역을 다시 그린다.

## 5. 범위 밖 (Non-Goals)

- 인터넷 배포 (화면과 백엔드는 내 컴퓨터에서만 실행)
- 소셜 로그인, 비밀번호 재설정, 이메일 인증 흐름 꾸미기
- 할 일 공유, 다른 사용자와 같이 편집
- 태그 삭제·이름 바꾸기·색 바꾸기 화면 (어디에도 안 붙은 태그는 자동완성과 필터 칩에 안 보이는 것으로 대신함)
- 알림, 반복 할 일, 우선순위
- 마감일이 지난(밀린) 할 일 별도 표시
- 2단계 이상의 하위 할 일
- 모바일 터치 드래그 (HTML5 드래그는 데스크톱 마우스 기준)
- SQLite 데이터를 Supabase로 옮기기 (2단계는 빈 DB에서 시작)

## 6. 디자인 고려사항

- 한 페이지에 위에서 아래로 배치한다: **[검색·태그 필터·입력] 마스터 리스트(높이 고정, 스크롤) → 오늘 할 일 → (4단계) 주간 보드 → (4단계) 월간 달력**
- 마스터 리스트는 약 280px로 고정해서 화면을 다 차지하지 않게 한다
- 태그마다 색 하나를 정해서 배지, 필터 칩, 블록 색 띠에 같은 색을 쓴다
- 2단계부터 상단 오른쪽에 내 이메일과 [로그아웃]을 둔다
- 따뜻한 회색 배경 + 흰 카드, 강조색은 남보라(`#5b5bd6`) 하나만 쓴다. 글꼴은 Pretendard(무료, CDN), 없으면 시스템 글꼴
- 맨 위에 오늘 날짜와 "남은 일 N", "오늘 완료/전체" 숫자를 둔다
- 입력 카드: 큰 제목 입력칸, 아래 줄에 태그 입력·마감일 버튼·[추가]
- 할 일 한 줄: 둥근 체크 버튼, 제목, 그 아래 마감일·태그. 태그 붙이기·마감일·삭제 아이콘은 마우스를 올리거나 키보드 초점이 있을 때만 보인다 (터치 화면에서는 항상 보임)
- 날짜 입력은 브라우저 기본 날짜 칸을 그대로 보이지 않고, 버튼을 누르면 날짜 선택 창이 열린다

## 7. 기술 고려사항

### 스택 (모두 무료)

| 역할 | 1단계 | 2단계 이후 |
|---|---|---|
| 서버 | Node.js(LTS) + Express | 같음 |
| DB | SQLite + `better-sqlite3` (`todo.db`) | Supabase Postgres + `@supabase/supabase-js` (백엔드에서만) |
| 로그인 | 없음 | Supabase Auth |
| 화면 | 빌드 없는 HTML + 바닐라 JS (`public/`) | 같음 |
| 설정 | `.env` + `dotenv` | 같음 |
| 드래그 (4단계) | 브라우저 기본 HTML5 Drag and Drop API | 같음 |

### 파일 구조 (예상)
```
PRD.md
server.js          # Express 서버 + API
db.js              # 1단계: SQLite 접근 / 2단계: Supabase 접근 (이 파일만 교체)
public/index.html  # 화면 (DB를 모름)
.env.example
.gitignore
docs/verification.md  # 3단계 검증 기록
```

### DB 구조

**구조도** (2단계 기준. 1단계 SQLite에는 `auth_users` 표와 모든 `user_id` 열이 없다)

```mermaid
erDiagram
  auth_users ||--o{ todos : "가진다 (2단계)"
  auth_users ||--o{ tags : "가진다 (2단계)"
  todos ||--o{ todo_tags : "붙은 태그"
  tags ||--o{ todo_tags : "붙은 할 일"
  todos ||--o{ todos : "부모-하위 (4단계)"
  auth_users {
    uuid id PK "Supabase Auth 사용자"
    text email "로그인 이메일"
  }
  todos {
    bigint id PK "고유번호"
    uuid user_id FK "주인 (2단계, RLS 기준)"
    text title "제목 1~200자"
    boolean done "완료 여부"
    date due_date "마감일, 없어도 됨"
    bigint parent_id FK "부모 할 일, 없어도 됨"
    integer sort_order "오늘 할 일 순서"
    timestamptz created_at "만든 시각"
  }
  tags {
    bigint id PK "고유번호"
    uuid user_id FK "주인 (2단계)"
    text name "태그 이름 1~20자"
    smallint color "색 번호 0~7"
  }
  todo_tags {
    bigint todo_id PK "할 일 번호"
    bigint tag_id PK "태그 번호"
    uuid user_id FK "주인 (2단계)"
  }
```

| 관계 | 종류 | 뜻 |
|---|---|---|
| `todos` ↔ `tags` | N:M (`todo_tags`로 연결) | 할 일 하나에 태그 여러 개, 태그 하나에 할 일 여러 개가 붙는다 |
| `auth_users` → `todos`, `tags` | 1:N | 사용자 1명이 할 일과 태그를 여러 개 가진다. RLS는 각 표의 `user_id = auth.uid()`로 거른다 |
| `todos` → `todos` | 1:N (자기 참조) | 부모 할 일 1개에 하위 할 일 여러 개가 달린다. 부모를 지우면 하위도 지워진다 |

- 할 일을 지우면 그 할 일의 `todo_tags` 연결도 같이 지워진다. 태그는 남는다.
- 태그 이름은 사용자마다 따로다. A와 B가 둘 다 `공부` 태그를 가져도 서로 다른 행이다.
- `auth_users`는 Supabase가 관리하는 `auth.users` 표다. 직접 만들지 않는다.

**1단계 — SQLite**
```sql
-- 연결할 때마다 실행한다
PRAGMA foreign_keys = ON;   -- 안 하면 외래 키와 CASCADE가 동작하지 않음
PRAGMA journal_mode = WAL;  -- 읽기와 쓰기가 서로 덜 기다림. todo.db-wal, todo.db-shm 보조 파일이 생김

CREATE TABLE IF NOT EXISTS todos (
  id         INTEGER PRIMARY KEY,  -- 번호는 자동으로 매겨짐 (AUTOINCREMENT 불필요)
  title      TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  done       INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
  due_date   TEXT    CHECK (due_date IS NULL OR date(due_date) IS due_date),  -- 'YYYY-MM-DD'만 허용, 없는 날짜 거부
  parent_id  INTEGER REFERENCES todos(id) ON DELETE CASCADE,  -- 4단계부터 사용
  sort_order INTEGER,  -- 오늘 할 일 안의 순서 (작을수록 위)
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
) STRICT;
CREATE INDEX IF NOT EXISTS idx_todos_due    ON todos(due_date);
CREATE INDEX IF NOT EXISTS idx_todos_parent ON todos(parent_id);

CREATE TABLE IF NOT EXISTS tags (
  id    INTEGER PRIMARY KEY,
  name  TEXT    NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 20),
  color INTEGER NOT NULL CHECK (color BETWEEN 0 AND 7)  -- 색 목록 번호. 실제 색은 화면이 고름
) STRICT;

CREATE TABLE IF NOT EXISTS todo_tags (
  todo_id INTEGER NOT NULL REFERENCES todos(id) ON DELETE CASCADE,
  tag_id  INTEGER NOT NULL REFERENCES tags(id)  ON DELETE CASCADE,
  PRIMARY KEY (todo_id, tag_id)
) STRICT;
CREATE INDEX IF NOT EXISTS idx_todo_tags_tag ON todo_tags(tag_id);
```
- `STRICT`: SQLite는 원래 자료형을 느슨하게 봐서 `INTEGER` 칸에 `'abc'`도 들어간다. `STRICT`를 붙이면 Postgres처럼 자료형을 검사해서, 1단계에서 들어간 값이 2단계에서 거부되는 일을 막는다.

**2단계 — Supabase (`supabase.sql`, SQL Editor에서 실행)**
```sql
create table todos (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 200),
  done       boolean not null default false,
  due_date   date,
  parent_id  bigint,
  sort_order integer,  -- 오늘 할 일 안의 순서
  created_at timestamptz not null default now(),
  unique (id, user_id),
  -- 부모와 자식의 주인이 같아야 한다 (다른 계정의 할 일 밑에 하위 할 일을 만들 수 없음)
  foreign key (parent_id, user_id) references todos(id, user_id) on delete cascade
);
create index on todos (user_id, due_date);
create index on todos (parent_id);

create table tags (
  id      bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name    text not null check (char_length(name) between 1 and 20),
  color   smallint not null check (color between 0 and 7),  -- 색 목록 번호
  unique (user_id, name),
  unique (id, user_id)
);

create table todo_tags (
  todo_id bigint not null,
  tag_id  bigint not null,
  user_id uuid not null default auth.uid(),
  primary key (todo_id, tag_id),
  -- 할 일과 태그가 둘 다 같은 주인의 것이어야 연결된다
  foreign key (todo_id, user_id) references todos(id, user_id) on delete cascade,
  foreign key (tag_id,  user_id) references tags(id, user_id)  on delete cascade
);
create index on todo_tags (tag_id);
create index on todo_tags (user_id);

alter table todos     enable row level security;
alter table tags      enable row level security;
alter table todo_tags enable row level security;

-- (select auth.uid()): 행마다가 아니라 쿼리당 한 번만 계산한다 (Supabase 권장)
create policy "본인 할 일 조회" on todos for select using ((select auth.uid()) = user_id);
create policy "본인 할 일 추가" on todos for insert with check ((select auth.uid()) = user_id);
create policy "본인 할 일 수정" on todos for update using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "본인 할 일 삭제" on todos for delete using ((select auth.uid()) = user_id);

create policy "본인 태그 조회" on tags for select using ((select auth.uid()) = user_id);
create policy "본인 태그 추가" on tags for insert with check ((select auth.uid()) = user_id);

create policy "본인 연결 조회" on todo_tags for select using ((select auth.uid()) = user_id);
create policy "본인 연결 추가" on todo_tags for insert with check ((select auth.uid()) = user_id);
create policy "본인 연결 삭제" on todo_tags for delete using ((select auth.uid()) = user_id);
```
- 외래 키 검사는 RLS와 상관없이 동작한다. 그래서 부모 참조와 태그 연결을 `(…, user_id)` 묶음으로 걸었다. 남의 할 일을 부모로 지정하거나, 남의 할 일이나 태그로 연결을 만들 수 없다.
- `tags`에는 수정·삭제 정책을, `todo_tags`에는 수정 정책을 만들지 않는다. 앱에 그 기능이 없으므로 RLS가 막는 쪽이 기본이다.
- Postgres는 외래 키 칸에 인덱스를 자동으로 만들지 않는다. 그래서 `todos(parent_id)`, `todo_tags(tag_id)`, RLS가 거르는 `todo_tags(user_id)`에 인덱스를 직접 만든다. `todo_tags`의 할 일 쪽 조회는 기본 키 `(todo_id, tag_id)`가 맡는다.
- `todo_tags.user_id`는 `todos`에도 있는 값을 일부러 한 번 더 저장한 칸이다. 이게 없으면 RLS가 행마다 `todos`를 조인해서 확인해야 하고, "할 일과 태그의 주인이 같다"는 제약도 걸 수 없다.

### API

| 메서드 | 경로 | 설명 | 단계 |
|---|---|---|---|
| GET | `/api/todos` | 내 할 일 전체. 각 할 일에 `tags: [{name, color}]` 포함 (`color`는 색 번호 0~7) (검색·필터·자동완성은 화면에서 처리) | 1 |
| POST | `/api/todos` | 추가 `{title, due_date?, tags?: string[], parent_id?}` | 1 |
| PATCH | `/api/todos/:id` | 일부 수정 `{title?, done?, due_date?, tags?: string[]}`. `tags`를 보내면 연결을 통째로 바꿈 | 1 |
| DELETE | `/api/todos/:id` | 삭제 | 1 |
| PUT | `/api/todos/order` | 오늘 할 일 순서 저장 `{ids: [3, 1, 2]}` (위에서부터) | 1 |
| POST | `/api/auth/signup` | 회원가입 `{email, password}` | 2 |
| POST | `/api/auth/login` | 로그인 → `{access_token, email}` | 2 |

- 개인용이라 할 일이 많아야 수천 개다. 전체를 한 번에 받아 화면에서 걸러도 충분하다.
- 날짜는 로컬 시간대로 계산한다. `toISOString()`은 UTC 기준이라 한국 시간 오전 9시 전에는 날짜가 하루 어긋나므로 쓰지 않는다.
- Supabase access token은 기본 1시간 뒤 만료된다. 만료되면 `401` → 다시 로그인하게 한다. (자동 갱신은 범위 밖)

### 비밀값

| 키 | 위치 | 비고 |
|---|---|---|
| `PORT` | `.env` | |
| `SUPABASE_URL` | `.env` | |
| `SUPABASE_PUBLISHABLE_KEY` | `.env` | 예전 이름 anon key. RLS가 켜져 있어야 안전하다 |
| `TEST_A_*`, `TEST_B_*` | `.env` | `npm test`(계정 분리 검사)용 테스트 계정 |
| `service_role` 키 | **쓰지 않음** | RLS를 건너뛰는 관리자 키 |
| DB 비밀번호 | 따로 적어 둠, 코드에 넣지 않음 | 직접 접속하면 RLS가 적용되지 않음 |

## 8. 성공 지표

- 1단계: 서버를 재시작해도 데이터가 100% 남는다
- 2단계: 화면 코드(`public/`)를 거의 바꾸지 않고 저장소를 교체한다 (로그인 화면 추가는 예외)
- 3단계: B 계정의 수정·삭제 시도 3가지(콘솔·curl·화면)가 모두 실패하고 A의 데이터는 변하지 않는다
- Git 기록에 비밀값이 0건이다
- 할 일 추가가 입력 후 Enter 한 번이면 끝난다

## 9. 열린 질문

- 마감일이 지난 미완료 할 일을 "오늘 할 일"에 같이 보여줄까? (현재: 보여주지 않음)
- (4단계) 마감일 없는 할 일을 마스터 리스트에서 주간·월간 칸으로 끌어다 놓아 마감일을 정하게 할까?
- (4단계) 부모의 마감일을 옮기면 하위 할 일의 마감일도 같이 옮길까? (현재: 따로 움직임)
- 태그 필터를 OR(하나라도)로 할까, AND(모두)로 할까? (현재: OR)
