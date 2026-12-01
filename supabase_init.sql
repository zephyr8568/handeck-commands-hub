-- ============================================================
-- HanDeck 指令社区 · Supabase 初始化脚本
-- 用法：Supabase 控制台 → SQL Editor → 新建查询 → 整段粘贴 → Run
-- 可重复执行（表与策略都带 if exists 处理）
-- ============================================================

-- gen_random_uuid() 在 Supabase 的 PG13+ 里是内置函数，不需要额外装扩展


-- ---------- 表 ----------
create table if not exists public.commands (
  id           uuid        primary key default gen_random_uuid(),
  owner_id     uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  author_name  text,
  title        text        not null,
  description  text        not null,
  env          text        not null check (env in ('cmd', 'powershell')),
  os           text        not null check (os in ('windows', 'linux', 'mac')),
  command_json text        not null,
  visibility   text        not null default 'private' check (visibility in ('public', 'private')),
  created_at   timestamptz not null default now()
);

comment on table  public.commands               is '指令社区：用户投稿的命令文本';
comment on column public.commands.author_name   is '投稿人的 GitHub 用户名';
comment on column public.commands.env           is '执行环境：cmd / powershell';
comment on column public.commands.os            is '系统分类：windows / linux / mac';
comment on column public.commands.command_json  is '导入命令 / JSON 文本';
comment on column public.commands.visibility    is 'public 公开在广场，private 只有作者自己看得见';

create index if not exists commands_public_feed_idx
  on public.commands (visibility, created_at desc);

create index if not exists commands_owner_idx
  on public.commands (owner_id, created_at desc);


-- ---------- 权限 ----------
-- 未登录的人只能读（RLS 会把 private 挡住），登录用户可增删改自己的
grant select on public.commands to anon;
grant select, insert, update, delete on public.commands to authenticated;


-- ---------- 行级安全 ----------
alter table public.commands enable row level security;

drop policy if exists "commands_select_public_or_own" on public.commands;
create policy "commands_select_public_or_own"
  on public.commands
  for select
  to anon, authenticated
  using (visibility = 'public' or auth.uid() = owner_id);

drop policy if exists "commands_insert_own" on public.commands;
create policy "commands_insert_own"
  on public.commands
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "commands_update_own" on public.commands;
create policy "commands_update_own"
  on public.commands
  for update
  to authenticated
  using (auth.uid() = owner_id)
  with check (auth.uid() = owner_id);

drop policy if exists "commands_delete_own" on public.commands;
create policy "commands_delete_own"
  on public.commands
  for delete
  to authenticated
  using (auth.uid() = owner_id);


-- ---------- 自检 ----------
-- 执行完可以跑这一句，确认四项都在：
-- select policyname, cmd, qual, with_check from pg_policies
--  where schemaname = 'public' and tablename = 'commands' order by cmd;
