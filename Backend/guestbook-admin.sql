-- 留言牆管理 API。請在 Supabase SQL Editor 執行一次。
-- 執行後先執行底下的 token 產生查詢，再將產生的 token 放到私有設定表。

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

create table if not exists private.guestbook_admin_settings (
  id smallint primary key check (id = 1),
  token_hash text not null
);
revoke all on private.guestbook_admin_settings from public, anon, authenticated;

create or replace function private.guestbook_admin_token_valid(p_token text)
returns boolean
language sql
security definer
set search_path = pg_catalog, private, extensions
as $$
  select exists (
    select 1
    from private.guestbook_admin_settings
    where id = 1
      and token_hash = encode(extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256'), 'hex')
  );
$$;
revoke all on function private.guestbook_admin_token_valid(text) from public, anon, authenticated;

create or replace function public.admin_list_guestbook(p_token text)
returns table (id bigint, name text, message text, hidden boolean, created_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, private, extensions
as $$
begin
  if not private.guestbook_admin_token_valid(p_token) then
    raise exception '管理密鑰錯誤' using errcode = '42501';
  end if;
  return query
    select n.id, n.name, n.message, n.hidden, n.created_at
    from public.guestbook_notes as n
    order by n.created_at desc
    limit 500;
end;
$$;
revoke all on function public.admin_list_guestbook(text) from public;
grant execute on function public.admin_list_guestbook(text) to anon, authenticated;

create or replace function public.admin_manage_guestbook(p_token text, p_note_id bigint, p_action text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  affected integer;
begin
  if not private.guestbook_admin_token_valid(p_token) then
    raise exception '管理密鑰錯誤' using errcode = '42501';
  end if;
  if p_action = 'delete' then
    delete from public.guestbook_notes where id = p_note_id;
  elsif p_action in ('hide', 'show') then
    update public.guestbook_notes
      set hidden = (p_action = 'hide')
      where id = p_note_id;
  else
    raise exception '不支援的留言管理操作' using errcode = '22023';
  end if;
  get diagnostics affected = row_count;
  if affected = 0 then raise exception '找不到這則留言' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.admin_manage_guestbook(text, bigint, text) from public;
grant execute on function public.admin_manage_guestbook(text, bigint, text) to anon, authenticated;

-- 清除使用者指定的連線測試留言，只刪除內容完全相同的留言。
delete from public.guestbook_notes where message = '留言牆連線測試';

-- 產生一組只供管理後台使用的密鑰，複製查詢結果後再執行下一段。
select encode(extensions.gen_random_bytes(32), 'hex') as admin_token;

-- 將下方字串替換成上一個查詢產生的 token 後執行；資料庫只會保存 SHA-256 雜湊。
-- insert into private.guestbook_admin_settings (id, token_hash)
-- values (1, encode(extensions.digest(convert_to('PASTE_GENERATED_TOKEN_HERE', 'UTF8'), 'sha256'), 'hex'))
-- on conflict (id) do update set token_hash = excluded.token_hash;
