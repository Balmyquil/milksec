# MilkSec · 网络安全爱好者组织官网

一个深色终端风格的网络安全爱好者组织官网，页面拆分为四个独立界面：官网首页、登录注册、成员主界面、成员作风举报。

登录注册已经改成服务端流程：前端只请求同源的 `/api/*`，由 **Netlify Function** 校验凭据、维护 HttpOnly Cookie 会话，并通过服务端密钥访问 Supabase。浏览器端不再保存 Supabase 地址、API key 或登录状态。

> [!WARNING]
> **按你的要求，数据库里仍然明文保存账号和密码**（`public.accounts.password`），没有做哈希，也没有自动加密。加密由你自行处理；只要能访问数据库、数据库备份或 `service_role` key，就能看到密码。`service_role` key 只允许放在 Netlify 环境变量，绝不能进入任何前端文件。

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `index.html` | 官网首页：关于 / 行动 / 准则板块、成员登录与举报入口，不再内嵌登录表单 |
| `login.html` | 独立的登录 / 注册页：只聚焦账号表单；左下角带“本网站测试中，部分美化由AI完成”提示 |
| `app.html` | 登录后的功能型主界面：身份、账号信息、快捷入口、复制成员编号和退出登录，没有官网介绍长文 |
| `report.html` | 同风格的“成员作风举报”独立页面；未登录时显示登录提示，登录后显示举报表单 |
| `styles.css` | 全部视觉与响应式布局 |
| `api.js` | 浏览器端 API 客户端（`AuthAPI`），只调用 `/api/*`，含昵称保存与头像上传，不含任何数据库配置 |
| `site.js` | 官网首页顶栏的登录态显示与退出按钮 |
| `login.js` | 登录 / 注册表单逻辑；成功后跳转主界面或 `next` 指定页面 |
| `console.js` | 成员主界面的登录检查、身份显示、复制编号与退出逻辑 |
| `profile.js` | 共用的“修改昵称和头像”弹窗：首页顶栏头像和主界面头像按钮都会打开它 |
| `report.js` | 举报页的登录检查、表单校验、举报提交与退出逻辑 |
| `supabase-setup.sql` | 在 Supabase SQL Editor 执行的建表 / 升级脚本 |
| `netlify/functions/api.mjs` | 共享的 Node API 处理逻辑：注册、登录、退出、当前用户、举报、昵称、头像上传 |
| `netlify.toml` | Netlify 发布目录与函数目录配置 |
| `worker.js` | Cloudflare Worker 入口：`/api/*` 交给共享处理器，其余请求走静态资源 |
| `functions/api/[[route]].js` | 兼容 Cloudflare Pages Functions 的入口（可选） |
| `wrangler.toml` | Cloudflare Worker 静态资源与 `nodejs_compat` 配置 |
| `.assetsignore` | 防止 `worker.js`、配置、SQL、README、预览图等被当作公开静态文件上传 |
| `.env.example` | 本地 `netlify dev` 使用的环境变量示例 |
| `preview.png` | 官网首页预览 |
| `preview-login.png` | 登录 / 注册页预览 |
| `preview-member.png` | 登录后的功能型主界面预览 |
| `preview-profile.png` | 修改昵称和头像弹窗预览 |
| `preview-report.png` | 成员作风举报页预览 |

> 之前的 `do.js` 已删除。前端不再保存任何 Supabase 或 APIKEY 配置，旧的 `milk-id-auth.zip` 也不要再部署。

## 认证流程

1. 浏览器提交表单到同源接口，例如 `POST /api/login`。
2. Netlify Function 校验输入与请求来源，再使用环境变量里的 `service_role` key 调用 Supabase 的**仅服务端可调用** RPC。
3. 注册时 `create_member_account` 明文写入 `public.accounts`（`display_name` 昵称默认等于用户名），并在 `public.user_roles` 里写入默认身份 **游客**；登录时 `authenticate_member` 按明文密码核对账号。
4. 登录 / 注册成功后，Function 生成 32 字节随机令牌：
   - 浏览器只拿到 HttpOnly、SameSite=Lax、12 小时有效的 Cookie `milksec_session`（HTTPS 下自动加 `Secure`）；
   - 数据库 `public.sessions` 只保存令牌的 SHA-256，不保存原始令牌。
