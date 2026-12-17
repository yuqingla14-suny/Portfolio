-- 留言便利貼：在 Supabase 專案的 SQL Editor 執行一次即可。
-- 訪客只能讀取、新增留言；新留言可由同一瀏覽器持有的刪除憑證刪除。管理留言請用後台管理功能。

create table if not exists public.guestbook_notes (
  id         bigint generated always as identity primary key,
  name       text not null default '' check (char_length(name) <= 20),
  message    text not null check (char_length(btrim(message)) between 1 and 160),
  owner_token_hash text,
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

-- 欄位權限：訪客可寫入暱稱、內容與刪除憑證雜湊；留言 ID、隱藏狀態與時間由資料庫決定。
revoke all on public.guestbook_notes from anon, authenticated;
grant select (id, name, message, created_at) on public.guestbook_notes to anon, authenticated;
grant insert (name, message, owner_token_hash) on public.guestbook_notes to anon, authenticated;

create or replace function public.delete_guestbook_note(p_note_id bigint, p_owner_token_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.guestbook_notes as note
  where note.id = p_note_id and note.owner_token_hash = p_owner_token_hash;
  return found;
end;
$$;

revoke all on function public.delete_guestbook_note(bigint, text) from public, anon, authenticated;
grant execute on function public.delete_guestbook_note(bigint, text) to anon, authenticated;
