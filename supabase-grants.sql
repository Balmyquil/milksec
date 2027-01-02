-- MilkSec · 服务端写入权限（在 Supabase SQL Editor 执行一次即可）
-- Supabase 的 service_role 可以绕过 RLS，但仍需要表级 GRANT 才能通过 PostgREST 写入。
-- 如果出现“读取正常，但保存/受理/驳回/打回/添加认证等服务暂时不可用”，执行本文件。

grant usage on schema public to service_role;

grant select, insert, update, delete on table public.accounts to service_role;
grant select, insert, update, delete on table public.user_roles to service_role;
grant select, insert, update, delete on table public.sessions to service_role;
grant select, insert, update, delete on table public.reports to service_role;

do $$
begin
  if to_regclass('public.certifications') is not null then
    execute 'grant select, insert, update, delete on table public.certifications to service_role';
  end if;
end
$$;