5. 刷新页面时，`GET /api/me` 通过 Cookie → 会话 → 账号 → `user_roles` 读取当前成员、昵称、头像和身份。昵称为空（NULL 或纯空白）时回退为用户名；头像为空时回退显示昵称首字；没有身份记录时回退为 **游客**。
6. 顶部导航常驻“成员作风举报”按钮，点击进入 `report.html`。未登录打开举报页时只会看到登录提示；登录后提交举报时，Function 从服务端会话确定举报人，浏览器不能伪造 `reporter_id`。
7. 退出登录会删除服务端会话行并清空 Cookie。

前端不把登录状态写进 `localStorage` 或 `sessionStorage`，`document.cookie` 也读不到会话 Cookie。

### 页面流转

- `index.html`：官网首页，只负责展示与引导；「成员登录」进入 `login.html`，「加入我们」进入 `login.html?mode=register`。
- `login.html`：登录 / 注册页；已登录用户会直接跳转主界面。成功后默认进入 `app.html`；从举报页过来时带 `next=report.html`，登录后会回到举报页。
- `app.html`：登录后的主界面；未登录访问会被重定向到 `login.html?next=app.html`。展示身份与账号信息，提供举报、官网、复制成员编号、退出登录等入口，没有官网介绍区块。
- `report.html`：未登录时只显示登录提示，登录后显示举报表单；顶栏和主界面都可以进入。

## 部署步骤

### Cloudflare Workers + 静态资源（推荐）

这个站点现在按 Cloudflare 新的“Worker + Static Assets”方式部署：静态页面由 Cloudflare 节点直接分发，只有 `/api/*` 会执行 Worker 脚本。`worker.js` 是真正的运行时入口，`wrangler.toml` 通过 `main` 和 `[assets]` 同时声明脚本与静态资源。

> 如果 Cloudflare 提示“不能将变量添加到只有静态资产的 Worker”，说明当前项目还没有 Worker 脚本。更新仓库并重新部署后，`worker.js` 和 `wrangler.toml` 会让它成为带脚本的 Worker，之后就能添加变量。

本地部署步骤：

1. 登录 Cloudflare：

   ```powershell
   wrangler login
   ```

2. 设置两个服务端变量（变量名和 Netlify 一样）：

   ```powershell
   wrangler secret put SUPABASE_URL
   wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   ```

3. 部署：

   ```powershell
   wrangler deploy
   ```

也可以继续在 Cloudflare 控制台连接 GitHub：项目根目录填 `milk-id-auth`，构建命令留空，部署命令使用 `npx wrangler deploy`。部署前请确认 GitHub 上有最新的 `worker.js`、`wrangler.toml` 和 `.assetsignore`。

部署后默认地址是 `https://milksec.<你的 workers 子域>.workers.dev`。未登录访问 `/api/me` 应返回 401 JSON；如果返回 HTML 404，说明 Worker 仍未包含 `worker.js` 或部署目录不对。不要把 `.dev.vars`、`.env` 或任何服务端密钥文件提交到 Git。

Workers 免费计划每天有 100,000 次请求、每次 10ms CPU 时间；静态资源请求不计入 Worker 调用。超出后可以选择 Workers Paid（按账号 $5/月起，包含每月 1,000 万次请求和 3,000 万 CPU 毫秒）。具体以 Cloudflare 当前定价页为准。

### 1. 初始化 / 升级数据库

打开 Supabase 控制台 → **SQL Editor**，把最新版 [`supabase-setup.sql`](./supabase-setup.sql) 全部粘贴后执行一次。脚本可重复执行，不会清空已有账号、举报和身份数据。

它会：

