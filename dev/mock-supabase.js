/* 演示用的假后端：只在 index.html?demo=1 时加载，正式站不会走到这里。
   20 条模拟命令 + likes / comments 两张内存表，分页 / 筛选 / 搜索 / 排序 / 标签池 / 点赞 / 评论全在内存里算，
   行为对齐 Supabase + PostgREST（前端从 demo 换回真后端不用改代码）。 */
(function () {
  const DAY = 86400000;
  const HOUR = 3600000;
  const base = Date.UTC(2026, 10, 1, 10, 0, 0);
  // 演示模式没有登录态，这个固定 uid 就是 auth.uid() 的替身
  const DEMO_UID = 'demo-owner';

  const rows = [
    ['一键清空回收站', 'powershell', 'windows', '清空当前用户回收站，不再弹确认框。删掉的东西找不回来，用之前想清楚。', 'Clear-RecycleBin -Force -ErrorAction SilentlyContinue', ['清理', '磁盘'], 37, 'zephyr8568'],
    ['重启资源管理器', 'cmd', 'windows', '桌面卡住、任务栏点不动的时候用，先杀掉 explorer 再拉起来。', 'taskkill /f /im explorer.exe\nstart explorer.exe', ['桌面', '救急'], 24, 'zephyr8568'],
    ['查看端口占用', 'cmd', 'windows', '列出正在监听的端口和对应进程号。', 'netstat -ano | findstr LISTENING', ['网络', '排障', '端口'], 18, 'lazycat'],
    ['清空 DNS 缓存', 'powershell', 'mac', '改了 hosts 或换过 DNS 后不生效，跑一次马上生效。', 'sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder', ['网络'], 12, 'lazycat'],
    ['刷新 DNS（Windows）', 'cmd', 'windows', 'Windows 上的等价操作，需要管理员权限。', 'ipconfig /flushdns', ['网络'], 31, 'zephyr8568'],
    ['列出大文件', 'cmd', 'linux', '在当前目录找大于 100MB 的文件，清理前先看清楚。', "find . -type f -size +100M -exec ls -lh {} \\;", ['磁盘', '清理'], 9, 'lazycat'],
    ['磁盘占用排行', 'cmd', 'linux', '当前目录下每个文件夹占多大，从大到小。', 'du -sh */ | sort -rh | head -20', ['磁盘'], 15, 'lanzeweie'],
    ['查看系统信息', 'powershell', 'windows', '一条命令看完整机器信息，比点设置快。', 'Get-ComputerInfo | Select-Object WindowsProductName, OsHardwareAbstractionLayer, CsTotalPhysicalMemory', ['系统', '硬件'], 22, 'lanzeweie'],
    ['杀掉占端口的进程', 'cmd', 'windows', '先查 PID 再结束，端口被占用时用。', 'netstat -ano | findstr :8080\nrem 记下最后一列的 PID，然后\ntaskkill /f /pid 1234', ['网络', '排障', '端口'], 27, 'zephyr8568'],
    ['查看已连过的 WiFi 密码', 'cmd', 'windows', '列出本机保存过的无线网络和明文密码。', 'netsh wlan show profiles\nnetsh wlan show profile name="WiFi名" key=clear', ['网络', '无线'], 41, 'lazycat'],
    ['定时关机', 'cmd', 'windows', '3600 秒后关机，可以先去睡觉。', 'shutdown /s /t 3600', ['系统', '定时'], 6, 'zephyr8568'],
    ['取消关机', 'cmd', 'windows', '关机倒计时后悔了就用这个。', 'shutdown /a', ['系统', '定时'], 5, 'zephyr8568'],
    ['打开任务管理器', 'cmd', 'windows', '不用记快捷键，一条命令打开。', 'taskmgr', ['快捷', '进程'], 13, 'lazycat'],
    ['查看电池健康', 'powershell', 'windows', '笔记本看电池损耗，换不换电池心里有数。', 'Get-CimInstance -ClassName Win32_Battery | Select-Object EstimatedChargeRemaining, BatteryStatus', ['系统', '硬件'], 3, 'lanzeweie'],
    ['清理 Windows 临时文件', 'powershell', 'windows', '删掉 %TEMP% 下的东西，正在被占用的会自动跳过。', 'Remove-Item -Path $env:TEMP\\* -Recurse -Force -ErrorAction SilentlyContinue', ['清理', '磁盘', '缓存'], 33, 'zephyr8568'],
    ['批量重命名', 'cmd', 'linux', '把当前目录的 .jpeg 全改成 .jpg。', 'for f in *.jpeg; do mv "$f" "${f%.jpeg}.jpg"; done', ['文件'], 7, 'lazycat'],
    ['查找重复文件', 'cmd', 'linux', '按内容找重复，删之前自己确认。', 'fdupes -r .', ['文件', '磁盘'], 4, 'lanzeweie'],
    ['显示隐藏文件（macOS）', 'cmd', 'mac', 'Finder 里显示以点开头的文件，再跑一次关闭。', 'defaults write com.apple.finder AppleShowAllFiles -bool true && killall Finder', ['文件'], 8, 'lazycat'],
    ['CPU 占用前十', 'cmd', 'linux', '看看是哪个进程在偷偷吃 CPU。', 'ps aux --sort=-%cpu | head -11', ['系统', '排障', '监控'], 19, 'zephyr8568'],
    ['临时设代理', 'cmd', 'linux', '只在当前终端生效，关了窗口就没了。', 'export http_proxy=http://127.0.0.1:7890\nexport https_proxy=http://127.0.0.1:7890', ['网络', '代理'], 2, 'lanzeweie'],
  ].map((r, i) => ({
    id: 'demo-' + (i + 1),
    owner_id: 'demo-owner',
    author_name: r[7],
    title: r[0],
    description: r[3],
    env: r[1],
    os: r[2],
    command_json: r[4],
    tags: r[5],
    visibility: 'public',
    // 前几条模拟作者选过图标颜色（含自定义色值），其余留空走按标签自动配
    tone: ['rose', '#ff2d55', '', '#7c5cff', 'teal', '#00b8d9'][i] || null,
    // 演示卡片形态：一条带确认的按钮卡 + 一条开关卡，其余按普通按钮卡
    card: i === 0
      ? { type: 'button', span: 2, require_confirm: true, confirm_msg: '清空回收站后无法恢复，要继续吗？', _wait: true, _hidden: true, _receipt: true }
      : (i === 1
        ? { type: 'toggle', span: 1, _exec_on: 'taskkill /f /im explorer.exe', _exec_off: 'start explorer.exe', _wait: false, _hidden: true, _receipt: false, value: false }
        : null),
    import_count: r[6],
    like_count: 0,
    comment_count: 0,
    created_at: new Date(base + i * DAY).toISOString(),
    updated_at: new Date(base + i * DAY).toISOString(),
  }));

  let idSeq = 0;
  function nextId(kind) {
    idSeq += 1;
    return 'demo-' + kind + '-' + idSeq;
  }

  // 每条命令目标点赞数（3~48，越热门越高）。线上 like_count 就是 count(* from likes)，
  // demo 里只落几条看得见的 likes 行，剩下的差值记在 likeBase 里，增删后用「基数 + 实际行数」重算，
  // 这样数字像真的，toggle_like / insert / delete 的增减依旧精确。
  const LIKE_TARGET = [46, 31, 24, 18, 39, 12, 21, 28, 35, 48, 9, 7, 16, 4, 42, 11, 5, 13, 26, 3];

  // command_id -> 点过赞的假用户；同一条命令内 uid 不重复（对齐线上 unique(command_id,user_id)）
  const SEED_LIKES = {
    'demo-1': ['demo-user-a', 'demo-user-b', 'demo-user-c', 'demo-user-d'],
    'demo-2': ['demo-user-a', 'demo-user-c'],
    'demo-3': ['demo-user-b', 'demo-user-e'],
    'demo-4': ['demo-user-a'],
    'demo-5': ['demo-user-a', 'demo-user-b', 'demo-user-d'],
    'demo-6': ['demo-user-c'],
    'demo-7': ['demo-user-a', 'demo-user-e'],
    'demo-8': ['demo-user-b', 'demo-user-c', 'demo-user-d'],
    'demo-9': ['demo-user-a', 'demo-user-b'],
    'demo-10': ['demo-user-a', 'demo-user-b', 'demo-user-c', 'demo-user-d', 'demo-user-e'],
    'demo-12': ['demo-user-b'],
    'demo-13': ['demo-user-a', 'demo-user-d'],
    'demo-15': ['demo-user-a', 'demo-user-b', 'demo-user-c'],
    'demo-16': ['demo-user-e'],
    'demo-18': ['demo-user-a'],
    'demo-19': ['demo-user-b', 'demo-user-c'],
  };

  // [command_id, author_id, author_name, content, created_at]；2026-11-20 往前排
  const SEED_COMMENTS = [
    ['demo-1', 'demo-user-b', 'lazycat', '清空前先翻一眼回收站，我上次手滑丢了一晚上的东西', '2026-11-20T21:40:00.000Z'],
    ['demo-1', 'demo-user-a', 'zephyr8568', 'Win11 24H2 直接能跑，连管理员权限都不用', '2026-11-19T10:05:00.000Z'],
    ['demo-1', 'demo-user-d', 'lanzeweie', '挂到每周的计划任务里，磁盘再没满过', '2026-11-17T22:31:00.000Z'],
    ['demo-1', 'demo-user-a', 'zephyr8568', '别放进开机脚本，删掉的文件真找不回来', '2026-11-15T08:47:00.000Z'],

    ['demo-2', 'demo-user-a', 'zephyr8568', '任务栏白了就靠它，桌面救急第一招', '2026-11-20T13:20:00.000Z'],
    ['demo-2', 'demo-user-d', 'lanzeweie', 'WiFi 图标偶尔不回来，再跑一次就好', '2026-11-18T19:02:00.000Z'],
    ['demo-2', 'demo-user-b', 'lazycat', '前面加个 sleep 2 更稳，不然偶尔起不来', '2026-11-14T11:36:00.000Z'],

    ['demo-5', 'demo-user-b', 'lazycat', '改完 hosts 记得先备份 hosts，再跑这个', '2026-11-19T16:44:00.000Z'],
    ['demo-5', 'demo-user-a', 'zephyr8568', '刷完浏览器那边还得等一会儿，别急着重启', '2026-11-13T09:18:00.000Z'],

    ['demo-9', 'demo-user-d', 'lanzeweie', '把 8080 换成自己的端口就能用，比在任务管理器里翻强', '2026-11-18T14:27:00.000Z'],
    ['demo-9', 'demo-user-b', 'lazycat', 'PID 是最后一列，别把别的数字当 PID 敲进去', '2026-11-12T20:53:00.000Z'],

    ['demo-10', 'demo-user-a', 'zephyr8568', '换路由器之后回查老密码，真好使', '2026-11-20T08:39:00.000Z'],
    ['demo-10', 'demo-user-b', 'lazycat', '查自己家的没问题，别跑别人电脑上', '2026-11-16T17:11:00.000Z'],
    ['demo-10', 'demo-user-d', 'lanzeweie', 'profile 名带空格的话，引号一定留着', '2026-11-11T22:05:00.000Z'],

    ['demo-15', 'demo-user-b', 'lazycat', '比磁盘清理快多了，IDE 开着时有几个文件删不掉，正常', '2026-11-19T09:58:00.000Z'],
    ['demo-15', 'demo-user-a', 'zephyr8568', '跑完重启一下，有些程序还拿着旧缓存', '2026-11-10T15:24:00.000Z'],
  ];

  const likes = [];
  const likeBase = {};
  rows.forEach((row, i) => {
    const uids = SEED_LIKES[row.id] || [];
    uids.forEach((uid, k) => {
      likes.push({
        id: nextId('like'),
        command_id: row.id,
        user_id: uid,
        created_at: new Date(Date.UTC(2026, 10, 12, 8, 0, 0) + (i * 11 + k * 3) * HOUR).toISOString(),
      });
    });
    likeBase[row.id] = Math.max(LIKE_TARGET[i] - uids.length, 0);
    row.like_count = likeBase[row.id] + uids.length;
  });

  const comments = SEED_COMMENTS.map((c) => ({
    id: nextId('comment'),
    command_id: c[0],
    author_id: c[1],
    author_name: c[2],
    content: c[3],
    created_at: c[4],
  }));

  // 评论数就是评论表里的实际条数（线上 comment_count 同样是触发器重算出来的）
  rows.forEach((row) => {
    row.comment_count = comments.filter((c) => c.command_id === row.id).length;
  });

  const TABLES = { commands: rows, reports: [], admins: [], bans: [], likes: likes, comments: comments };

  function findCommand(id) {
    return rows.find((r) => r.id === id);
  }

  // 点赞数 = 历史基数 + likes 实际行数（线上就是 count(*)）
  function syncLikeCount(commandId) {
    const row = findCommand(commandId);
    if (!row) return null;
    row.like_count = (likeBase[row.id] || 0) + likes.filter((l) => l.command_id === row.id).length;
    return row.like_count;
  }

  function syncCommentCount(commandId) {
    const row = findCommand(commandId);
    if (!row) return null;
    row.comment_count = comments.filter((c) => c.command_id === row.id).length;
    return row.comment_count;
  }

  function makeQuery(table) {
    const st = { filters: [], orders: [], from: 0, size: 20, op: 'select', payload: null, single: false };
    const tableRows = () => (TABLES[table] || (TABLES[table] = []));
    const matched = () => tableRows().filter((r) => st.filters.every((f) => f(r)));

    function finish(list) {
      if (st.single) return list.length ? list[0] : null;
      return list;
    }

    function run() {
      // 读：先筛后排再切片，count 是筛完的总数（对齐 PostgREST 的 count: 'exact'）
      if (st.op === 'select') {
        const list = matched();
        list.sort((a, b) => {
          for (const o of st.orders) {
            const av = a[o.col];
            const bv = b[o.col];
            if (av === bv) continue;
            const d = av > bv ? 1 : -1;
            return o.asc ? d : -d;
          }
          return 0;
        });
        return { data: finish(list.slice(st.from, st.from + st.size)), count: list.length, error: null };
      }

      // 写：insert 返回真正写进去的行（数组），跟 PostgREST 一致
      if (st.op === 'insert') {
        const incoming = Array.isArray(st.payload) ? st.payload : [st.payload];
        const inserted = [];
        const touched = new Set();
        incoming.forEach((item) => {
          if (!item || typeof item !== 'object') return;
          const row = Object.assign({}, item);
          if (table === 'likes') {
            // 对齐 unique(command_id, user_id)：同一条命令同一个用户只留一条
            const dup = likes.some((l) => l.command_id === row.command_id && l.user_id === row.user_id);
            if (dup) return;
            if (!row.id) row.id = nextId('like');
            if (!row.created_at) row.created_at = new Date().toISOString();
            likes.push(row);
            inserted.push(row);
            touched.add(row.command_id);
            return;
          }
          if (table === 'comments') {
            if (!row.id) row.id = nextId('comment');
            if (!row.author_id) row.author_id = DEMO_UID;
            if (!row.created_at) row.created_at = new Date().toISOString();
            comments.push(row);
            inserted.push(row);
            touched.add(row.command_id);
            return;
          }
          if (!row.id) row.id = nextId(table);
          tableRows().push(row);
          inserted.push(row);
        });
        touched.forEach((id) => {
          if (table === 'likes') syncLikeCount(id);
          else syncCommentCount(id);
        });
        return { data: finish(inserted), count: inserted.length, error: null };
      }

      // 写：update 只改命中行
      if (st.op === 'update') {
        const target = matched();
        const touched = new Set();
        target.forEach((row) => {
          Object.assign(row, st.payload || {});
          touched.add(row.command_id);
        });
        touched.forEach((id) => {
          if (table === 'likes') syncLikeCount(id);
          else if (table === 'comments') syncCommentCount(id);
        });
        return { data: finish(target), count: target.length, error: null };
      }

      // 写：delete 从内存表里摘掉命中行，返回被删的行
      const all = tableRows();
      const removed = [];
      for (let i = all.length - 1; i >= 0; i -= 1) {
        if (st.filters.every((f) => f(all[i]))) {
          removed.unshift(all[i]);
          all.splice(i, 1);
        }
      }
      const touched = new Set();
      removed.forEach((row) => touched.add(row.command_id));
      touched.forEach((id) => {
        if (table === 'likes') syncLikeCount(id);
        else if (table === 'comments') syncCommentCount(id);
      });
      return { data: finish(removed), count: removed.length, error: null };
    }

    const api = {
      select: () => api,
      single: () => { st.single = true; return api; },
      maybeSingle: () => { st.single = true; return api; },
      eq: (col, val) => { st.filters.push((r) => r[col] === val); return api; },
      // col 的取值落在 arr 里就命中（对齐 PostgREST 的 in）
      in: (col, arr) => {
        const want = (arr || []).map((v) => String(v));
        st.filters.push((r) => want.indexOf(String(r[col])) >= 0);
        return api;
      },
      contains: (col, arr) => {
        const want = (arr && arr[0]) || '';
        st.filters.push((r) => (r[col] || []).indexOf(want) >= 0);
        return api;
      },
      // 多标签筛选：行上的字符串数组与 arr 有交集即命中（对齐 Supabase 的 overlaps）
      overlaps: (col, arr) => {
        const want = (arr || []).map(String);
        st.filters.push((r) => {
          const have = r[col] || [];
          return want.some((t) => have.indexOf(t) >= 0);
        });
        return api;
      },
      or: (expr) => {
        const preds = String(expr).split(',').map((part) => {
          const m = part.match(/^\s*(\w+)\.ilike\.%(.+)%$/);
          if (!m) return () => false;
          const col = m[1];
          const v = m[2].toLowerCase();
          return (r) => String(r[col] || '').toLowerCase().indexOf(v) >= 0;
        });
        st.filters.push((r) => preds.some((p) => p(r)));
        return api;
      },
      order: (col, opt) => {
        st.orders.push({ col, asc: !(opt && opt.ascending === false) });
        return api;
      },
      range: (a, b) => { st.from = a; st.size = b - a + 1; return api; },
      limit: (n) => { st.from = 0; st.size = n; return api; },
      insert: (payload) => { st.op = 'insert'; st.payload = payload; return api; },
      update: (patch) => { st.op = 'update'; st.payload = patch; return api; },
      delete: () => { st.op = 'delete'; return api; },
      // 这些方法都能直接 await（跟在 insert/update/delete 后面再链 select 也不报错）
      then: (res, rej) => {
        let out;
        try {
          out = run();
        } catch (e) {
          out = { data: null, count: 0, error: e };
        }
        return Promise.resolve(out).then(res, rej);
      },
    };
    return api;
  }

  function topTags(limit) {
    const count = new Map();
    rows.forEach((r) => r.tags.forEach((t) => count.set(t, (count.get(t) || 0) + 1)));
    // p_limit 必须真的生效：默认 12，上限 50，负数/非法值回落到 0
    const n = Math.min(Math.max(Number(limit) || 12, 0), 50);
    return Array.from(count.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
      .slice(0, n)
      .map((e) => ({ tag: e[0], used: e[1] }));
  }

  // 演示模式没有 auth.uid()，当前用户固定是 DEMO_UID
  function toggleLike(commandId) {
    const row = findCommand(commandId);
    if (!row) return Promise.resolve({ data: null, error: new Error('这条命令不在了') });
    if (row.visibility !== 'public') {
      return Promise.resolve({ data: null, error: new Error('私有命令不能点赞') });
    }
    const idx = likes.findIndex((l) => l.command_id === commandId && l.user_id === DEMO_UID);
    let liked;
    if (idx >= 0) {
      likes.splice(idx, 1);
      liked = false;
    } else {
      likes.push({
        id: nextId('like'),
        command_id: commandId,
        user_id: DEMO_UID,
        created_at: new Date().toISOString(),
      });
      liked = true;
    }
    // PostgREST 的 setof 返回：一行也包成数组
    return Promise.resolve({ data: [{ liked: liked, like_count: syncLikeCount(commandId) }], error: null });
  }

  const client = {
    from: (table) => makeQuery(table),
    rpc: (fn, args) => {
      if (fn === 'top_tags') return Promise.resolve({ data: topTags(args && args.p_limit), error: null });
      if (fn === 'toggle_like') return toggleLike(args && args.p_command_id);
      if (fn === 'is_admin') return Promise.resolve({ data: false, error: null });
      if (fn === 'is_banned') return Promise.resolve({ data: false, error: null });
      if (fn === 'increment_import') {
        const row = rows.find((r) => r.id === (args && args.cmd_id));
        if (row) row.import_count += 1;
        return Promise.resolve({ data: row ? row.import_count : null, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    },
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signInWithOAuth: () => Promise.resolve({ error: new Error('演示模式不接登录') }),
      signOut: () => Promise.resolve({ error: null }),
    },
  };

  window.supabase = { createClient: () => client };
  window.__DEMO_ROWS__ = rows;
})();
