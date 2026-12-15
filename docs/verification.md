# 3단계 검증: 계정 분리 (RLS)

> 확인할 문장: **A 계정으로 만든 할 일을 B 계정에서 바꾸거나 지우려고 해도 데이터가 반환되지 않고, 원래 할 일도 그대로입니다.**

- 날짜: 2026-12-16
- 대상: 로컬 백엔드 `http://localhost:3000/api` → Supabase (RLS 켜짐, publishable 키 + 로그인한 사용자 토큰)
- 계정: 테스트 계정 A, B (이메일·비밀번호·토큰은 기록하지 않음)

## 방법 1. curl

```bash
# 로그인해서 토큰 받기 (A, B 각각)
curl -s -X POST localhost:3000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"A 이메일","password":"A 비밀번호"}'
# → {"email":"...","access_token":"eyJ..."}  → TA, TB 변수에 저장

# A가 할 일 만들기
curl -s -X POST localhost:3000/api/todos -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TA" -d '{"title":"A의 검증용 할 일","due_date":"2026-12-16","tags":["검증"]}'

# B가 A의 할 일(id 10)을 바꾸기 / 지우기
curl -s -X PATCH localhost:3000/api/todos/10 -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TB" -d '{"title":"B가 바꿈","done":true}'
curl -s -X DELETE localhost:3000/api/todos/10 -H "Authorization: Bearer $TB"
```

### 결과

| # | 누가 | 요청 | 응답 | 판정 |
|---|---|---|---|---|
| 1 | A | `POST /api/todos` | 201, `{"id":10,"title":"A의 검증용 할 일","done":false,...,"tags":[{"name":"검증"}]}` | 만들어짐 |
| 2 | B | `PATCH /api/todos/10` (제목·완료 변경) | **404** `{"error":"할 일을 찾을 수 없습니다"}` | ✅ 데이터 반환 없음 |
| 3 | B | `DELETE /api/todos/10` | **404** `{"error":"할 일을 찾을 수 없습니다"}` | ✅ 데이터 반환 없음 |
| 4 | B | `GET /api/todos` | 200, B 목록 2개, id 10 없음 | ✅ A의 할 일이 안 보임 |
| 5 | 토큰 없음 | `GET /api/todos` | **401** `{"error":"로그인이 필요합니다"}` | ✅ 로그인 필요 |
| 6 | A | `GET /api/todos` | 200, id 10: 제목 `A의 검증용 할 일`, `done:false`, 태그 `검증` | ✅ 원래 할 일 그대로 |

## 방법 2. 브라우저 F12 콘솔

계정 B로 로그인한 화면에서 F12 → Console에 입력:

```js
{ // 페이지에 이미 token 변수가 있어서 { }로 감싸고 다른 이름을 쓴다
  const myToken = localStorage.getItem('tada_token');      // 지금 로그인한 B의 토큰
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${myToken}` };
  let r = await fetch('/api/todos/10', { method: 'PATCH', headers, body: JSON.stringify({ title: 'B가 바꿈' }) });
  console.log('수정 시도:', r.status, await r.json());     // 404 {error: '할 일을 찾을 수 없습니다'}
  r = await fetch('/api/todos/10', { method: 'DELETE', headers });
  console.log('삭제 시도:', r.status, await r.json());     // 404
}
```

그다음 A로 로그인하면 `A의 검증용 할 일`이 그대로 있다.

### 결과 (Chrome, 계정 B로 로그인한 상태)

```
PATCH http://localhost:3000/api/todos/10 404 (Not Found)
수정 시도: 404 {error: '할 일을 찾을 수 없습니다'}
DELETE http://localhost:3000/api/todos/10 404 (Not Found)
삭제 시도: 404 {error: '할 일을 찾을 수 없습니다'}
```

직후 A의 id 10 확인: `{"title":"A의 검증용 할 일","done":false,"tags":["검증"]}` → ✅ 그대로

## 왜 막히는가

1. 화면은 백엔드에만 요청한다. Supabase 주소와 키는 `.env`(서버)에만 있다.
2. 백엔드는 **요청한 사람의 토큰**으로 Supabase를 부른다 (`db.js`의 `as(token)`). secret(service_role) 키는 쓰지 않는다.
3. Supabase의 RLS 정책 `(select auth.uid()) = user_id` 때문에 B의 요청에는 A의 행이 **처음부터 안 보인다**. 그래서 수정·삭제된 행이 0개 → 백엔드가 404를 돌려준다.

## 자동 검사

`.env`에 `TEST_A_*`, `TEST_B_*`를 넣고 `npm test` → 같은 시나리오(+ 순서 바꾸기, 하위 할 일로 끼어들기)를 실행한다. 2026-12-16 결과: 통과.