- 保留 `public.accounts`，**继续以明文保存 `password`**；已有账号密码无需重置；
- 为 `public.accounts` 新增 `display_name`（昵称）列，并把老账号的空昵称补成用户名；
- 为 `public.accounts` 新增 `avatar_url`（头像公开地址）列；
- 删除旧版浏览器可直接调用的 `register_account` / `login_account` / `submit_report`；
- 新增 `public.user_roles`（默认 `游客`）并为已有账号补齐默认身份；
- 新增 `public.sessions`（只存会话令牌 SHA-256）；
- 新增仅 `service_role` 可调用的 `create_member_account` 和 `authenticate_member`；
- 开启 RLS 并收回 `anon` / `authenticated` 对表的直接权限。

旧版登录态使用浏览器本地数据，已经失效；升级后成员需要重新登录一次。

### 2. 在 Netlify 配置环境变量

进入 Netlify 站点 → **Site configuration → Environment variables**，添加：

| 变量名 | 值 |
| --- | --- |
| `SUPABASE_URL` | `https://你的项目.supabase.co`（不要带 `/rest/v1`） |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase 的 `service_role` key（或新版 Secret key） |

这两个变量只能在 Netlify 服务端使用。不要写进 `api.js`、`site.js`、`login.js`、`console.js`、`report.js` 或任何 HTML 文件，也不要加 `VITE_` / `NEXT_PUBLIC_` 之类的前缀。

`SUPABASE_SERVICE_ROLE_KEY` 支持两种形式：旧版 `service_role` JWT（`eyJ...`）或新版 Secret key（`sb_secret_...`）。新版 `sb_secret_...` 不是 JWT，函数只会把它放在 `apikey` 请求头里；旧版 JWT 才会额外使用 `Authorization: Bearer`。不要把 anon / publishable key（`sb_publishable_...`）填到这里。

### 3. 部署到 Netlify

项目没有构建命令、没有 npm 依赖，`netlify.toml` 已配置好发布目录和函数目录。二选一：

**方式 A：Git 部署**

1. 把整个 `milk-id-auth` 文件夹推到仓库；
2. Netlify → Add new site → Import an existing project；
3. **Base directory** 填 `milk-id-auth`，Build command 留空；
4. 配好上面的环境变量后部署。

**方式 B：Netlify CLI**

```bash
cd milk-id-auth
npm install -g netlify-cli
netlify login
netlify link
netlify env:set SUPABASE_URL "https://你的项目.supabase.co"
netlify env:set SUPABASE_SERVICE_ROLE_KEY "你的 service_role key"
netlify deploy --prod
```

> Netlify 的纯静态拖拽上传不会部署 Functions。要使用登录、注册、身份和举报接口，必须用 Git 或 CLI 部署。
>
> 本地开发同理：复制 `.env.example` 为 `.env` 并填好，然后在该目录运行 `netlify dev`。直接双击 `index.html` 或普通静态服务器没有 `/api/*`，登录相关功能不可用。

### 4. 管理成员身份

默认所有成员都是 **游客**。登录后的身份框显示的就是 `public.user_roles.role`。要修改某个成员的身份，在 SQL Editor 中执行（把 UUID 换成界面“成员编号”里的完整值）：

```sql
insert into public.user_roles (user_id, role)
values ('<成员UUID>', '管理员')
on conflict (user_id) do update
  set role = excluded.role, updated_at = now();
```

成员重新登录或刷新页面（`/api/me`）后看到新身份。新注册账号由 `create_member_account` 自动写入 `游客`，没有身份记录的老账号会回退显示 `游客`。

### 5. 管理成员昵称与头像

成员登录后，点击主界面身份卡的头像框，或点击官网首页、主界面顶栏的头像，都可以打开“修改昵称和头像”弹窗：昵称留空保存会回退为用户名；选择图片会先校验格式与大小（JPG / PNG / WebP / GIF / AVIF，最大 4MB），再由 Netlify Function 上传到 Supabase Storage 的 **`images`** bucket，并把公开地址写入 `public.accounts.avatar_url`。官网首页登录后另外保留“主界面”文字入口。

`images` bucket 需要按以下方式配置：

- Bucket 名称：`images`
- 公开访问：开启（Public）；前端用 `${SUPABASE_URL}/storage/v1/object/public/images/...` 显示头像
- 上传由 Netlify Function 使用服务端密钥完成，浏览器不接触 Supabase 地址和密钥

如果要在 SQL Editor 里直接改某个成员的昵称或头像地址，也可以：

