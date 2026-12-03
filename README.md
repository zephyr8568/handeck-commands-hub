# HanDeck 命令社区

一个纯静态的命令分享站：没有服务器、没有构建步骤，浏览器直接和 Supabase 说话。
打开 `index.html` 就能用，扔到 GitHub Pages 就是线上站。

## 功能

**广场（不用登录）**
- 左侧栏筛：系统（Windows / Linux / macOS）、执行环境（cmd / PowerShell）、标签
- 标签用数据库里真实存在的标签（`top_tags` 统计），主栏只放最热的 10 个；再多要点「更多标签」进二级选择框，可搜索、可多选，选中的按「命中任意一个」筛
- 顶部关键词搜索，匹配命令名、介绍、投稿人，和筛选条件叠加生效
- 最新 / 热门 / 最多赞三种排序：最新按发布时间，热门按被「一键导入」的次数，最多赞按点赞数
- 分页取数，每页默认 20 条，可切 30 / 50；筛选、搜索、排序都下推到数据库，一次只读一页
- 卡片一行三个：主图标（作者选过图标和颜色就用作者选的，没选才取第一个标签的图标与配色）、命令名、投稿人、介绍、命令预览、系统与环境、标签、导入次数、评论数、日期
- 卡片右上角一颗爱心：登录后点一下点赞、再点取消，数字当场变；没登录点了会提示去登录
- 点卡片上的「by 投稿人」弹两个选项：只看 TA 的命令（系统 / 环境 / 标签让开，名字填进搜索框，回广场），或者新标签页打开 `github.com/<投稿人>`
- **点卡片任意位置弹详情**：完整介绍 + 完整命令（长命令在框里滚动，不截断）+ 导入次数 + 评论区，底部是这条命令该有的动作（广场：点赞 / 举报 / 一键导入；我的投稿：编辑 / 上架撤下 / 删除）；点卡上的按钮不会误开详情，选中的文字也不会
- 评论：不用登录就能看，登录后才能写（最多 1000 字）；自己的评论能删，管理员能删任何一条
- 一键导入（写进本机 HanDeck，见下）、复制、举报（单选理由 + 备注，进后台队列）

**我的投稿（登录后出现）**
- 只看自己的内容，按「全部 / 已上架 / 私有」筛，同样可以用搜索框找、同样分页
- 新建（默认私有）、编辑、删除，卡片上直接「一键上架 / 撤下」
- 「从剪贴板导入」在新建/编辑弹层的右上角：点一次（或者在「命令」框里直接 Ctrl+V）就把编辑器复制出来的卡片铺满整个表单——命令标题、说明、图标、图标颜色、系统、执行环境、标签、命令、操作类型、宽度、运行方式、终端窗口、安全确认、回执一次填好；剪贴板里不是卡片 JSON 就当命令填进去，系统与执行环境按命令里的关键字猜。「命令」框里放的始终是命令本身，不是那坨 JSON
- 表单顺序：命令标题 → 说明 → 命令（开关卡多一个「关闭时执行」，滑块卡多一组范围参数）→ 手机上的样子（操作类型 / 宽度 / 运行方式 / 终端窗口 / 安全确认 / 显示回执）→ 图标 → 图标颜色 → 系统 / 执行环境 → 标签 → 可见性
- 操作类型决定命令怎么写：按钮一条命令；开关要「打开时」和「关闭时」两条，只写一条也能用；滑块一条带 `{value}` 的命令，再加最小值 / 最大值 / 步长 / 单位 / 初始值
- 手机端只有按钮卡会弹二次确认，所以切到开关 / 滑块时确认选项会收起；图标颜色三类卡都跟着作者选的颜色走
- 图标从 `assets/icons.js` 里点选，带搜索，空着就按第一个标签自动配
- 图标颜色六选一：蓝 / 青 / 紫 / 橙 / 绿 / 玫红；点最后的彩虹色块打开系统调色板，可以挑任意颜色。点「跟随标签」就交回按第一个标签自动配
- 标签最多 6 个，回车或逗号加一个，点胶囊上的叉删掉；输入框下面列出站内已有的标签（`top_tags` 前 50），打字会过滤，点一下就加进去，尽量少自己造重名标签

**管理（只有管理员看得见）**
- 举报队列：谁举报了哪条、理由、备注、命令原文、当前是公开还是已下架，待处理的排在最前
- 每一条可以「下架」（命令转 private 并把举报标记已处理）、「删除命令」、「忽略」、「标记已处理」
- 管理员名单：填 GitHub 用户名就能加人，对得上用户名即生效；自己那一行不可移除
- 黑名单：填用户名拉黑，同时把他已经上架的内容全部转私有，界面会告诉你撤下了几条；被拉黑的人还能登录、还能存私有命令，但上架会被数据库直接拒掉，解除后恢复

