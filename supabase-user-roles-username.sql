-- MilkSec · 在 user_roles 中冗余保存用户名，方便在数据库里直接查看身份
-- 在 Supabase SQL Editor 执行一次即可，可重复执行。

alter table public.user_roles add column if not exists username text;

-- 回填已有身份记录
update public.user_roles r
   set username = a.username
  from public.accounts a
 where a.id = r.user_id
   and r.username is distinct from a.username;

create index if not exists user_roles_username_idx
  on public.user_roles (username);

-- 新增/修改 user_roles 时，从 accounts 自动填充用户名
create or replace function public.user_roles_fill_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select a.username into NEW.username
    from public.accounts a
   where a.id = NEW.user_id;
  return NEW;
end;
$$;

drop trigger if exists user_roles_fill_username on public.user_roles;
create trigger user_roles_fill_username
  before insert or update on public.user_roles
  for each row execute function public.user_roles_fill_username();

-- 账号改名后，同步更新 user_roles.username
create or replace function public.accounts_sync_user_roles_username()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.user_roles
     set username = NEW.username
   where user_id = NEW.id;
  return NEW;
end;
$$;

drop trigger if exists accounts_sync_user_roles_username on public.accounts;
create trigger accounts_sync_user_roles_username
  after update of username on public.accounts
  for each row execute function public.accounts_sync_user_roles_username();
