-- ============================================================================
-- MilkSec · Supabase 初始化 / 升级脚本（Netlify 服务端会话 + 明文密码）
-- ----------------------------------------------------------------------------
-- 用法：Supabase 控制台 → SQL Editor → 粘贴全部内容 → Run。
-- 脚本可重复执行：不会清空已有账号、举报或身份数据。
--
-- 本版本的结构：
--   · 账号密码按要求继续以【明文】保存在 public.accounts.password 中；
--     没有哈希、没有自动加密。加密由项目所有者自行处理。
--   · 登录逻辑移到 Netlify Function（/api/*），浏览器不接触数据库密钥；
--   · 旧的浏览器可调用 RPC（register_account / login_account / submit_report）会被删除；
--   · 新增 user_roles（身份表，默认“游客”）和 sessions（服务端会话表）；
--   · 只允许 service_role 调用新的认证 RPC 和访问表。
--
-- ⚠️ 安全提醒
--   明文保存密码代表数据库管理员、能访问数据库备份或 service key 的人都能看到密码。
--   请务必：不要把 service key 写进前端、不要提交到 Git、限制 Supabase 项目访问权限，
--   并自行处理数据库加密（例如磁盘/备份加密、应用层加密或迁移到哈希方案）。
--
-- 执行后，在 Netlify 环境变量里配置：
--   SUPABASE_URL                你的项目地址，例如 https://xxxx.supabase.co
--   SUPABASE_SERVICE_ROLE_KEY   Supabase 的 service_role / secret key（只放服务端）
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. 账号表：账号 + 明文密码（按需求保留）
-- ---------------------------------------------------------------------------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  display_name text,
  avatar_url text,
  password text not null,
  created_at timestamptz not null default now(),
  last_login_at timestamptz
);

-- 昵称列：老项目自动补列；为空（NULL 或纯空白）时统一回填为用户名。
alter table public.accounts add column if not exists display_name text;
-- 头像地址列：保存正式上传到 Storage 公开 bucket `images` 后的公开 URL。
alter table public.accounts add column if not exists avatar_url text;
update public.accounts
   set display_name = username
 where display_name is null
    or btrim(display_name) = '';

-- 旧版浏览器可调用的 RPC 先删除：注册、登录、举报全部改由 Netlify Function 处理。
drop function if exists public.register_account(text, text);
drop function if exists public.login_account(text, text);
drop function if exists public.submit_report(text, text);
drop function if exists public.submit_report(text, text, text);

-- 账号名不区分大小写唯一。
create unique index if not exists accounts_username_lower_key
  on public.accounts (lower(username));

comment on table public.accounts is
  'MilkSec 成员账号。按要求以明文保存账号密码，仅限学习 / 演示；访问仅允许 service_role。';
comment on column public.accounts.password is
  '明文密码（未哈希、未自动加密），仅限演示；加密方案由项目所有者自行处理。';
comment on column public.accounts.display_name is
  '成员昵称；为空（NULL 或纯空白）时使用 username 作为显示名。';
comment on column public.accounts.avatar_url is
  '成员头像公开 URL（Supabase Storage bucket: images）；为空时前端回退显示昵称首字。';

alter table public.accounts enable row level security;
revoke all on table public.accounts from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. 举报表
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.accounts(id) on delete set null,
  reporter_username text not null,
  reported_id text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);

alter table public.reports add column if not exists details text not null default '';

comment on table public.reports is
  'MilkSec 举报记录；由 Netlify Function 使用当前服务端会话写入，浏览器不能直接读写。';
comment on column public.reports.reporter_id is '举报人账号 id；账号删除后置空，举报记录保留。';
comment on column public.reports.reporter_username is '提交举报时的举报人账号名快照。';
comment on column public.reports.reported_id is '被举报id（去除首尾空格后保存）。';
comment on column public.reports.details is '举报详情（选填，最多 300 字）。';

alter table public.reports enable row level security;
revoke all on table public.reports from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. 身份表：user_id → role，默认“游客”
--    · 注册时 create_member_account 会自动插入“游客”；
--    · 老账号会在这里补齐“游客”；
--    · 管理员可以在 SQL Editor 里手动调整身份。
-- ---------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id uuid primary key references public.accounts(id) on delete cascade,
  role text not null default '游客',
  updated_at timestamptz not null default now()
);

comment on table public.user_roles is
  'MilkSec 成员身份表：user_id 对应 accounts.id，role 默认“游客”。登录后由 Netlify Function 读取。';

insert into public.user_roles (user_id, role)
select a.id, '游客'
from public.accounts as a
on conflict (user_id) do nothing;

alter table public.user_roles enable row level security;
revoke all on table public.user_roles from public, anon, authenticated;

-- 管理员调整身份示例（把 <成员UUID> 换成界面“成员编号”里看到的完整 UUID）：
-- insert into public.user_roles (user_id, role) values ('<成员UUID>', '管理员')
-- on conflict (user_id) do update set role = excluded.role, updated_at = now();

-- ---------------------------------------------------------------------------
-- 4. 服务端会话表：只保存随机令牌的 SHA-256，不保存原始令牌
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  token_hash text primary key,
  user_id uuid not null references public.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists sessions_user_id_idx on public.sessions (user_id);
create index if not exists sessions_expires_at_idx on public.sessions (expires_at);

comment on table public.sessions is
  'MilkSec 服务端登录会话。token_hash = SHA-256(随机 Cookie 令牌)，原始令牌只存在浏览器 HttpOnly Cookie 中。';

alter table public.sessions enable row level security;
revoke all on table public.sessions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. 只给 Netlify Function 使用的认证 RPC（service_role）
--    ⚠️ 明文密码：这里直接写入和比较 public.accounts.password。
-- ---------------------------------------------------------------------------
-- 返回列新增了 display_name、avatar_url，先移除旧函数再重建（脚本末尾会重新授权）。
drop function if exists public.create_member_account(text, text);
drop function if exists public.authenticate_member(text, text);

create or replace function public.create_member_account(p_username text, p_password text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  created_at timestamptz,
  last_login_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text := btrim(coalesce(p_username, ''));
  v_display_name text;
  v_avatar_url text;
  v_id uuid;
  v_created_at timestamptz;
  v_last_login_at timestamptz;
begin
  if char_length(v_username) < 3 or char_length(v_username) > 24 then
    raise exception '账号长度需要在 3–24 位之间。' using errcode = 'P0001';
  end if;

  if v_username ~ '[[:space:]]' then
    raise exception '账号里不能有空格。' using errcode = 'P0001';
  end if;

  if p_password is null or char_length(p_password) < 6 or char_length(p_password) > 64 then
    raise exception '密码长度需要在 6–64 位之间。' using errcode = 'P0001';
  end if;

  -- 新账号的昵称默认等于用户名，后面可由管理员在 accounts.display_name 里修改。
  insert into public.accounts as a (username, display_name, password, last_login_at)
  values (v_username, v_username, p_password, now())
  returning a.id, a.username, a.display_name, a.avatar_url, a.created_at, a.last_login_at
    into v_id, v_username, v_display_name, v_avatar_url, v_created_at, v_last_login_at;

  insert into public.user_roles (user_id, role)
  values (v_id, '游客')
  on conflict (user_id) do nothing;

  return query select v_id, v_username, v_display_name, v_avatar_url, v_created_at, v_last_login_at;

exception
  when unique_violation then
    raise exception '这个账号已经被注册了，换一个试试。' using errcode = 'P0001';
end;
$$;

create or replace function public.authenticate_member(p_username text, p_password text)
returns table (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  created_at timestamptz,
  last_login_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text := btrim(coalesce(p_username, ''));
  v_password text := coalesce(p_password, '');
  v_id uuid;
  v_name text;
  v_display_name text;
  v_avatar_url text;
  v_created_at timestamptz;
  v_last_login_at timestamptz;
begin
  if v_username = '' or v_password = '' then
    return;
  end if;

  select a.id, a.username, coalesce(nullif(btrim(a.display_name), ''), a.username), a.avatar_url, a.created_at
    into v_id, v_name, v_display_name, v_avatar_url, v_created_at
  from public.accounts as a
  where lower(a.username) = lower(v_username)
    and a.password = v_password
  limit 1;

  if v_id is null then
    return;
  end if;

  update public.accounts as a
     set last_login_at = now()
   where a.id = v_id
  returning a.last_login_at into v_last_login_at;

  return query select v_id, v_name, v_display_name, v_avatar_url, v_created_at, v_last_login_at;
end;
$$;

comment on function public.create_member_account(text, text) is
  'MilkSec 服务端注册：校验账号密码、明文写入 accounts（display_name 默认等于用户名）、写入默认“游客”身份。仅 service_role 可调用。';
comment on function public.authenticate_member(text, text) is
  'MilkSec 服务端登录校验：按明文密码比对、解析显示昵称（空昵称回退用户名）并更新 last_login_at。仅 service_role 可调用。';

revoke all on function public.create_member_account(text, text) from public, anon, authenticated;
revoke all on function public.authenticate_member(text, text) from public, anon, authenticated;
grant execute on function public.create_member_account(text, text) to service_role;
grant execute on function public.authenticate_member(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 6. 表权限：只给 service_role（Netlify Function 使用），anon / authenticated 无直接权限
-- ---------------------------------------------------------------------------
grant usage on schema public to service_role;
grant select, insert, update on table public.accounts to service_role;
grant select, insert on table public.reports to service_role;
grant select on table public.user_roles to service_role;
grant select, insert, update, delete on table public.sessions to service_role;

-- 让 PostgREST 刷新函数缓存（一般执行完 SQL 后也会自动刷新）。
notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- 7. 自查（可选，仅 SQL Editor 使用）
--    结果包含明文密码，请勿截图或发到公开场合。
-- ---------------------------------------------------------------------------
-- select id, username, display_name, avatar_url, password, created_at, last_login_at
-- from public.accounts order by created_at desc;

-- 身份：默认都是“游客”，管理员可以按需修改
-- select a.username, r.role, r.updated_at
-- from public.accounts a left join public.user_roles r on r.user_id = a.id
-- order by a.created_at desc;

-- 举报
-- select id, reporter_id, reporter_username, reported_id, details, created_at
-- from public.reports order by created_at desc;

-- 活跃会话（只保存 token 的 SHA-256，不保存原始 Cookie）
-- select user_id, created_at, expires_at from public.sessions where expires_at > now();
