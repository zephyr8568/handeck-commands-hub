/* 演示用的假后端：只在 index.html?demo=1 时加载，正式站不会走到这里。
   20 条模拟数据，分页 / 筛选 / 搜索 / 排序 / 标签池都在内存里算，行为对齐 Supabase。 */
(function () {
  const DAY = 86400000;
  const base = Date.UTC(2026, 10, 1, 10, 0, 0);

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
    import_count: r[6],
    created_at: new Date(base + i * DAY).toISOString(),
    updated_at: new Date(base + i * DAY).toISOString(),
  }));

  const TABLES = { commands: rows, reports: [], admins: [], bans: [] };

  function makeQuery(table) {
    const st = { filters: [], orders: [], from: 0, size: 20 };
    const api = {
      select: () => api,
      eq: (col, val) => { st.filters.push((r) => r[col] === val); return api; },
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
      then: (res, rej) => {
        const list = (TABLES[table] || []).filter((r) => st.filters.every((f) => f(r)));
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
        const out = { data: list.slice(st.from, st.from + st.size), count: list.length, error: null };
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

  const client = {
    from: (table) => ({ select: () => makeQuery(table) }),
    rpc: (fn, args) => {
      if (fn === 'top_tags') return Promise.resolve({ data: topTags(args && args.p_limit), error: null });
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
