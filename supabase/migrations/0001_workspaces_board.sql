-- 1단계: 공간(워크스페이스) · 멤버 · 초대 · 안건 게시판 · 회의 일정
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여 넣고 실행하면 된다.

-- ───────────────────────── 공용 ─────────────────────────

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- 공간을 만들 수 있는 관리자. 정책이 없으므로 앱에서는 읽기/쓰기 불가,
-- SQL Editor 에서 직접 넣는다:  insert into public.app_admins(email) values ('me@example.com');
create table public.app_admins (
  email text primary key
);
alter table public.app_admins enable row level security;

-- ───────────────────────── 프로필 ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 30),
  timezone text not null default 'Asia/Seoul',
  avatar jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- 가입 시 프로필 자동 생성 (닉네임은 이메일 앞부분)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, left(coalesce(split_part(new.email, '@', 1), 'user'), 30));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── 공간 ─────────────────────────

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  owner_id uuid not null references public.profiles(id),
  map_template text not null default 'cozy-office',
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members(user_id);

create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  token text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  created_by uuid not null default auth.uid() references public.profiles(id),
  expires_at timestamptz not null default now() + interval '7 days',
  remaining_uses int check (remaining_uses is null or remaining_uses >= 0), -- null = 무제한
  created_at timestamptz not null default now()
);

