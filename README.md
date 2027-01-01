# MilkSec · OS&PL

> 保持好奇 · 合法授权 · 负责任披露

MilkSec 是一个围绕操作系统（OS）与编程语言（PL）的开放技术社区。我们从 Linux、Windows 的系统内部，一路聊到 C++、Python、Java，以及 OS Plus 和设计自己的编程语言；我们也鼓励成员在游戏中互相帮助，保持好奇，也守住边界。

这里正在展示的，是 MilkSec 的官网与成员入口：一个以深色终端为视觉语言的网站，包含官网首页、登录注册、成员主界面和成员作风举报四个独立界面。

**在线访问：** [milksec.top](https://milksec.top) · [www.milksec.top](https://www.milksec.top)

## 网站预览

### 官网首页

首页介绍 MilkSec 的定位、OS&PL 的技术树，以及成员准则，并为成员提供登录、注册与举报入口。

![MilkSec 官网首页](readme/preview.png)

### OS&PL 技术树

首页用两棵树展示技术方向：OS 从 Linux、Windows 出发，继续深入 Debian、Deepin、Ubuntu、Arch Linux、WBM、PE、NT、WMI 等；PL 从 C、C++、Python、Java、Rust、Go 等语言出发，继续深入编译器、解析器、解释器、运行时，最终走向**设计自己的 PL**。示例行可以横向滚动，内容超出时左右两端会渐隐。

![OS 与 PL 技术树](readme/preview-trees.png)

### 登录 / 注册

独立的账号页面，只聚焦登录和注册。输入成员代号与口令后接入成员终端。

![MilkSec 成员登录页](readme/preview-login.png)

### 成员主界面

登录后的功能型主界面：展示成员身份和账号信息，提供复制成员编号、进入举报页、返回官网和退出登录等入口。

![MilkSec 成员主界面](readme/preview-member.png)

### 修改昵称和头像

成员可以点击头像修改昵称、上传头像。昵称留空保存时自动回退为账号名；头像支持 JPG、PNG、WebP、GIF、AVIF 图片。

![修改昵称和头像](readme/preview-profile.png)

### 成员作风举报

未登录时显示登录提示；登录后填写被举报 ID 和情况说明。举报人身份由服务端根据当前会话确定，浏览器不能伪造。

![MilkSec 成员作风举报页](readme/preview-report.png)

## 主要功能

- **成员账号**：注册、登录、退出，账号名不区分大小写；
- **成员主页**：注册时分配递增 UID，访问 `/UID` 可查看公开主页；本人可编辑昵称、头像和个人简介；
- **服务端会话**：登录状态保存在 HttpOnly Cookie 中，12 小时后过期；
- **成员身份**：身份保存在 `user_roles` 中，新成员默认显示“游客”；
- **昵称与头像**：成员可以自行修改，管理员也可以在数据库中调整；
- **技术交流**：围绕 Linux、Windows、系统内部与编程语言展开分享和互助；
- **成员作风举报**：举报记录保存在数据库中；
- **举报进度查询**：提交后显示完整举报编号，可按编号查询被举报人、举报详情和处理状态（未处理 / 处理中 / 处理完毕 / 驳回）；处理中起显示处理人，处理完毕或驳回时显示处理详情；登录后可在“我的举报”查看自己提交的记录；
- **离线状态**：后端不可用时首页切换为红色离线主题，登录页变红并禁用登录/注册操作；
- **响应式设计**：适配桌面、平板和手机屏幕。

## 页面入口

| 页面 | 地址 | 说明 |
| --- | --- | --- |
| 官网首页 | [`index.html`](index.html) | 组织介绍、行动方向、行为准则与成员入口 |
| 登录 / 注册 | [`login.html`](login.html) | 成员登录与注册 |
| 成员主界面 | [`app.html`](app.html) | 登录后的身份、账号信息与快捷入口 |
| 成员作风举报 | [`report.html`](report.html) | 提交成员作风举报 |

## 技术栈

- **前端**：原生 HTML、CSS、JavaScript，无框架、无构建步骤；
- **API**：Netlify Functions，同时兼容 Cloudflare Worker；
- **数据库**：Supabase Postgres；
- **文件存储**：Supabase Storage。

认证和写入操作通过服务端 API 完成，前端不会接触 Supabase 服务端密钥。

## 安全与使用说明

- 本项目主要用于学习与演示，**请勿使用真实常用密码注册**；
- 按项目要求，成员账号密码目前明文保存在数据库中，尚未做哈希或自动加密；
- 服务端密钥只配置在 Netlify / Cloudflare 的环境变量中，不会下发到浏览器；
- 举报功能用于成员作风反馈，不是漏洞提交平台，请勿提交违法或未经授权的内容；
- 网站仍处于测试阶段，部分视觉设计由 AI 辅助完成。

---

© 2027 MilkSec · Built for learning, not for breaking things.
