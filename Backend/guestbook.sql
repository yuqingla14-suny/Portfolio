-- 留言便利貼：在 Supabase 專案的 SQL Editor 執行一次即可。
-- 訪客只能「讀取公開留言」與「新增留言」，不能修改或刪除；管理留言請在 Supabase Table Editor 操作。

create table if not exists public.guestbook_notes (
  id         bigint generated always as identity primary key,
  name       text not null default '' check (char_length(name) <= 20),
  message    text not null check (char_length(btrim(message)) between 1 and 160),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists guestbook_notes_created_at_idx on public.guestbook_notes (created_at desc);

alter table public.guestbook_notes enable row level security;

-- 公開讀取：只顯示未隱藏的留言。
drop policy if exists "guestbook public read" on public.guestbook_notes;
create policy "guestbook public read" on public.guestbook_notes
  for select to anon, authenticated
  using (hidden = false);

-- 公開新增：只能新增未隱藏的留言。
drop policy if exists "guestbook public insert" on public.guestbook_notes;
create policy "guestbook public insert" on public.guestbook_notes
  for insert to anon, authenticated
  with check (hidden = false);

-- 欄位權限：訪客只能寫入暱稱與內容，其餘欄位一律由資料庫決定。
revoke all on public.guestbook_notes from anon, authenticated;
grant select (id, name, message, created_at) on public.guestbook_notes to anon, authenticated;
grant insert (name, message) on public.guestbook_notes to anon, authenticated;