-- RLS 헬퍼: 정책 안에서 workspace_members 를 다시 RLS 로 읽으면 무한 재귀가 나므로 security definer
create or replace function public.is_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_owner(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

create or replace function public.shares_workspace(other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = other
  );
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_admins a
    where lower(a.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- 공간 생성: 관리자만. 생성자는 소유자 멤버가 된다.
create or replace function public.create_workspace(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  ws uuid;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;
  if not public.is_admin() then
    raise exception '공간을 만들 권한이 없어요' using errcode = '42501';
  end if;
  insert into public.workspaces (name, owner_id) values (trim(p_name), auth.uid())
    returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role)
    values (ws, auth.uid(), 'owner');
  return ws;
end $$;

-- 초대 링크 미리보기 (아직 멤버가 아닌 사람도 공간 이름은 볼 수 있게)
create or replace function public.get_invite_info(p_token text)
returns table (workspace_id uuid, workspace_name text, valid boolean)
language sql stable security definer set search_path = '' as $$
  select w.id, w.name,
         (i.expires_at > now() and (i.remaining_uses is null or i.remaining_uses > 0))
  from public.workspace_invites i
  join public.workspaces w on w.id = i.workspace_id
  where i.token = p_token;
$$;

-- 초대 수락
create or replace function public.accept_invite(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  inv public.workspace_invites%rowtype;
  inserted int;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요해요' using errcode = '28000';
  end if;

  select * into inv from public.workspace_invites where token = p_token for update;
  if not found then
    raise exception '존재하지 않는 초대 링크예요' using errcode = 'P0002';
  end if;

  -- 이미 멤버면 그대로 통과 (사용 횟수 차감 없음)
  if public.is_member(inv.workspace_id) then
    return inv.workspace_id;
  end if;

  if inv.expires_at <= now() or (inv.remaining_uses is not null and inv.remaining_uses <= 0) then
    raise exception '만료된 초대 링크예요' using errcode = '22023';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
    values (inv.workspace_id, auth.uid(), 'member')
    on conflict do nothing;
  get diagnostics inserted = row_count;

  if inserted > 0 and inv.remaining_uses is not null then
    update public.workspace_invites set remaining_uses = remaining_uses - 1 where id = inv.id;
  end if;

  return inv.workspace_id;
end $$;

-- ───────────────────────── 안건 게시판 ─────────────────────────

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '',
  category text not null default '일반' check (char_length(category) between 1 and 30),
  status text not null default 'open' check (status in ('open', 'discussing', 'decided', 'on_hold')),
  author_id uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index topics_ws_idx on public.topics(workspace_id, created_at desc);
create trigger topics_touch before update on public.topics
  for each row execute function public.touch_updated_at();

create table public.topic_comments (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles(id),
  kind text not null default 'comment' check (kind in ('comment', 'question')),
  body text not null check (char_length(body) between 1 and 4000),
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index topic_comments_topic_idx on public.topic_comments(topic_id, created_at);

-- 댓글의 workspace_id 는 항상 부모 안건에서 가져온다 (클라이언트가 보낸 값은 무시)
create or replace function public.comment_set_workspace()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select t.workspace_id into new.workspace_id from public.topics t where t.id = new.topic_id;
  return new;
end $$;
create trigger topic_comments_ws before insert or update of topic_id on public.topic_comments
  for each row execute function public.comment_set_workspace();

-- ───────────────────────── 회의 ─────────────────────────

create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  host_id uuid not null default auth.uid() references public.profiles(id),
  scheduled_at timestamptz,
  duration_minutes int not null default 60 check (duration_minutes between 5 and 600),
  started_at timestamptz,
  ended_at timestamptz,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'ended', 'cancelled')),
  record_minutes boolean not null default false,
  created_at timestamptz not null default now()
);
create index meetings_ws_idx on public.meetings(workspace_id, scheduled_at);

create table public.meeting_topics (
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  position int not null default 0,
  primary key (meeting_id, topic_id)
);

-- 회의와 안건이 같은 공간인지 확인하고 workspace_id 를 채운다
create or replace function public.meeting_topic_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  mws uuid;
  tws uuid;
begin
  select workspace_id into mws from public.meetings where id = new.meeting_id;
  select workspace_id into tws from public.topics where id = new.topic_id;
  if mws is null or tws is null or mws <> tws then
    raise exception '다른 공간의 안건은 올릴 수 없어요' using errcode = '23514';
  end if;
  new.workspace_id = mws;
  return new;
end $$;
create trigger meeting_topics_check before insert or update on public.meeting_topics
  for each row execute function public.meeting_topic_check();

-- 수정 시 작성자/소속 공간은 바꿀 수 없다 (RLS 정책은 이전 값을 볼 수 없어서 트리거로 막는다)
create or replace function public.freeze_ownership()
returns trigger language plpgsql as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception '소속 공간은 바꿀 수 없어요' using errcode = '42501';
  end if;
  if (to_jsonb(new) ->> TG_ARGV[0]) is distinct from (to_jsonb(old) ->> TG_ARGV[0]) then
    raise exception '작성자는 바꿀 수 없어요' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger topics_freeze before update on public.topics
  for each row execute function public.freeze_ownership('author_id');
create trigger topic_comments_freeze before update on public.topic_comments
  for each row execute function public.freeze_ownership('author_id');
create trigger meetings_freeze before update on public.meetings
  for each row execute function public.freeze_ownership('host_id');

-- ───────────────────────── RLS ─────────────────────────

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invites enable row level security;
alter table public.topics enable row level security;
alter table public.topic_comments enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_topics enable row level security;

-- 프로필: 나와 같은 공간에 있는 사람만 보이고, 수정은 본인만
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- 공간: 멤버만 조회, 소유자만 수정/삭제 (생성은 create_workspace 로만)
create policy workspaces_select on public.workspaces for select to authenticated
  using (public.is_member(id));
create policy workspaces_update on public.workspaces for update to authenticated
  using (public.is_owner(id)) with check (public.is_owner(id) and owner_id = auth.uid());
create policy workspaces_delete on public.workspaces for delete to authenticated
  using (public.is_owner(id));

-- 멤버: 같은 공간 멤버끼리 조회. 소유자는 다른 멤버를 내보낼 수 있고, 일반 멤버는 스스로 나갈 수 있다.
-- (추가는 create_workspace / accept_invite 로만)
create policy members_select on public.workspace_members for select to authenticated
  using (public.is_member(workspace_id));
create policy members_delete on public.workspace_members for delete to authenticated
  using (
    role <> 'owner'
    and (user_id = auth.uid() or public.is_owner(workspace_id))
  );

-- 초대: 소유자만
create policy invites_select on public.workspace_invites for select to authenticated
  using (public.is_owner(workspace_id));
create policy invites_insert on public.workspace_invites for insert to authenticated
  with check (public.is_owner(workspace_id) and created_by = auth.uid());
create policy invites_delete on public.workspace_invites for delete to authenticated
  using (public.is_owner(workspace_id));

-- 안건: 멤버는 조회·작성·상태 변경, 삭제는 작성자 또는 소유자
create policy topics_select on public.topics for select to authenticated
  using (public.is_member(workspace_id));
create policy topics_insert on public.topics for insert to authenticated
  with check (public.is_member(workspace_id) and author_id = auth.uid());
create policy topics_update on public.topics for update to authenticated
  using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy topics_delete on public.topics for delete to authenticated
  using (author_id = auth.uid() or public.is_owner(workspace_id));

-- 댓글: 멤버 조회·작성, 수정(해결 처리 포함)은 작성자 또는 안건 작성자, 삭제는 작성자 또는 소유자
create policy comments_select on public.topic_comments for select to authenticated
  using (public.is_member(workspace_id));
create policy comments_insert on public.topic_comments for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (select 1 from public.topics t where t.id = topic_id and public.is_member(t.workspace_id))
  );