**出错时**
- 网络或数据库请求失败一律在顶部给中文提示，列表位留空状态，不白屏
- 底部常驻一行：这里只是别人写的命令文本，导入后会真的在你电脑上执行，看懂了再用

## 上线四步

### 1. 建表

Supabase 控制台 → SQL Editor → 新建查询 → 把 `supabase_init.sql` 整段粘进去 → Run。
表、约束、索引、`updated_at` 触发器、RLS 策略、`is_admin()` 函数一次建好；重复执行不会报错，老库会自动补列。

脚本最后会插一个初始管理员 `lanzeweie`，要换成别人就改第 7 节那一行 `values ('lanzeweie', ...)`。

### 2. 填两个值

打开 `index.html`，只改顶部这一段：

```js
const CONFIG = {
  SUPABASE_URL: 'https://xxxx.supabase.co',   // Project Settings → API → Project URL
  SUPABASE_ANON_KEY: 'sb_publishable_...',    // 同页面的 anon / publishable key
};
```

anon key 是公开密钥，写在静态页里是设计如此；真正的权限由 RLS 兜着，未登录读不到 private，也读不到举报和管理员名单。

### 3. 开 GitHub 登录

- GitHub → Settings → Developer settings → OAuth Apps → New OAuth App
  - Homepage URL：你的站点地址
  - Authorization callback URL：`https://<你的项目 ref>.supabase.co/auth/v1/callback`
- Client ID / Client secret 填进 Supabase 控制台 → Authentication → Providers → GitHub，并启用。

**回调地址两处都要配，缺一处就会跳回 `http://localhost:3000/#access_token=...`（那是 Site URL 的出厂默认值，本机没人监听，于是 ERR_CONNECTION_REFUSED）：**

Supabase 控制台 → Authentication → **URL Configuration**：

- **Site URL** 填线上地址，例如 `https://zephyr8568.github.io/handeck-commands-hub/`
- **Redirect URLs** 把每个会用到的地址都加上（支持 `*` 通配）：
  - `https://zephyr8568.github.io/handeck-commands-hub/**`
  - `http://127.0.0.1:8124/**`（本地起静态服务调试用）
  - `http://localhost:8124/**`

页面用 `location.origin + location.pathname` 作为 `redirect_to`，所以上面两条本地地址要和实际访问的写法一致（`127.0.0.1` 与 `localhost` 算两个来源）。没在白名单里时 Supabase 不报错，直接把你甩回 Site URL，看起来就像「登录后就没了」。

client secret 只填在 Supabase 后台，不要提交到仓库。

### 4. 开 Pages + 定时保活

- Settings → Pages → Source 选 `main` 分支 `/ (root)`。这一步要仓库管理员，协作者改不了。
- Settings → Secrets and variables → Actions 可以加 `SUPABASE_URL`、`SUPABASE_ANON_KEY` 覆盖保活任务里的默认值（默认值已内置，不加也能跑）。

`.github/workflows/keep-alive.yml` 每 3 天匿名读一次 `commands` 表，避免免费版项目 7 天无请求休眠。

开完 Pages，站点地址是 `https://<用户名>.github.io/<仓库名>/`，手机流量也能直接打开——数据与登录都走公网 Supabase，不依赖本机网络。唯一要本机配合的是卡片上的「一键导入」：它 POST 到 `http://127.0.0.1:5202`，指向的是**打开网页那台设备**，所以外网（或手机）点导入必然连不上，只有电脑上打开浏览器时才有效。

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 整个前端：广场、左侧栏筛选（系统 / 环境 / 标签）、标签二级选择框、搜索、登录、我的投稿、举报弹层、管理页 |
| `assets/icons.js` | 图标库，从 HanDesk 编辑器 `server/editor/static/icons.js` 原样同步，改图标回源文件重拷一遍，别在这里单独改 |
| `assets/handeck-icon-*.png`、`favicon.ico` 等 | 站点图标，由主仓库 `tools/make_icons.py community` 从 `打包资源/HanDesk-community/2k.png` 生成（32/48/64 给标签与快捷方式，128 备用，256 给分享预览，512 给 PWA，另有 `favicon.ico`、`apple-touch-icon.png`、顶栏用的 `brand-mark.png`）。换原图就重跑脚本，别手改 |
| `supabase_init.sql` | 建表 / 升级脚本，含约束、索引、触发器、RLS、管理员函数；末尾附常用维护语句 |
| `dev/mock-supabase.js` | 演示后端，只在 `index.html?demo=1` 时加载，数据全在内存里 |
| `.github/workflows/keep-alive.yml` | 定时 ping，防休眠 |

## 界面

