-- MilkSec · 成员认证标签（在 Supabase SQL Editor 执行一次即可）
-- 权限：只有 Workers 服务端（service_role）读写；公开主页通过 /api/member 读取。
-- 上限：每位成员最多 3 个认证，API 和数据库触发器双重限制。

create table if not exists public.certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.accounts(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 24),
  created_by uuid references public.accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists certifications_user_id_idx
  on public.certifications (user_id);

alter table public.certifications enable row level security;

revoke all on table public.certifications from anon, authenticated;
grant select, insert, update, delete on table public.certifications to service_role;

create or replace function public.enforce_certification_limit()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (select count(*) from public.certifications where user_id = new.user_id) >= 3 then
    raise exception '每位成员最多只能有 3 个认证。' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists certifications_limit on public.certifications;
create trigger certifications_limit
  before insert on public.certifications
  for each row execute function public.enforce_certification_limit();
