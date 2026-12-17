-- 留言便利貼：防洗版頻率限制。在 Supabase SQL Editor 執行一次即可（需先執行過 guestbook.sql）。
-- 規則：同一位訪客 10 分鐘內最多 3 則；全站 10 分鐘內最多 30 則。超過時資料庫會拒絕新增。
-- 訪客 IP 只以加鹽雜湊保存，用來計算次數，不會儲存原始 IP，也不會公開給前端。

alter table public.guestbook_notes add column if not exists ip_hash text;
create index if not exists guestbook_notes_ip_hash_idx on public.guestbook_notes (ip_hash, created_at desc);

-- 私有 schema：不會透過 Supabase API 公開，存放雜湊用的隨機鹽值與檢查函式。
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.guestbook_settings (
  id   int primary key default 1 check (id = 1),
  salt text not null default gen_random_uuid()::text
);
insert into private.guestbook_settings (id) values (1) on conflict (id) do nothing;

create or replace function private.guestbook_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  headers   json := nullif(current_setting('request.headers', true), '')::json;
  client_ip text := btrim(split_part(coalesce(headers ->> 'x-forwarded-for', ''), ',', 1));
  visitor   text;
begin
  -- 同一時間只處理一筆新增，避免同時送出時繞過計數。
  perform pg_advisory_xact_lock(hashtext('guestbook_notes_rate_limit'));

  select md5(salt || client_ip) into visitor from private.guestbook_settings where id = 1;
  new.ip_hash := visitor;

  if (select count(*) from public.guestbook_notes
      where ip_hash = visitor and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'visitor';
  end if;

  if (select count(*) from public.guestbook_notes
      where created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'global';
  end if;

  return new;
end;
$$;

revoke all on function private.guestbook_rate_limit() from public, anon, authenticated;

drop trigger if exists guestbook_rate_limit on public.guestbook_notes;
create trigger guestbook_rate_limit
  before insert on public.guestbook_notes
  for each row execute function private.guestbook_rate_limit();