版式是左侧 246px 筛选栏 + 右侧内容栏，内容区命令卡一行三个（≤1180px 两列，≤780px 一列）。
配色沿用 HanDeck 那一套：底色 `#F5F6F8`、卡片纯白、描边 `#EAECEF`、主色 `#0D84FF`，橙 `#FF6900`、绿 `#00B578`、红 `#E5484D`。

- 卡片主图标优先用作者在弹层里选定并存在 `commands.icon` 的那一个；没选就取「第一个标签」的图标与配色，同一个标签在哪张卡上都是同一个图标，没有标签才退回执行环境的图标。
- 图标颜色同理：作者在 `commands.tone` 里选过就用作者选的，没选才按第一个标签的配色。`tone` 既可以是六个预设色名，也可以是 `#rrggbb` 自定义色值。
- 图标全部来自 `assets/icons.js`（HanDeck 编辑器的图标库），不在页面里另画 SVG。
- 标签池是运行时从数据库读的（`top_tags(p_limit)`），不写死在页面里。

## 数据模型

**`public.commands`**

| 列 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid | 主键，`gen_random_uuid()` |
| `owner_id` | uuid | 默认 `auth.uid()`，关联 `auth.users`，删号时级联删 |
| `author_name` | text | 投稿人的 GitHub 用户名 |
| `title` | text | 命令名，1~80 字 |
| `description` | text | 功能介绍，1~600 字 |
| `env` | text | `cmd` / `powershell` |
| `os` | text | `windows` / `linux` / `mac` |
| `command_json` | text | 导入命令 / JSON 文本，最长 20000；开关卡这里是「打开时执行」 |
| `card` | jsonb | 卡片形态：`type` / `span` / `_wait` / `_hidden` / `_receipt` / `require_confirm` / `confirm_msg` / `_exec_on` / `_exec_off` / `min` / `max` / `step` / `unit` / `value`，字段名与 HanDeck 编辑器写进 `orderlist.json` 的一致；为空时按普通按钮卡导入 |
| `tags` | text[] | 自定义标签，最多 6 个，GIN 索引 |
| `icon` | text | 卡片图标，`assets/icons.js` 里的图标名，空着按第一个标签自动配 |
| `tone` | text | 图标颜色：预设色名 `blue` / `teal` / `violet` / `orange` / `green` / `rose`，或自定义 `#rrggbb`；空着按第一个标签自动配。导入到手机后按钮 / 开关 / 滑块三类卡都用它 |
| `visibility` | text | `public` / `private`，默认 private |
| `import_count` | integer | 被「一键导入」成功的次数，热门排序按它排 |
| `like_count` | integer | 被点赞的次数，`likes` 表的触发器维护 |
| `comment_count` | integer | 评论条数，`comments` 表的触发器维护 |
| `created_at` | timestamptz | 创建时间 |
| `updated_at` | timestamptz | 修改时间，触发器维护 |

**`public.likes`**：`command_id`、`user_id`（默认 `auth.uid()`）、`created_at`，`unique(command_id, user_id)` 一人一条。
点/取消一律调 `toggle_like(command_id)`，没有给客户端直接的 insert/delete 权限——避免并发下点出两条、也避免把别人的点赞删掉。

**`public.comments`**：`command_id`、`author_id`、`author_name`、`content`（1~1000 字）、`created_at`。

**`public.admins`**：`github_name` 唯一（忽略大小写），`user_id` 可空；`is_admin()` 先认 `user_id`，再认 GitHub 用户名。

**`public.reports`**：`command_id`、`reason`（`harm` / `useless`）、`note`、`reporter_name`、`status`（`open` / `done` / `dismissed`）、`handled_at`。

**`public.bans`**：`github_name` 唯一（忽略大小写）、`reason`、`banned_by`。判断靠 `is_banned()`，管理员永远不算被封。

权限口径：

- 任何人不登录也能读 `public` 命令、能看公开命令的评论、能提交举报
- `private` 只有作者看得见，写改删都要求 `auth.uid() = owner_id`
- 被拉黑的人写 `visibility = 'public'` 会被 `with check` 拒掉，只能存私有
- 举报、管理员名单、黑名单只有管理员能读；管理员另外拿到全部命令的读、改、删权限
- 点赞要求登录，只能看到自己点过什么（`likes` 只给 `user_id = auth.uid()` 的读权限）
- 评论要求登录才能写，作者本人或管理员能删；私有命令的评论只有作者自己看得见

## 一键导入：服务端要配合

网页是静态的，点「一键导入」时前端直接 POST 到本机 HanDeck 服务：

```
POST http://127.0.0.1:5202/api/community/import
Content-Type: application/json
```

请求体：

