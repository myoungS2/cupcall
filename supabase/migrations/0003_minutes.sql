-- 자동 회의록: 발화 기록(transcript_segments), 회의록(minutes), 사용자 API 키(user_secrets)

-- ───────────────────────── 발화 기록 ─────────────────────────
-- 각자 브라우저가 자기 목소리만 인식해서 확정된 문장을 한 줄씩 저장한다.
create table public.transcript_segments (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  speaker_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  spoken_at timestamptz not null default now(),
  text text not null check (char_length(text) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index transcript_meeting_idx on public.transcript_segments(meeting_id, spoken_at);

-- 회의가 진행 중이고 기록이 켜져 있을 때만 쌓이게 하고, workspace_id 는 회의에서 채운다
create or replace function public.transcript_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare m record;
begin
  select workspace_id, status, record_minutes into m from public.meetings where id = new.meeting_id;
  if not found then raise exception '회의를 찾을 수 없어요.'; end if;
  if m.status <> 'live' or not m.record_minutes then
    raise exception '지금은 회의록을 기록하지 않아요.';
  end if;
  new.workspace_id := m.workspace_id;
  -- 기기 시계가 틀려도 순서가 크게 어긋나지 않게 서버 시각 기준 ±10분으로 제한
  if new.spoken_at is null or abs(extract(epoch from (new.spoken_at - now()))) > 600 then
    new.spoken_at := now();
  end if;
  return new;
end $$;
create trigger transcript_check before insert on public.transcript_segments
  for each row execute function public.transcript_check();

alter table public.transcript_segments enable row level security;
create policy transcript_select on public.transcript_segments for select to authenticated
  using (public.is_member(workspace_id));
create policy transcript_insert on public.transcript_segments for insert to authenticated
  with check (speaker_id = auth.uid() and exists (
    select 1 from public.meetings m where m.id = meeting_id and public.is_member(m.workspace_id)
  ));
-- 지우기: 말한 사람, 그 회의의 방장, 공간 소유자
create policy transcript_delete on public.transcript_segments for delete to authenticated
  using (
    speaker_id = auth.uid()
    or public.is_owner(workspace_id)
    or exists (select 1 from public.meetings m where m.id = meeting_id and m.host_id = auth.uid())
  );

-- ───────────────────────── 회의록 ─────────────────────────
create table public.minutes (
  meeting_id uuid primary key references public.meetings(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  body_md text not null check (char_length(body_md) between 1 and 100000),
  decisions jsonb not null default '[]'::jsonb,
  action_items jsonb not null default '[]'::jsonb,
  source text not null check (source in ('api', 'manual')),
  updated_by uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.minutes_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select workspace_id into new.workspace_id from public.meetings where id = new.meeting_id;
  if new.workspace_id is null then raise exception '회의를 찾을 수 없어요.'; end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger minutes_fill before insert or update on public.minutes
  for each row execute function public.minutes_fill();

alter table public.minutes enable row level security;
create policy minutes_select on public.minutes for select to authenticated
  using (public.is_member(workspace_id));
-- 작성·수정은 그 회의의 방장 또는 공간 소유자
create policy minutes_write on public.minutes for all to authenticated
  using (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and (m.host_id = auth.uid() or public.is_owner(m.workspace_id))
  ))
  with check (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and (m.host_id = auth.uid() or public.is_owner(m.workspace_id))
  ));

-- ───────────────────────── 사용자 API 키 ─────────────────────────
-- 서버에서 AES-GCM 으로 암호화한 값만 저장한다(암호화 키는 서버 환경변수 SECRETS_KEY).
-- 본인 행만 다룰 수 있고, 앱은 암호문을 브라우저로 내려보내지 않는다.
create table public.user_secrets (
  user_id uuid primary key default auth.uid() references public.profiles(id) on delete cascade,
  anthropic_key_enc text not null,
  key_hint text not null check (char_length(key_hint) <= 12),
  updated_at timestamptz not null default now()
);
alter table public.user_secrets enable row level security;
create policy secrets_own on public.user_secrets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────────────────── 권한 · 실시간 ─────────────────────────
grant select, insert, delete on public.transcript_segments to authenticated;
grant select, insert, update, delete on public.minutes to authenticated;
grant select, insert, update, delete on public.user_secrets to authenticated;
revoke execute on function public.transcript_check() from public, anon, authenticated;
revoke execute on function public.minutes_fill() from public, anon, authenticated;

-- 회의실에서 실시간 자막·기록 상태를 받으려고 추가
alter publication supabase_realtime add table public.transcript_segments, public.meetings;
