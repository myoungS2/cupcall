import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getMyProfile } from '@/lib/supabase/server'
import { getWorkspaceContext } from '@/lib/workspace'
import { isLivekitConfigured } from '@/lib/livekit'
import type { Meeting } from '@/lib/types'
import type { AgendaComment, AgendaTopic } from '@/components/call/AgendaPanel'
import { RoomLoader } from '@/components/call/RoomLoader'
import { ATTACHMENT_COLUMNS, type Attachment } from '@/lib/attachments'

type AgendaRow = {
  topic: (Omit<AgendaTopic, 'comments' | 'files'> & { attachments: Attachment[]; topic_comments: (Omit<AgendaComment, 'files'> & { attachments: Attachment[] })[] }) | null
}

export default async function MeetingRoomPage({ params }: PageProps<'/w/[workspaceId]/meetings/[meetingId]/room'>) {
  const { workspaceId, meetingId } = await params
  const { supabase, user, role } = await getWorkspaceContext(workspaceId)
  if (!/^[0-9a-f-]{36}$/i.test(meetingId)) notFound()

  const [{ data: meeting }, { data: agenda }, me, { data: meetingFiles }] = await Promise.all([
    supabase.from('meetings').select('*').eq('id', meetingId).eq('workspace_id', workspaceId).maybeSingle(),
    supabase
      .from('meeting_topics')
      .select(
        `topic:topics(id, title, body, category, status, attachments(${ATTACHMENT_COLUMNS}), topic_comments(id, kind, body, resolved, created_at, author:profiles(nickname), attachments(${ATTACHMENT_COLUMNS})))`,
      )
      .eq('meeting_id', meetingId)
      .order('position'),
    getMyProfile(),
    supabase.from('attachments').select(ATTACHMENT_COLUMNS).eq('meeting_id', meetingId).order('created_at'),
  ])
  if (!meeting) notFound()
  const m = meeting as Meeting
  const back = `/w/${workspaceId}/meetings/${meetingId}`

  if (m.status === 'ended' || m.status === 'cancelled' || !isLivekitConfigured) {
    return (
      <div className="px-card mx-auto max-w-md p-8 text-center">
        <p className="font-display text-2xl">{!isLivekitConfigured ? '영상 서버 준비 중' : m.status === 'ended' ? '끝난 회의예요' : '취소된 회의예요'}</p>
        <p className="mt-2 text-sm text-ink-soft">
          {!isLivekitConfigured ? '관리자가 LiveKit 키를 연결하면 입장할 수 있어요.' : '회의 페이지에서 내용을 확인할 수 있어요.'}
        </p>
        <Link href={back} className="px-btn mt-6">
          회의 페이지로
        </Link>
      </div>
    )
  }

  const topics: AgendaTopic[] = ((agenda ?? []) as unknown as AgendaRow[])
    .map((a) => a.topic)
    .filter((t) => t !== null)
    .map(({ topic_comments, attachments, ...t }) => ({
      ...t,
      files: byDate(attachments),
      comments: byDate(topic_comments).map(({ attachments: files, ...c }) => ({ ...c, files: byDate(files) })),
    }))
  return (
    <RoomLoader
      workspaceId={workspaceId}
      meetingId={meetingId}
      title={m.title}
      nickname={me?.nickname ?? ''}
      isHost={m.host_id === user.id || role === 'owner'}
      topics={topics}
      backHref={back}
      userId={user.id}
      isOwner={role === 'owner'}
      meetingFiles={(meetingFiles ?? []) as unknown as Attachment[]}
      recordMinutes={m.record_minutes}
    />
  )
}

function byDate<T extends { created_at: string }>(list: T[]) {
  return [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))
}
