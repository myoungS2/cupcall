-- 웹 푸시 알림: 브라우저(기기)별 구독과 '가상 회의실로 불러요' 알림

-- ───────────────────────── 구독 ─────────────────────────
-- 기기마다 한 줄. endpoint 는 브라우저 회사(구글·애플·모질라)의 푸시 주소.
-- 이 주소와 키만으로는 알림을 보낼 수 없다 (서버의 VAPID 개인키로 서명해야 함).
create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) between 10 and 1000 and endpoint like 'https://%'),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) between 10 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, delete on public.push_subscriptions to authenticated;

-- 구독 저장. 같은 기기에서 다른 계정으로 바꿔 로그인했으면 그 기기 구독을 지금 사람 것으로 옮긴다.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
$$;
revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- ───────────────────────── 부르기 ─────────────────────────
-- 누가 언제 불렀는지 (1분에 한 번만 보내도록)
create table public.space_calls (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  called_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
alter table public.space_calls enable row level security;
-- 직접 읽고 쓰지 않고 아래 함수로만 다룬다

-- 팀원 부르기: 같은 공간 멤버(나와 except 에 든 사람 제외)의 푸시 구독을 돌려준다.
-- 공간 멤버만 부를 수 있고, 같은 사람은 1분에 한 번만.
create or replace function public.space_call_targets(ws uuid, except_ids uuid[] default '{}')
returns table (endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
declare
  last_call timestamptz;
begin
  if not public.is_member(ws) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  select c.called_at into last_call from public.space_calls c where c.workspace_id = ws and c.user_id = auth.uid();
  if last_call is not null and last_call > now() - interval '55 seconds' then
    raise exception 'too soon' using errcode = 'P0001';
  end if;
  insert into public.space_calls (workspace_id, user_id, called_at) values (ws, auth.uid(), now())
    on conflict (workspace_id, user_id) do update set called_at = excluded.called_at;

  return query
    select s.endpoint, s.p256dh, s.auth
    from public.push_subscriptions s
    join public.workspace_members m on m.user_id = s.user_id and m.workspace_id = ws
    where s.user_id <> auth.uid() and not (s.user_id = any(coalesce(except_ids, '{}')));
end;
$$;

-- 푸시 서비스가 '없는 구독'(404/410)이라고 한 주소를 지운다. 같은 공간 멤버의 구독만.
create or replace function public.forget_push_endpoints(ws uuid, endpoints text[])
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions s
  using public.workspace_members m
  where public.is_member(ws)
    and m.workspace_id = ws and m.user_id = s.user_id
    and s.endpoint = any(endpoints);
$$;

revoke execute on function public.space_call_targets(uuid, uuid[]) from public, anon;
revoke execute on function public.forget_push_endpoints(uuid, text[]) from public, anon;
grant execute on function public.space_call_targets(uuid, uuid[]) to authenticated;
grant execute on function public.forget_push_endpoints(uuid, text[]) to authenticated;
