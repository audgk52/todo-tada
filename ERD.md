# ERD (DB 구조도) — Todo Tada!

2단계(Supabase) 기준입니다. 1단계 SQLite에는 `auth_users` 표와 모든 `user_id` 열이 없습니다.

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

표를 만드는 SQL: `supabase.sql` (2단계), 1단계 SQLite 스키마는 `PRD.md` 7장에 있습니다.