```sql
-- 按账号名修改昵称；改成 NULL、空字符串或纯空格都会回退显示用户名
update public.accounts
   set display_name = '新的昵称'
 where username = '成员账号';

-- 清空昵称，显示名回到用户名
update public.accounts
   set display_name = null
 where username = '成员账号';

-- 清空头像，界面回退显示昵称首字
update public.accounts
   set avatar_url = null
 where username = '成员账号';
```

接口返回的 `user` 里，`displayName` 已经处理好回退：`display_name` 为 NULL 或纯空白时返回 `username`。成员主界面的问候语、身份卡、顶栏、官网与举报页的顶栏使用昵称和头像；主界面的“账号”一栏仍然显示原用户名。修改后主界面立即更新，其他页面刷新或重新进入后同步。

## 接口说明

所有接口同源、返回 JSON、不缓存。

| 方法与路径 | 说明 | 成功响应 |
| --- | --- | --- |
| `POST /api/register` | 注册并登录；body：`{username, password}` | `201 { user }`，设置会话 Cookie |
| `POST /api/login` | 登录；body：`{username, password}` | `200 { user }`，设置会话 Cookie |
| `POST /api/logout` | 删除当前会话并清 Cookie | `200 { ok: true }` |
| `GET /api/me` | 当前成员与身份；未登录返回 401 | `200 { user }` |
| `POST /api/report` | 提交举报；body：`{reportedId, details}`，需要登录 | `201 { report }` |
| `POST /api/profile` | 修改自己的昵称；body：`{displayName}`，空字符串保存为 NULL（回退用户名），最多 24 个字符 | `200 { user }` |
| `POST /api/avatar` | 上传自己的头像；body 为图片二进制，`Content-Type` 为图片类型，最大 4MB | `200 { user }`，`user.avatarUrl` 为公开地址 |

`user` 结构：`{ id, username, displayName, avatarUrl, role, createdAt, lastLoginAt }`；`report` 结构：`{ id, reportedId, details, createdAt }`。

服务端会再次校验账号长度（3–24、无空格）、密码长度（6–64）、昵称长度（最多 24 个字符）、被举报id（1–64、无空格）、举报详情（最多 300 字）、头像类型与文件头（JPG / PNG / WebP / GIF / AVIF，最大 4MB），并检查同源 `Origin`、限制请求体大小。错误提示不会暴露数据库、密钥或部署细节。

## 安全边界与建议

- **数据库密码保持明文**（按要求）：请在你自己那一层做加密和访问控制；任何拥有数据库凭据的人仍可能读取密码。
- 旧的浏览器直连 RPC 已删除，`anon` / `authenticated` 对四张表都没有直接权限；只有 Netlify Function 使用 `service_role` 访问。
- 会话 Cookie 为 `HttpOnly` + `SameSite=Lax`，HTTPS 下带 `Secure`；数据库只存令牌哈希，退出时删除会话。
- 目前**没有**验证码、登录失败限流或两步验证。公开上线建议在 Netlify / Cloudflare 侧给 `/api/login`、`/api/register` 加限流，或后续接入 Turnstile。
- 过期会话不会自动批量清理，可以定期在 SQL Editor 执行：
  ```sql
  delete from public.sessions where expires_at < now();
  ```
- 举报中的“被举报id”是自由文本，不验证对应账号是否存在；`被举报id` 和 `详情` 由管理员在 SQL Editor 或你自己的后台查看。
- 修改 Supabase 或 Netlify 环境变量后需要重新部署使配置生效。

## 自查 SQL

```sql
-- 账号（结果含明文密码，请勿截图或发到公开场合）
select id, username, display_name, password, created_at, last_login_at
from public.accounts order by created_at desc;

-- 成员身份
select a.username, r.role, r.updated_at
from public.accounts a
left join public.user_roles r on r.user_id = a.id
order by a.created_at desc;

-- 最近举报
select id, reporter_id, reporter_username, reported_id, details, created_at
from public.reports order by created_at desc;

-- 活跃会话（只有 token 的 SHA-256）
select user_id, created_at, expires_at
from public.sessions where expires_at > now();
```
