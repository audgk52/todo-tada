-- Todo Tada! 2단계: Supabase 대시보드 → SQL Editor에 이 파일 내용을 통째로 붙여 넣고 Run
-- (PRD.md 7장 "2단계 — Supabase"와 같은 내용)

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

-- 로그인한 사용자(authenticated)만 표에 접근할 수 있게 권한을 준다. 어떤 행인지는 위 RLS 정책이 거른다.
grant select, insert, update, delete on todos, tags, todo_tags to authenticated;
revoke all on todos, tags, todo_tags from anon;
