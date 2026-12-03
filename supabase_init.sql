-- ============================================================
-- HanDeck 命令社区 · Supabase 初始化 / 升级脚本
-- 用法：Supabase 控制台 → SQL Editor → 新建查询 → 整段粘贴 → Run
-- 可重复执行：新库建表，老库自动补列、补约束、补索引
-- ============================================================

-- gen_random_uuid() 在 Supabase 的 PG13+ 里是内置函数，不需要额外装扩展


-- ---------- 1. 表 ----------
create table if not exists public.commands (
  id           uuid        primary key default gen_random_uuid(),
  owner_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  author_name  text,
  title        text        not null,
  description  text        not null,
  env          text        not null,
  os           text        not null,
  command_json text        not null,
  tags         text[]      not null default '{}',
  icon         text,
  tone         text,
  card         jsonb,
  visibility   text        not null default 'private',
  import_count integer     not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 老库升级：补上后来加的列
alter table public.commands add column if not exists tags         text[]      not null default '{}';
alter table public.commands add column if not exists updated_at    timestamptz not null default now();
alter table public.commands add column if not exists import_count  integer     not null default 0;
-- 卡片图标：就是 assets/icons.js 里的图标名，空着就按第一个标签自动配
alter table public.commands add column if not exists icon         text;
-- 图标颜色：blue / teal / violet / orange / green / rose，空着同样按第一个标签自动配
alter table public.commands add column if not exists tone         text;
-- 卡片形态：操作类型、宽度、运行方式、终端窗口、安全确认、回执、开关两条命令、滑块参数。
-- 值和 HanDeck 编辑器写进 orderlist.json 的字段同名，导入时原样落盘。
alter table public.commands add column if not exists card         jsonb;


-- ---------- 2. 约束 ----------
-- 建表时没写 check，统一在这里加，老库新库走同一条路
alter table public.commands drop constraint if exists commands_env_chk;
alter table public.commands add constraint commands_env_chk
  check (env in ('cmd', 'powershell'));

alter table public.commands drop constraint if exists commands_os_chk;
alter table public.commands add constraint commands_os_chk
  check (os in ('windows', 'linux', 'mac'));

alter table public.commands drop constraint if exists commands_visibility_chk;
alter table public.commands add constraint commands_visibility_chk
  check (visibility in ('public', 'private'));

alter table public.commands drop constraint if exists commands_title_chk;
alter table public.commands add constraint commands_title_chk
  check (char_length(title) between 1 and 80);

alter table public.commands drop constraint if exists commands_desc_chk;
alter table public.commands add constraint commands_desc_chk
  check (char_length(description) between 1 and 600);

alter table public.commands drop constraint if exists commands_cmd_chk;
alter table public.commands add constraint commands_cmd_chk
  check (char_length(command_json) between 1 and 20000);

alter table public.commands drop constraint if exists commands_tags_chk;
alter table public.commands add constraint commands_tags_chk
  check (array_length(tags, 1) is null or array_length(tags, 1) <= 6);

alter table public.commands drop constraint if exists commands_import_count_chk;
alter table public.commands add constraint commands_import_count_chk
  check (import_count >= 0);

alter table public.commands drop constraint if exists commands_icon_chk;
alter table public.commands add constraint commands_icon_chk
  check (icon is null or char_length(icon) between 1 and 40);

alter table public.commands drop constraint if exists commands_tone_chk;
alter table public.commands add constraint commands_tone_chk
  check (tone is null
         or tone ~ '^#[0-9a-f]{6}$'
         or tone in ('blue', 'teal', 'violet', 'orange', 'green', 'rose'));

-- card 只收对象，且不能无限大：开关卡要把两条命令一起放进 card，所以上限比
-- command_json 的两倍还宽一点
alter table public.commands drop constraint if exists commands_card_chk;
alter table public.commands add constraint commands_card_chk
  check (
    card is null
    or (jsonb_typeof(card) = 'object' and octet_length(card::text) <= 60000)
  );


-- ---------- 3. 索引 ----------
create index if not exists commands_public_feed_idx
  on public.commands (visibility, created_at desc);

create index if not exists commands_owner_idx
  on public.commands (owner_id, created_at desc);

create index if not exists commands_tags_idx
  on public.commands using gin (tags);

-- 热门排序：公开内容里按导入次数排
create index if not exists commands_popular_idx
  on public.commands (visibility, import_count desc, created_at desc);


-- ---------- 4. updated_at 自动更新 ----------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists commands_touch_updated_at on public.commands;
create trigger commands_touch_updated_at
  before update on public.commands
  for each row execute function public.touch_updated_at();


-- ---------- 5. 权限 ----------
-- 未登录的人只能读（RLS 会把 private 挡掉），登录用户可增删改自己的
grant select on public.commands to anon;
grant select, insert, update, delete on public.commands to authenticated;


-- ---------- 6. 行级安全 ----------
alter table public.commands enable row level security;

drop policy if exists "commands_select_public_or_own" on public.commands;
create policy "commands_select_public_or_own"
  on public.commands
  for select
  to anon, authenticated
  using (visibility = 'public' or auth.uid() = owner_id);

drop policy if exists "commands_insert_own" on public.commands;
drop policy if exists "commands_update_own" on public.commands;
-- insert / update 两条策略要用 is_banned()，挪到第 7 节末尾定义

drop policy if exists "commands_delete_own" on public.commands;
create policy "commands_delete_own"
  on public.commands
  for delete
  to authenticated
  using (auth.uid() = owner_id);


-- ============================================================
-- 7. 管理员与举报
-- ============================================================

create table if not exists public.admins (
  id          uuid        primary key default gen_random_uuid(),
  github_name text        not null,
  user_id     uuid        references auth.users (id) on delete set null,
  note        text,
  added_by    text,
  created_at  timestamptz not null default now()
);

create unique index if not exists admins_github_name_key on public.admins (lower(github_name));

create table if not exists public.reports (
  id            uuid        primary key default gen_random_uuid(),
  command_id    uuid        not null references public.commands (id) on delete cascade,
  reason        text        not null,
  note          text        not null default '',
  reporter_id   uuid        default auth.uid(),
  reporter_name text,
  status        text        not null default 'open',
  created_at    timestamptz not null default now(),
  handled_at    timestamptz
);

alter table public.reports drop constraint if exists reports_reason_chk;
alter table public.reports add constraint reports_reason_chk
  check (reason in ('harm', 'useless'));

alter table public.reports drop constraint if exists reports_status_chk;
alter table public.reports add constraint reports_status_chk
  check (status in ('open', 'done', 'dismissed'));

alter table public.reports drop constraint if exists reports_note_chk;
alter table public.reports add constraint reports_note_chk
  check (char_length(note) <= 500);

create index if not exists reports_command_idx on public.reports (command_id);
create index if not exists reports_status_idx on public.reports (status, created_at desc);


-- 判断当前登录用户是不是管理员：先认 user_id，再退回 GitHub 用户名
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.admins a
     where a.user_id = auth.uid()
        or lower(a.github_name) = lower(coalesce(auth.jwt() -> 'user_metadata' ->> 'user_name', ''))
  );