```json
{
  "source": "handeck-commands-hub",
  "id": "命令 uuid",
  "title": "一键清空回收站",
  "description": "清空当前用户回收站，不再弹确认框。",
  "os": "windows",
  "env": "powershell",
  "command": "Clear-RecycleBin -Force -ErrorAction SilentlyContinue",
  "icon": "trash-2",
  "tone": "#ff2d55",
  "card": {
    "type": "button",
    "span": 2,
    "require_confirm": true,
    "confirm_msg": "清空回收站后无法恢复，要继续吗？",
    "_wait": true,
    "_hidden": true,
    "_receipt": true
  },
  "tags": ["清理", "磁盘"],
  "author_name": "zephyr8568"
}
```

`card` 省略或为 `null` 时按普通按钮卡导入。字段取值：

| 字段 | 取值 | 默认 |
| --- | --- | --- |
| `type` | `button` / `toggle` / `slider` | `button` |
| `span` | `1` 半宽 / `2` 整行（必须是数字） | `1` |
| `_wait` | `true` 等待完成 / `false` 启动即走 | `false` |
| `_hidden` | `true` 隐藏终端窗口 / `false` 显示 | `true` |
| `_receipt` | `true` 手机上看执行输出 | `false` |
| `require_confirm` | 仅 `button`：执行前弹确认 | `false` |
| `confirm_msg` | 确认文案，最长 40 | 空 |
| `_exec_on` / `_exec_off` | 仅 `toggle`：打开 / 关闭时执行（至少一条） | 空 |
| `min` / `max` / `step` / `unit` / `value` | 仅 `slider`：范围与初始值 | `0` / `100` / `1` / 空 / `min` |

开关和滑块在手机端不会弹二次确认，`require_confirm` 只对 `button` 生效；服务端也不会给这两类落这个标记。

响应，能解析 `ok` 就行：

- 成功：`{"ok": true, "action_id": "act_xxx"}`
- 失败：`{"ok": false, "error": "写不进 orderlist.json"}`，`error` 会原样弹给用户

服务端要做四件事：

1. **CORS**：回 `Access-Control-Allow-Origin` 给站点域名（`file://` 打开时是 `null`），放行 `POST` 和 `Content-Type`
2. **预检**：处理 `OPTIONS`，并带上 `Access-Control-Allow-Private-Network: true`。Chrome 的私网访问校验会先发这个预检，不回就被拦
3. **落盘**：校验 `env` / `os` / `command` 非空，写一张卡片进 `orderlist.json`，`action_id` 用命令 uuid 或内容 hash 都行；`card` 只认上面那张表里的字段，别的键一律丢掉
4. **只监听 127.0.0.1**：这个口子等于允许网页往你家电脑塞命令，别开到 `0.0.0.0`，也不要跳过 `env` / `os` 校验

开关卡的 `command` 是「打开时执行」，`card._exec_off` 是「关闭时执行」；滑块卡的 `command` 里用 `{value}` 占位。危险命令（关机、格式化这类）即使网页没勾确认，服务端也该补一次确认——网页说了不算。

FastAPI 参考（塞进现有 `server/main.py` 的 CORS 里一起管）：

```python
from fastapi import FastAPI
from fastapi.responses import JSONResponse

@app.options("/api/community/import")
def import_preflight():
    return JSONResponse({}, headers={
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Private-Network": "true",
    })

@app.post("/api/community/import")
def import_command(payload: dict):
    if payload.get("os") not in ("windows", "linux", "mac"):
        return JSONResponse({"ok": False, "error": "系统分类不对"})
    if payload.get("env") not in ("cmd", "powershell"):
        return JSONResponse({"ok": False, "error": "执行环境不对"})
    if not (payload.get("command") or "").strip():
        return JSONResponse({"ok": False, "error": "命令是空的"})
    action_id = save_to_orderlist(payload)   # 你自己的落盘逻辑
    return {"ok": True, "action_id": action_id}
```

前端拿到 200 之后会调一次 `increment_import`，把这条命令的 `import_count` +1；导入失败或者浏览器拦了跨域，计数不会动，所以「热门」等于真实导入量。

连不上本机（没开 HanDeck、端口不对、浏览器拦截）时，按钮会提示「没连上本机 HanDeck」，用户可以点「复制」手动加，不影响浏览。

## 数据库维护

`supabase_init.sql` 末尾第 9 节备了几条现成 SQL，需要时单独选中执行：

- 谁投得多（按作者统计公开 / 总数）
- 最近 7 天每日新增
- 标签使用排行
- 导入榜（热门排序看的就是 `import_count`）、把被刷的计数清零
- 清空标签兜底
- 下架某个用户的全部内容
- 待处理举报列表
- 黑名单列表、手动拉黑 / 解除（`ban_user` 会顺手把已上架内容转私有）
- 手动加管理员 / 把管理员的 `user_id` 对齐真实账号
- 重建索引

## 提醒

站上发布的是命令原文，导入后会在本机真的执行。页面底部那行提示是故意的，别删。
