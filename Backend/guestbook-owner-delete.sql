-- 允許訪客刪除自己在目前瀏覽器新增的留言。
-- 在已有 guestbook_notes 資料表的 Supabase 專案執行一次。

alter table public.guestbook_notes
  add column if not exists owner_token_hash text;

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

-- 讓 PostgREST 重新讀取資料表欄位，避免新增請求因舊 schema cache 回傳 PGRST204。
notify pgrst, 'reload schema';
