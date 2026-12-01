# HanDeck 指令社区

一个纯静态的指令分享站：没有服务器、没有构建步骤，浏览器直接和 Supabase 说话。
打开 `index.html` 就能用，扔到 GitHub Pages 就是线上站。

## 上线四步

### 1. 建表

Supabase 控制台 → SQL Editor → 新建查询 → 把 `supabase_init.sql` 整段粘进去 → Run。
表、约束、RLS 四条策略、索引一次性建好，重复执行也没事。

### 2. 填三个值

打开 `index.html`，只改顶部这一段：

```js
const CONFIG = {
  SUPABASE_URL: 'https://xxxx.supabase.co',   // Supabase 控制台 → Project Settings → API → Project URL
  SUPABASE_ANON_KEY: 'sb_publishable_...',    // 同一页面的 anon / publishable key
  REPORT_EMAIL: 'you@example.com',            // 举报邮件收到哪个邮箱
};
```

anon key 是公开密钥，写在静态页里是设计如此；真正的权限由 RLS 兜着，未登录读不到 private。

### 3. 开 GitHub 登录

- GitHub → Settings → Developer settings → OAuth Apps → New OAuth App
  - Homepage URL：你的站点地址
  - Authorization callback URL：`https://<你的项目 ref>.supabase.co/auth/v1/callback`
- 拿到 Client ID / Client secret，填进 Supabase 控制台 → Authentication → Providers → GitHub，并启用。
- 顺手在 Authentication → URL Configuration 里把站点地址加进 Redirect URLs。

client secret 只填在 Supabase 后台，不要提交到这个仓库。

### 4. 开 Pages + 定时保活

- Settings → Pages → Source 选 `main` 分支 `/ (root)`。
- Settings → Secrets and variables → Actions 新增两个 secret：
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`

`.github/workflows/keep-alive.yml` 每 3 天匿名读一次 `commands` 表，避免免费版项目 7 天无请求休眠。

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 整个前端：广场、筛选、GitHub 登录、我的投稿、增删改、复制与举报 |
| `supabase_init.sql` | 建表脚本，含 RLS 策略与索引 |
| `.github/workflows/keep-alive.yml` | 定时 ping，防休眠 |

## 数据模型

`public.commands`：`id` / `owner_id` / `author_name` / `title` / `description` / `env` / `os` / `command_json` / `visibility` / `created_at`。

`visibility` 只有 `public` 和 `private` 两个值。谁都能读 `public`；`private` 只有作者本人看得见；写、改、删都要求 `auth.uid() = owner_id`。

## 提醒

站上发布的是命令原文，导入后会在本机真的执行。页面底部那行提示是故意的，别删。
