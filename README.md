# Todo Tada!

로컬 SQLite에서 시작해 Supabase(로그인 + RLS)로 옮긴 Todo 앱입니다. 화면은 백엔드 API만 부르고, DB와 접속 키는 백엔드에만 있습니다.

## 확인 기록
- 로컬 SQLite에서 서버를 껐다 켜도 투두앱의 기록이 그대로 남는 것을 확인했습니다
- Supabase로 바꾼 뒤에도 동일하게 작동하는것을 확인했습니다
- B 계정으로 A의 할 일을 수정·삭제하면 404가 나고 원래 할 일은 그대로였습니다

## 작동 화면
왼쪽은 터미널(서버), 오른쪽은 브라우저입니다. 로컬 화면은 1단계 버전(커밋 `4e269d9`)으로 찍었습니다.

| 장면 | 로컬 SQLite | Supabase |
|---|---|---|
| 1. 할 일 추가 | <img src="screenshots/local-1-add.png" width="380"> | <img src="screenshots/cloud-1-add.png" width="380"> |
| 2. 서버 끄기 (Ctrl+C) | <img src="screenshots/local-2-stop.png" width="380"> | <img src="screenshots/cloud-2-stop.png" width="380"> |
| 3. 다시 켜고 새로고침 → 그대로 남음 | <img src="screenshots/local-3-restart.png" width="380"> | <img src="screenshots/cloud-3-restart.png" width="380"> |
| 4. 완료 표시 | <img src="screenshots/local-4-done.png" width="380"> | <img src="screenshots/cloud-4-done.png" width="380"> |
| 5. 삭제 | <img src="screenshots/local-5-delete.png" width="380"> | <img src="screenshots/cloud-5-delete-confirm.png" width="185"> <img src="screenshots/cloud-6-delete.png" width="185"> |

**Supabase 대시보드** — `todos` 표에 계정마다 다른 `user_id`로 행이 쌓이고, 표 3개 모두 RLS가 켜져 있고 정책이 있습니다.

| Table Editor (`todos`) | RLS 정책 |
|---|---|
| <img src="screenshots/cloud-7-table.png" width="380"> | <img src="screenshots/cloud-8-rls.png" width="380"> |

## 기능 화면
| | |
|---|---|
| <img src="screenshots/feature-1-signup.png" width="380"><br>가입 시 비밀번호 조건을 실시간으로 표시 | <img src="screenshots/feature-2-list.png" width="380"><br>전체 목록, 태그로 거르기 |
| <img src="screenshots/feature-3-today.png" width="380"><br>오늘 할 일: 우선순위, 하위 할 일, 타이머 | <img src="screenshots/feature-4-timer.png" width="380"><br>카운트다운 타이머 (초과 시간은 빨간색) |
| <img src="screenshots/feature-5-week.png" width="380"><br>주간 보드 | <img src="screenshots/feature-6-month.png" width="380"><br>월간 달력 |
| <img src="screenshots/feature-7-detail.png" width="380"><br>블록을 누르면 상세 창 | |

## 기능
- 할 일 추가·수정·삭제·완료, 제목 검색, 태그(바로 만들어 여러 개), 마감일
- 오늘 할 일: 끌어서 우선순위 정하기, 하위 할 일, 카운트다운 타이머(초과 시간 표시)
- 주간 보드·월간 달력: 블록을 끌어 마감일 변경, 누르면 상세 창
- 회원가입·로그인(Supabase Auth). 내 할 일만 보이고 바꿀 수 있음(RLS)

## 실행
```bash
npm install
cp .env.example .env   # SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY 입력
npm start              # http://localhost:3000
```
처음 한 번 Supabase 대시보드의 SQL Editor에서 `supabase.sql`을 실행합니다.

## 구조
| 파일 | 역할 |
|---|---|
| `public/index.html`, `public/app.js` | 화면 (HTML·CSS / 동작 JS) |
| `server.js` | Express 백엔드 API, 입력 검사, 보안 헤더, 시도 횟수 제한 |
| `openapi.json` | API 명세 (Swagger UI: `/api-docs`) |
| `db.js` | Supabase 접근. 요청한 사용자의 토큰으로 호출해 RLS 적용 |
| `supabase.sql` | 표 3개(todos, tags, todo_tags), RLS 정책, 권한 |
| `api.test.js` | 계정 분리 자동 검사 (`npm test`, `.env`에 테스트 계정 필요) |
| `PRD.md` | 요구사항 문서 |
| `ERD.md` | DB 구조도 (표·관계) |
| `docs/verification.md` | 계정 분리 검증 기록 (curl, F12 콘솔) |
| `screenshots/` | 작동 화면 캡처 |

## API
| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/api/auth/signup`, `/api/auth/login` | 가입·로그인 → `access_token` |
| GET | `/api/todos` | 내 할 일 목록 (태그 포함) |
| POST | `/api/todos` | 추가 `{title, due_date?, tags?, parent_id?}` |
| PATCH | `/api/todos/:id` | 수정 `{title?, done?, due_date?, tags?}` |
| PUT | `/api/todos/order` | 오늘 순서 저장 `{ids: [...]}` |
| DELETE | `/api/todos/:id` | 삭제 (하위 할 일 포함) |

`/api/todos`는 `Authorization: Bearer <토큰>`이 필요합니다. 없으면 401, 다른 계정의 할 일이면 404입니다.

서버를 켠 뒤 **http://localhost:3000/api-docs** 에서 Swagger 문서를 보고 바로 요청해 볼 수 있습니다 (명세: `openapi.json`).

## 보안
- 키는 `.env`에만 두고 Git에 올리지 않습니다. publishable 키만 쓰고 service_role 키는 쓰지 않습니다.
- RLS 정책 `(select auth.uid()) = user_id`로 다른 계정의 할 일은 조회·수정·삭제되지 않습니다. 검증 결과는 `docs/verification.md`에 있습니다.
- 로그인·가입은 같은 IP에서 1분에 10번까지 (`express-rate-limit`).
- `helmet` 보안 헤더와 CSP: 스크립트·글꼴은 이 서버 파일만 실행·사용합니다. 글꼴(Pretendard, SIL OFL)은 `public/fonts`에서 직접 제공합니다.

1단계(로컬 SQLite) 버전은 첫 커밋(`4e269d9`)에 있습니다.
