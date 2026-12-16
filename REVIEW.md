# AIFFEL Campus Agent Code Review Template
- 개발자 : 김명하
- 리뷰어 : 최요셉
- 리뷰 대상 : Todo Tada! (https://github.com/household36-ship-it/todo-tada)
- 리뷰 기준 커밋 : `2b59265` (main) · 리뷰 일자 : 2026-12-16

> 리뷰 방법
> - 코드 읽기: `server.js`, `db.js`, `supabase.sql`, `public/app.js`, `api.test.js`, `docs/`
> - 직접 실행: Supabase 접속 정보 없이 가짜 주소로 서버를 띄웠습니다. 그 상태에서 curl로 입력 검사, 401 응답, 보안 헤더, 시도 횟수 제한을 확인했습니다.
> - 그 밖의 점검: `npm audit`, Git 전체 이력에서 키·`.env` 검색
> - 실제 Supabase에 붙여서 하는 동작(로그인, 저장, 계정 분리)은 리뷰어가 직접 돌리지 못했습니다. 이 부분은 개발자가 남긴 스크린샷과 검증 기록(`docs/verification.md`)을 근거로 판단했습니다.

# ART(Agent Review Template)
[x]  1. 원하는 기능이 의도한 대로 동작하나요?
- PRD 1단계: 할 일 추가·목록·완료·삭제(CRUD)가 되고, 서버를 껐다 켜도 데이터가 남는지
  - ✅ 첫 커밋 `4e269d9`(SQLite)에 구현되어 있습니다. README의 `screenshots/local-1~5`에 추가 → 서버 끄기 → 다시 켜기 → 완료 → 삭제 순서로 근거가 있습니다.
- PRD 2단계: Supabase로 바꾼 뒤에도 똑같이 동작하고, 회원가입·로그인이 되는지
  - ✅ `screenshots/cloud-1~8`에 같은 흐름과 Supabase Table Editor, RLS 정책 화면이 있습니다. 로그인은 Supabase Auth를 쓰고, 가입 화면에서 비밀번호 조건을 실시간으로 보여 줍니다(`feature-1-signup.png`).
- 검색, 태그(여러 개), 마감일, 오늘 할 일(우선순위 끌기, 하위 할 일, 타이머)이 PRD 인수 조건대로 동작하는지
  - ✅ 코드와 스크린샷(`feature-2~4`)으로 확인했습니다. 태그는 할 일 하나에 1~20자, 10개까지입니다. 하위 할 일은 한 단계까지만 허용하고, 부모를 지우면 하위도 함께 지워집니다(DB `on delete cascade`).
- (선택) PRD 4단계: 주간 보드·월간 달력에서 블록을 끌어 마감일이 바뀌고, 누르면 상세 창이 뜨는지
  - ✅ 선택 단계까지 구현했습니다(`6304f28`, 스크린샷 `feature-5~7`).
- 빈 제목, 200자 초과, 할 일 없음 같은 경계 상황에서 의도대로 처리되는지
  - ✅ 직접 실행해서 확인한 결과:

    | 요청 | 응답 |
    |---|---|
    | 제목이 공백뿐 / 201자 | 400 `제목은 1~200자여야 합니다` |
    | 마감일 `2026-02-30` (없는 날짜) | 400 `마감일은 YYYY-MM-DD 형식이어야 합니다` |
    | 태그 11개 | 400 `태그는 할 일 하나에 10개까지입니다` |
    | `done: "yes"` | 400 `done은 true/false여야 합니다` |
    | 깨진 JSON | 400 `잘못된 JSON입니다` |
    | 순서 저장 `ids: [1, 1]` | 400 `ids는 중복 없는 정수 배열이어야 합니다` |
    | 약한 비밀번호로 가입 | 400, 빠진 조건을 하나씩 알려 줌 |

  - 할 일이 없을 때와 검색 결과가 없을 때 안내 문구를 따로 보여 줍니다(`app.js` 504행).
- 실제 실행 화면/결과물을 캡처하여 근거로 첨부 (`screenshots/` 참고)
  - ✅ 20장이 README에 단계별 표로 정리되어 있습니다.

[x]  2. 보안 검토를 수행했나요?
- Supabase 키 등 민감 정보가 코드에 하드코딩되지 않고 `.env`에만 있는지 (`.gitignore`, 커밋 이력 확인)
  - ✅ `db.js`가 `process.env`에서 읽고, `.env`·`todo.db`가 `.gitignore`에 있습니다. Git 전체 이력에서 키처럼 생긴 값과 `.env` 파일을 검색했고, 나온 것이 없습니다.
- publishable 키만 쓰고 service_role 키는 쓰지 않는지
  - ✅ 코드에 service_role 키가 없습니다. `.env.example`에도 넣지 말라고 적혀 있습니다.
- DB 접근 코드가 백엔드(`server.js`, `db.js`)에만 있고, 화면(`public/`)에는 없는지
  - ✅ `app.js`는 `/api/...`만 부르고 Supabase 주소와 키를 모릅니다. CSP `default-src 'self'`라서 다른 주소로 요청하는 것도 막힙니다.
- RLS가 `todos`·`tags`·`todo_tags` 표 모두에 켜져 있고, 다른 계정의 할 일을 조회·수정·삭제할 수 없는지 (A/B 계정 교차 검증)
  - ✅ `supabase.sql`에서 3개 표 모두 RLS를 켜고 `(select auth.uid()) = user_id` 정책을 두었습니다. 로그인하지 않은 사용자(`anon`)는 권한을 아예 회수했습니다.
  - ✅ 복합 외래 키 `(parent_id, user_id)`, `(todo_id, user_id)`를 썼습니다. 그래서 남의 할 일 밑에 하위 할 일을 만들거나 남의 태그를 붙일 수 없습니다. RLS만 믿지 않고 DB 구조로 한 번 더 막은 점이 좋습니다.
  - ✅ A/B 계정 교차 검증을 curl, 브라우저 F12 콘솔, 자동 테스트(`npm test`) 세 가지로 했습니다(`docs/verification.md`).
- 사용자 입력값 검증(제목 길이·빈 값), 인증 없는 요청에 401, 로그인 시도 횟수 제한, helmet/CSP 적용 확인
  - ✅ 입력 검증은 서버(`parseTodo`)와 DB(CHECK 제약) 두 곳에서 합니다.
  - ✅ 토큰 없이 `GET /api/todos`를 보내면 401이 옵니다(직접 확인).
  - ✅ `/api/auth`에 같은 IP로 11번 보내면 10번까지는 처리되고, 그 뒤로는 429가 옵니다(직접 확인).
  - ✅ 응답 헤더에 CSP, `X-Frame-Options`, `X-Content-Type-Options: nosniff`가 있고 `X-Powered-By`는 없습니다(직접 확인).
  - ✅ 사용자 글자는 `textContent`로만 화면에 넣습니다. `innerHTML`은 고정 아이콘에만 씁니다. 그래서 XSS 위험이 낮습니다.
- 외부 패키지(express, supabase-js, helmet 등)와 글꼴의 출처·라이선스·위험 검토했는지
  - ✅ `npm audit` 결과 취약점 0개입니다. 의존성은 5개로 적고, 모두 널리 쓰는 패키지입니다.
  - ✅ 글꼴(Pretendard, SIL OFL)은 외부 CDN 대신 서버에서 직접 제공합니다. README에 라이선스도 밝혔습니다.
  - 참고: `npm install` 때 `@scarf/scarf`(swagger-ui-express가 함께 설치하는 사용 통계 패키지)의 postinstall 스크립트가 경고로 표시됩니다. 실행이 막혀 있어 동작에는 문제가 없습니다.

[ ]  3. 에러가 난 부분을 디버깅하여 "문제를 해결한 기록"을 남겼나요? (일부 충족)
- 에이전트가 만든 코드의 오류를 어떻게 발견하고 수정했는지 (예: 태그 저장 오류 수정 커밋)
  - ✅ 태그 저장 오류(`2f956bb`)는 원인부터 해결까지 기록이 잘 남아 있습니다. 태그 이름을 URL 필터에 넣었더니, Supabase 앞단 방화벽이 SQL처럼 생긴 글자를 막아 서버 오류가 났습니다. 그 결과 할 일이 태그 없이 반쯤 저장됐습니다. 이를 고치려고 태그 이름을 URL에서 빼고, 실패하면 방금 만든 할 일을 지우게 했습니다. 이 과정이 커밋 메시지, `docs/security-checklist.md`, `db.js` 주석에 적혀 있습니다.
- SQLite → Supabase 전환 중 생긴 문제와 해결 과정이 기록되어 있는지
  - 🟡 전환 결과(`895292f`)와 확인 기록은 있습니다. 하지만 전환하면서 실제로 부딪힌 오류와 시행착오 기록은 따로 없습니다. 예를 들면 RLS 정책을 처음 넣었을 때의 문제나 이메일 인증 설정 같은 것입니다.
- 계정 분리 검증 기록(`docs/verification.md`, `api.test.js`)으로 결과를 다시 확인할 수 있는지
  - ✅ 실행한 명령, 응답, 판정이 표로 남아 있습니다. `npm test`로 같은 시나리오를 다시 돌릴 수 있습니다. 순서 바꾸기와 하위 할 일로 끼어들기 같은 추가 공격 경로도 테스트에 들어 있습니다.
- 새로운 시도 및 추가 실험이 커밋/문서로 기록되어 있는지
  - ✅ 커밋이 PRD 단계(1단계 → 2단계 → 3단계 → 4단계 → 보안 보강)에 맞춰 나뉘어 있어서 진행 과정을 따라가기 쉽습니다.
  - ✅ SQL 주입 문자열(`Robert'); DROP TABLE todos;--` 등)로 직접 공격해 본 실험이 보안 체크리스트에 있습니다.
  - 🟡 실패했거나 되돌린 시도는 커밋에 거의 드러나지 않습니다. 디버깅 기록(`docs/debugging.md` 같은 문서)을 따로 두면 이 항목을 완전히 채울 수 있습니다.

# 참고 링크 및 코드 개선

## 1. 리뷰 시 참고한 링크가 있다면 링크와 간략한 설명을 첨부합니다.
- [Supabase — Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security): `(select auth.uid())`로 감싸 쿼리당 한 번만 계산하는 권장 방식을 확인했습니다. `supabase.sql`이 이 방식을 따릅니다.
- [Supabase — Database Functions](https://supabase.com/docs/guides/database/functions): 아래 개선 제안 1·2에서 쓰는, 여러 작업을 하나로 묶는 Postgres 함수(RPC) 설명입니다.
- [Helmet](https://helmetjs.github.io/): `helmet` 기본 헤더와 CSP 설정 항목을 확인했습니다.
- [express-rate-limit (npm)](https://www.npmjs.com/package/express-rate-limit): 로그인 시도 제한 설정(`windowMs`, `limit`)을 확인했습니다.
- [OWASP — HTML5 Security Cheat Sheet, Local Storage](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#local-storage): 로그인 토큰을 localStorage에 둘 때의 위험을 확인했습니다(개선 제안 4).
- 저장소 안의 `docs/security-checklist.md`, `docs/verification.md`: 개발자가 직접 정리한 보안 점검표와 검증 기록입니다.

## 2. 리뷰를 통해 개선을 제안할 부분이 있다면 내용과 간략한 설명을 첨부합니다.
1. **순서 저장이 요청을 너무 많이 보냅니다** (`db.js` `reorderTodos`)
   - 할 일마다 Supabase에 update 요청을 따로 보냅니다. 서버는 `ids`를 1000개까지 받으므로, 한 번 저장에 요청이 최대 1000개 나갑니다. 게다가 `/api/todos`에는 시도 횟수 제한이 없습니다.
   - 제안: 순서 저장을 Postgres 함수(RPC) 하나로 묶어 요청 한 번에 끝냅니다. 그리고 `ids` 상한을 오늘 할 일 규모(예: 100)로 낮추고, `/api/todos` 전체에도 넉넉한 제한을 둡니다.
2. **태그를 바꾸다 실패하면 기존 태그가 사라질 수 있습니다** (`db.js` `setTags`)
   - 수정할 때 "기존 연결 삭제 → 새 연결 추가"를 서로 다른 요청으로 합니다. 추가가 실패하면 그 할 일의 태그가 모두 빠진 채로 남습니다. 할 일을 새로 만들 때는 되돌리는 처리가 있지만, 수정할 때는 없습니다. 개발자도 체크리스트에 🟡로 적어 둔 부분입니다.
   - 제안: 1번과 같은 RPC로 묶어, 전부 되거나 전부 안 되게 합니다.
3. **태그를 지우거나 이름을 바꿀 방법이 없습니다**
   - `tags` 표에는 select/insert 정책만 있고, 코드에도 태그 삭제 기능이 없습니다. 할 일에서 뗀 태그가 계속 쌓이고, 태그 필터 목록도 점점 길어집니다.
   - 제안: 어느 할 일에도 연결되지 않은 태그를 정리하는 기능을 더하거나, 태그 관리 화면에 delete/update 정책과 API를 추가합니다.
4. **로그인 유지 시간이 짧고, 토큰이 localStorage에 있습니다**
   - `autoRefreshToken: false`이고 refresh token을 쓰지 않습니다. 그래서 access token이 만료되면(Supabase 기본 1시간) 다시 로그인해야 합니다. localStorage는 XSS가 생기면 읽힐 수 있는 위치입니다. 지금은 CSP와 `textContent` 덕분에 위험이 낮습니다.
   - 제안: refresh token으로 토큰을 갱신하고, 장기적으로는 `HttpOnly` 쿠키에 토큰을 두는 방식을 검토합니다.
5. **비밀번호 규칙이 두 곳에 따로 있습니다** (`server.js` 77행, `app.js` 769행)
   - 같은 규칙이 서버와 화면에 따로 적혀 있어서, 한쪽만 고치면 어긋납니다. 그리고 `server.js` 주석에는 화면 쪽 규칙이 "index.html"에 있다고 되어 있지만, 실제 위치는 `app.js`입니다.
   - 제안: 서버가 규칙 목록을 API로 내려 주거나, 최소한 주석을 `app.js`로 고칩니다.
6. **Supabase 없이 돌릴 수 있는 테스트가 없습니다**
   - `npm test`는 실제 Supabase 테스트 계정이 있어야 돌아가고, 없으면 건너뜁니다. 그래서 입력 검사(400 응답), 401, 시도 횟수 제한처럼 DB가 필요 없는 부분도 자동으로 확인되지 않습니다.
   - 제안: 이번 리뷰에서 curl로 확인한 경계값 검사들을 `node --test` 테스트로 옮깁니다. 그러면 누구나 `.env` 없이도 돌릴 수 있습니다.
7. **백업이 없습니다** (개발자 체크리스트 ❌ 항목)
   - 무료 요금제라 자동 백업이 없습니다. `supabase db dump`나 표별 CSV 내보내기로 한 번 받아 두고, 새 프로젝트에 복구까지 해 보기를 권합니다.

# 총평
PRD를 먼저 쓰고, 단계(SQLite → Supabase → 계정 분리 검증 → 선택 기능)마다 커밋을 나눠 진행한 점이 돋보입니다. 그래서 무엇을 언제 어떻게 만들었는지 따라가기 쉽습니다. 필수 단계인 1~3단계와 선택 단계인 4단계(하위 할 일, 주간 보드, 월간 달력)까지 모두 구현했고, 근거로 스크린샷 20장과 검증 기록을 남겼습니다.

보안이 특히 탄탄합니다. 키를 `.env`에만 두고, 사용자 토큰으로 DB를 불러 RLS를 적용했습니다. 여기에 복합 외래 키로 남의 데이터에 끼어드는 경로까지 막았습니다. 서버와 DB 두 곳에서 입력을 검사하고, helmet/CSP와 로그인 시도 제한도 넣었습니다. 리뷰어가 직접 돌려 본 입력 검사와 보안 헤더도 모두 문서에 적힌 대로 동작했습니다.

아쉬운 점은 두 가지입니다. 첫째, 디버깅 과정이 태그 저장 오류 하나 말고는 기록이 적습니다. 특히 SQLite → Supabase 전환 중의 시행착오가 남아 있지 않습니다. 둘째, 순서 저장과 태그 수정이 여러 요청으로 나뉘어 있어 원자성과 요청 수 문제가 있습니다(개선 제안 1·2). 디버깅 기록 문서와 RPC 묶기, 그리고 Supabase 없이 돌릴 수 있는 테스트를 더하면 완성도가 한층 높아질 것 같습니다.