$$;

grant execute on function public.is_admin() to anon, authenticated;

-- 初始管理员，改成你自己的 GitHub 用户名（可写多个）
insert into public.admins (github_name, note)
values ('lanzeweie', '站点创建者'),
       ('zephyr8568', '站点创建者')
on conflict do nothing;


-- ---------- 黑名单 ----------
-- 被拉黑的人还能登录、还能存私有命令，就是上架不了；管理员不在限制范围内
create table if not exists public.bans (
  id          uuid        primary key default gen_random_uuid(),
  github_name text        not null,
  user_id     uuid        references auth.users (id) on delete set null,
  reason      text,
  banned_by   text,
  created_at  timestamptz not null default now()
);

create unique index if not exists bans_github_name_key on public.bans (lower(github_name));

create or replace function public.is_banned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.bans b
     where (auth.uid() is not null and b.user_id = auth.uid())
        or lower(b.github_name) = lower(coalesce(auth.jwt() -> 'user_metadata' ->> 'user_name', ''))
  )
  and not public.is_admin();
$$;

grant execute on function public.is_banned() to anon, authenticated;

-- 拉黑：顺手把这个人已经上架的内容全部转私有，返回被下架的条数
create or replace function public.ban_user(p_name text, p_reason text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_by    text := coalesce(auth.jwt() -> 'user_metadata' ->> 'user_name', '');
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception '只有管理员能拉黑';
  end if;
  if lower(p_name) = lower(v_by) then
    raise exception '不能拉黑自己';
  end if;

  insert into public.bans (github_name, reason, banned_by)
  values (p_name, p_reason, v_by)
  on conflict (lower(github_name)) do update
    set reason = excluded.reason,
        banned_by = excluded.banned_by;

  update public.commands
     set visibility = 'private'
   where lower(author_name) = lower(p_name)
     and visibility = 'public';
  get diagnostics v_count = row_count;

  return v_count;
end;
$$;

grant execute on function public.ban_user(text, text) to authenticated;

create or replace function public.unban_user(p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception '只有管理员能解除';
  end if;
  delete from public.bans where lower(github_name) = lower(p_name);
end;
$$;

grant execute on function public.unban_user(text) to authenticated;


-- 管理员名单：只有管理员能看、能加、能删
alter table public.admins enable row level security;

drop policy if exists "admins_select" on public.admins;
create policy "admins_select"
  on public.admins for select to authenticated
  using (public.is_admin());

drop policy if exists "admins_insert" on public.admins;
create policy "admins_insert"
  on public.admins for insert to authenticated
  with check (public.is_admin());

drop policy if exists "admins_update" on public.admins;
create policy "admins_update"
  on public.admins for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins_delete" on public.admins;
create policy "admins_delete"
  on public.admins for delete to authenticated
  using (public.is_admin());


-- 举报：谁都能提交（未登录也能），只有管理员能处理
alter table public.reports enable row level security;

drop policy if exists "reports_insert" on public.reports;
create policy "reports_insert"
  on public.reports for insert to anon, authenticated
  with check (reporter_id is null or reporter_id = auth.uid());

drop policy if exists "reports_select_admin" on public.reports;
create policy "reports_select_admin"
  on public.reports for select to authenticated
  using (public.is_admin());

drop policy if exists "reports_update_admin" on public.reports;
create policy "reports_update_admin"
  on public.reports for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "reports_delete_admin" on public.reports;
create policy "reports_delete_admin"
  on public.reports for delete to authenticated
  using (public.is_admin());

grant select, insert on public.reports to anon;
grant select, insert, update, delete on public.reports to authenticated;
grant select on public.admins to authenticated;
grant insert, update, delete on public.admins to authenticated;


-- 管理员对命令的额外权限：能看全部、能下架、能删除
drop policy if exists "commands_admin_select" on public.commands;
create policy "commands_admin_select"
  on public.commands for select to authenticated
  using (public.is_admin());

drop policy if exists "commands_admin_update" on public.commands;
create policy "commands_admin_update"
  on public.commands for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "commands_admin_delete" on public.commands;
create policy "commands_admin_delete"
  on public.commands for delete to authenticated
  using (public.is_admin());


-- 黑名单：只有管理员能看、能加、能删
alter table public.bans enable row level security;

drop policy if exists "bans_admin_select" on public.bans;
create policy "bans_admin_select"
  on public.bans for select to authenticated
  using (public.is_admin());

drop policy if exists "bans_admin_delete" on public.bans;
create policy "bans_admin_delete"
  on public.bans for delete to authenticated
  using (public.is_admin());

grant select, delete on public.bans to authenticated;


-- 建改自己的命令（第 6 节让位到这里，因为要用 is_banned）：
-- 被拉黑的人照样能存私有，但 visibility = 'public' 这一笔会被拒
drop policy if exists "commands_insert_own" on public.commands;
create policy "commands_insert_own"
  on public.commands for insert to authenticated
  with check (auth.uid() = owner_id and (visibility = 'private' or not public.is_banned()));

drop policy if exists "commands_update_own" on public.commands;
create policy "commands_update_own"
  on public.commands for update to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id and (visibility = 'private' or not public.is_banned()));


-- ---------- 8. 导入计数 ----------
-- 前端「一键导入」成功后调一次，只给公开命令 +1；不开 update 权限，走函数
create or replace function public.increment_import(cmd_id uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.commands
     set import_count = import_count + 1
   where id = cmd_id
     and visibility = 'public'
  returning import_count;
$$;

grant execute on function public.increment_import(uuid) to anon, authenticated;


-- 标签池：只统计公开内容的标签，前端用它画那一排筛选胶囊
create or replace function public.top_tags(p_limit integer default 12)
returns table (tag text, used bigint)
language sql
stable
security definer
set search_path = public
as $$
  select t.tag, count(*)::bigint
    from public.commands c
   cross join unnest(c.tags) as t(tag)
   where c.visibility = 'public'
     and t.tag <> ''
   group by t.tag
   order by 2 desc, 1 asc
   limit least(coalesce(p_limit, 12), 50);
$$;

grant execute on function public.top_tags(integer) to anon, authenticated;


-- ============================================================
-- 9. 点赞与评论
-- ============================================================

-- 计数落在 commands 上：列表页要显示数字，不必为了一张卡片再去聚合两张表
alter table public.commands add column if not exists like_count    integer not null default 0;
alter table public.commands add column if not exists comment_count integer not null default 0;

alter table public.commands drop constraint if exists commands_like_count_chk;
alter table public.commands add constraint commands_like_count_chk
  check (like_count >= 0);

alter table public.commands drop constraint if exists commands_comment_count_chk;
alter table public.commands add constraint commands_comment_count_chk
  check (comment_count >= 0);

create index if not exists commands_likes_idx
  on public.commands (visibility, like_count desc, created_at desc);

-- 谁点了哪条，一人一条
create table if not exists public.likes (
  id         uuid        primary key default gen_random_uuid(),
  command_id uuid        not null references public.commands (id) on delete cascade,
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (command_id, user_id)
);

create index if not exists likes_command_idx on public.likes (command_id);
create index if not exists likes_user_idx on public.likes (user_id);

-- 评论
create table if not exists public.comments (
  id          uuid        primary key default gen_random_uuid(),
  command_id  uuid        not null references public.commands (id) on delete cascade,
  author_id   uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  author_name text,
  content     text        not null,
  created_at  timestamptz not null default now()
);

alter table public.comments drop constraint if exists comments_content_chk;
alter table public.comments add constraint comments_content_chk
  check (char_length(content) between 1 and 1000);

create index if not exists comments_command_idx on public.comments (command_id, created_at);
create index if not exists comments_author_idx on public.comments (author_id);


-- 计数同步：点赞/评论增删后把数字重算进 commands
-- 必须 security definer，否则普通用户写不进别人那条 commands（RLS 会挡）
create or replace function public.sync_command_counters()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_id := old.command_id;
  else
    v_id := new.command_id;
  end if;

  if tg_table_name = 'likes' then
    update public.commands
       set like_count = (select count(*) from public.likes where command_id = v_id)
     where id = v_id;
  else
    update public.commands
       set comment_count = (select count(*) from public.comments where command_id = v_id)
     where id = v_id;
  end if;

  return null;
end;
$$;

drop trigger if exists likes_sync_counters on public.likes;
create trigger likes_sync_counters
  after insert or delete on public.likes
  for each row execute function public.sync_command_counters();

drop trigger if exists comments_sync_counters on public.comments;
create trigger comments_sync_counters
  after insert or delete on public.comments
  for each row execute function public.sync_command_counters();


-- ---------- 点赞：只有本人能看自己点过什么，点/取消一律走函数 ----------
alter table public.likes enable row level security;

drop policy if exists "likes_select_own" on public.likes;
create policy "likes_select_own"
  on public.likes for select to authenticated
  using (user_id = auth.uid());

grant select on public.likes to authenticated;

create or replace function public.toggle_like(p_command_id uuid)
returns table (liked boolean, like_count integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_visible boolean;
  v_liked   boolean;
  v_count   integer;
begin
  if v_uid is null then
    raise exception '登录后才能点赞';
  end if;

  select c.visibility = 'public' into v_visible
    from public.commands c where c.id = p_command_id;

  if v_visible is null then
    raise exception '这条命令不在了';
  end if;
  if not v_visible then
    raise exception '私有命令不能点赞';
  end if;

  delete from public.likes
   where command_id = p_command_id and user_id = v_uid;

  if found then
    v_liked := false;
  else
    insert into public.likes (command_id, user_id)
    values (p_command_id, v_uid)
    on conflict (command_id, user_id) do nothing;
    v_liked := true;
  end if;

  select count(*)::integer into v_count
    from public.likes where command_id = p_command_id;

  return query select v_liked, v_count;
end;
$$;

grant execute on function public.toggle_like(uuid) to authenticated;


-- ---------- 评论：公开内容谁都能看，登录才能写，本人或管理员能删 ----------
alter table public.comments enable row level security;

drop policy if exists "comments_select_visible" on public.comments;
create policy "comments_select_visible"
  on public.comments for select to anon, authenticated
  using (
    exists (
      select 1 from public.commands c
       where c.id = command_id
         and (c.visibility = 'public' or c.owner_id = auth.uid())
    )
  );

drop policy if exists "comments_insert_own" on public.comments;
create policy "comments_insert_own"
  on public.comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.commands c
       where c.id = command_id
         and (c.visibility = 'public' or c.owner_id = auth.uid())
    )
  );

drop policy if exists "comments_delete_own_or_admin" on public.comments;
create policy "comments_delete_own_or_admin"
  on public.comments for delete to authenticated
  using (author_id = auth.uid() or public.is_admin());

grant select on public.comments to anon;
grant select, insert, delete on public.comments to authenticated;


-- ---------- 10. 字段注释 ----------
comment on table  public.commands              is '命令社区：用户投稿的命令文本';
comment on column public.commands.owner_id     is '投稿人，等于提交时登录用户的 auth.uid()';
comment on column public.commands.author_name  is '投稿人的 GitHub 用户名';
comment on column public.commands.env          is '执行环境：cmd / powershell';
comment on column public.commands.os           is '系统分类：windows / linux / mac';
comment on column public.commands.command_json is '导入命令 / JSON 文本';
comment on column public.commands.tags         is '自定义标签，最多 6 个';
comment on column public.commands.icon         is '卡片图标，取 assets/icons.js 里的图标名；空着按第一个标签自动配';
comment on column public.commands.tone         is '图标颜色：预设色名 blue / teal / violet / orange / green / rose，或自定义 #rrggbb；空着按第一个标签自动配';
comment on column public.commands.card         is '卡片形态：type / span / _wait / _hidden / _receipt / require_confirm / confirm_msg / _exec_on / _exec_off / min / max / step / unit / value，字段名与 orderlist.json 一致；为空时按普通按钮卡导入';
comment on column public.commands.visibility   is 'public 公开在广场，private 只有作者自己看得见';
comment on column public.commands.import_count is '被「一键导入」成功的次数，热门排序按它排';
comment on column public.commands.like_count   is '被点赞的次数，由 likes 的触发器维护';
comment on column public.commands.comment_count is '评论条数，由 comments 的触发器维护';
comment on column public.commands.updated_at   is '最后一次修改时间，由触发器维护';

comment on table  public.admins                is '管理员名单，GitHub 用户名对得上就是管理员';
comment on column public.admins.user_id        is '登录过一次后可以回填 auth.uid()，留空也认用户名';
comment on column public.admins.added_by       is '谁加的';

comment on table  public.bans                  is '黑名单：被拉黑的人不能上架，已有公开内容在拉黑时转私有';
comment on column public.bans.reason           is '拉黑原因';

comment on table  public.reports               is '举报记录';
comment on column public.reports.reason        is 'harm 有危害 / useless 无意义';
comment on column public.reports.note          is '举报人补的备注，最长 500';
comment on column public.reports.status        is 'open 待处理 / done 已处理 / dismissed 忽略';

comment on table  public.likes                 is '点赞：一个用户对一条命令只有一条，点/取消走 toggle_like()';
comment on table  public.comments              is '命令评论，登录后才能写，本人或管理员能删';
comment on column public.comments.author_name  is '评论时的 GitHub 用户名，写死一份方便列表直接显示';


-- ============================================================
-- 11. 数据库日常维护（需要时单独选中某段执行，不要整段跑）
-- ============================================================
-- 看看谁投得多：
--   select author_name, count(*) filter (where visibility = 'public') as public_cnt,
--          count(*) as total
--     from public.commands group by author_name order by total desc;
--
-- 看看最近 7 天新增：
--   select date_trunc('day', created_at) as day, count(*)
--     from public.commands where created_at > now() - interval '7 days'
--    group by 1 order by 1 desc;
--
-- 找出用过的标签排行：
--   select t.tag, count(*) from public.commands, unnest(tags) as t(tag)
--    group by t.tag order by 2 desc limit 30;
--
-- 导入榜（热门排序看的就是这一列）：
--   select title, import_count from public.commands
--    where visibility = 'public' order by import_count desc limit 20;
--
-- 点赞榜 / 评论榜：
--   select title, like_count, comment_count from public.commands
--    where visibility = 'public' order by like_count desc limit 20;
--
-- 某条命令的评论：
--   select author_name, content, created_at from public.comments
--    where command_id = '命令uuid' order by created_at;
--
-- 计数被人手动改歪了，重算一遍：
--   update public.commands c set
--     like_count    = (select count(*) from public.likes    where command_id = c.id),
--     comment_count = (select count(*) from public.comments where command_id = c.id);
--
-- 某个命令的计数被刷了，清零：
--   update public.commands set import_count = 0 where id = '命令uuid';
--
-- 清掉空标签（前端已过滤，兜底用）：
--   update public.commands set tags = array_remove(tags, '') where '' = any(tags);
--
-- 下架某个用户全部内容：
--   update public.commands set visibility = 'private' where author_name = 'GitHub用户名';
--
-- 重建索引（数据量大了以后）：
--   reindex table public.commands;
--
-- 待处理举报：
--   select r.created_at, r.reason, r.note, c.title, c.author_name
--     from public.reports r join public.commands c on c.id = r.command_id
--    where r.status = 'open' order by r.created_at desc;
--
-- 黑名单：
--   select github_name, reason, banned_by, created_at from public.bans order by created_at desc;
--
-- 手动拉黑一个用户（会顺手把他已上架的内容转私有，返回下架条数）：
--   select public.ban_user('GitHub用户名', '原因');
--
-- 解除：
--   select public.unban_user('GitHub用户名');
--
-- 手动加一个管理员（页面也能加）：
--   insert into public.admins (github_name, note) values ('GitHub用户名', '备注')
--   on conflict do nothing;
--
-- 把管理员的名字对上真实账号（可选，页面会自动按用户名认人）：
--   update public.admins a set user_id = u.id
--     from auth.users u where lower(u.raw_user_meta_data ->> 'user_name') = lower(a.github_name);
--
-- 自检：四项策略都在
--   select policyname, cmd from pg_policies
--    where schemaname = 'public' and tablename = 'commands' order by cmd;
--
-- 看看投稿用了哪些卡片形态：
--   select coalesce(card ->> 'type', 'button') as type, count(*)
--     from public.commands group by 1 order by 2 desc;
--
-- 自检：管理员函数认得你
--   select public.is_admin();