create policy comments_update on public.topic_comments for update to authenticated
  using (
    author_id = auth.uid()
    or exists (select 1 from public.topics t where t.id = topic_id and t.author_id = auth.uid())
  );
create policy comments_delete on public.topic_comments for delete to authenticated
  using (author_id = auth.uid() or public.is_owner(workspace_id));

-- 회의: 멤버 조회·생성, 수정/삭제는 방장 또는 소유자
create policy meetings_select on public.meetings for select to authenticated
  using (public.is_member(workspace_id));
create policy meetings_insert on public.meetings for insert to authenticated
  with check (public.is_member(workspace_id) and host_id = auth.uid());
create policy meetings_update on public.meetings for update to authenticated
  using (host_id = auth.uid() or public.is_owner(workspace_id))
  with check (public.is_member(workspace_id));
create policy meetings_delete on public.meetings for delete to authenticated
  using (host_id = auth.uid() or public.is_owner(workspace_id));

-- 회의 안건: 멤버 조회, 편집은 그 회의의 방장 또는 소유자
create policy meeting_topics_select on public.meeting_topics for select to authenticated
  using (public.is_member(workspace_id));
create policy meeting_topics_write on public.meeting_topics for all to authenticated
  using (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and (m.host_id = auth.uid() or public.is_owner(m.workspace_id))
  ))
  with check (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and (m.host_id = auth.uid() or public.is_owner(m.workspace_id))
  ));

-- ───────────────────────── 권한 · 실시간 ─────────────────────────

-- 새 프로젝트는 테이블 API 권한을 자동으로 주지 않을 수 있어서 직접 준다.
-- 실제로 무엇을 보고 쓸 수 있는지는 위의 RLS 정책이 결정한다. (app_admins 는 일부러 제외)
grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, update, delete on public.workspaces to authenticated;
grant select, delete on public.workspace_members to authenticated;
grant select, insert, delete on public.workspace_invites to authenticated;
grant select, insert, update, delete on public.topics, public.topic_comments,
  public.meetings, public.meeting_topics to authenticated;
grant execute on function public.is_admin() to authenticated;

revoke execute on function public.create_workspace(text) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.get_invite_info(text) to anon, authenticated;

-- 게시판 실시간 갱신 (Realtime 도 RLS 를 따르므로 다른 공간 변경은 오지 않는다)
alter publication supabase_realtime add table public.topics, public.topic_comments;
