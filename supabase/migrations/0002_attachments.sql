-- 0002: 파일 첨부 (안건·댓글·회의)
-- 파일 자체는 Supabase Storage 의 비공개 버킷 'files' 에, 정보는 attachments 테이블에 둔다.
-- 저장 경로는 '<workspace_id>/<랜덤 id>.<확장자>' — 첫 폴더가 공간 id 라서 저장소 권한도 공간 멤버십으로 판단한다.
-- (Storage 키에는 한글을 쓸 수 없어서 원래 파일 이름은 attachments.name 에 따로 저장한다)

-- 경로의 첫 폴더를 공간 id 로 읽는다. 형식이 틀리면 null.
create or replace function public.path_workspace(p text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  uploader_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  topic_id uuid references public.topics(id) on delete cascade,
  comment_id uuid references public.topic_comments(id) on delete cascade,
  meeting_id uuid references public.meetings(id) on delete cascade,
  path text not null unique,
  name text not null check (char_length(name) between 1 and 255),
  size bigint not null check (size between 0 and 52428800),
  mime text not null default 'application/octet-stream' check (char_length(mime) <= 255),
  created_at timestamptz not null default now(),
  -- 안건·댓글·회의 중 정확히 하나에 붙는다
  constraint attachments_one_target check (num_nonnulls(topic_id, comment_id, meeting_id) = 1),
  -- 저장 경로의 공간과 행의 공간이 같아야 한다
  constraint attachments_path_workspace check (public.path_workspace(path) = workspace_id)
);
create index attachments_topic_idx on public.attachments(topic_id) where topic_id is not null;
create index attachments_comment_idx on public.attachments(comment_id) where comment_id is not null;
create index attachments_meeting_idx on public.attachments(meeting_id, created_at) where meeting_id is not null;

-- 붙이는 대상(안건·댓글·회의)이 같은 공간에 있는지 확인
create or replace function public.attachment_check_target()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target_ws uuid;
begin
  if new.topic_id is not null then
    select workspace_id into target_ws from public.topics where id = new.topic_id;
  elsif new.comment_id is not null then
    select workspace_id into target_ws from public.topic_comments where id = new.comment_id;
  else
    select workspace_id into target_ws from public.meetings where id = new.meeting_id;
  end if;
  if target_ws is null or target_ws <> new.workspace_id then
    raise exception '첨부할 대상이 이 공간에 없어요';
  end if;
  return new;
end;
$$;
create trigger attachments_check_target before insert on public.attachments
  for each row execute function public.attachment_check_target();

alter table public.attachments enable row level security;

create policy attachments_select on public.attachments for select to authenticated
  using (public.is_member(workspace_id));
create policy attachments_insert on public.attachments for insert to authenticated
  with check (public.is_member(workspace_id) and uploader_id = auth.uid());
create policy attachments_delete on public.attachments for delete to authenticated
  using (uploader_id = auth.uid() or public.is_owner(workspace_id));

grant select, insert, delete on public.attachments to authenticated;
grant execute on function public.path_workspace(text) to authenticated;

-- 회의 중 새 파일이 바로 보이도록
alter publication supabase_realtime add table public.attachments;

-- ───────────── Storage ─────────────

insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy "files_member_read" on storage.objects for select to authenticated
  using (bucket_id = 'files' and public.is_member(public.path_workspace(name)));
create policy "files_member_upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and public.is_member(public.path_workspace(name)));
create policy "files_owner_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'files'
    and (owner_id = (select auth.uid())::text or public.is_owner(public.path_workspace(name)))
  );
