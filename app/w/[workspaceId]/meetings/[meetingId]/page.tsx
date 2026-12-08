import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getMembers, getWorkspaceContext } from '@/lib/workspace'
import { MemberTimes } from '@/components/workspace/MemberTimes'
import { StatusTag } from '@/components/workspace/StatusTag'
import { MEETING_STATUS_LABEL, type Meeting, type Topic } from '@/lib/types'
import { MeetingHostTools } from './MeetingHostTools'
import { ATTACHMENT_COLUMNS, type Attachment } from '@/lib/attachments'
import { TargetFiles } from '@/components/files/TargetFiles'

type AgendaRow = { position: number; topic: (Pick<Topic, 'id' | 'title' | 'category' | 'status'> & { topic_comments: { kind: string; resolved: boolean }[] }) | null }

export default async function MeetingPage({ params }: PageProps<'/w/[workspaceId]/meetings/[meetingId]'>) {
  const { workspaceId, meetingId } = await params
  const { supabase, user, role } = await getWorkspaceContext(workspaceId)
  if (!/^[0-9a-f-]{36}$/i.test(meetingId)) notFound()

  const [{ data: meeting }, { data: agenda }, { data: candidates }, members, { data: files }] = await Promise.all([
    supabase.from('meetings').select('*, host:profiles(nickname)').eq('id', meetingId).eq('workspace_id', workspaceId).maybeSingle(),
    supabase
      .from('meeting_topics')
      .select('position, topic:topics(id, title, category, status, topic_comments(kind, resolved))')
      .eq('meeting_id', meetingId)
      .order('position'),
    supabase.from('topics').select('id, title, category, status').eq('workspace_id', workspaceId).order('updated_at', { ascending: false }).limit(100),
    getMembers(workspaceId),
    supabase.from('attachments').select(ATTACHMENT_COLUMNS).eq('meeting_id', meetingId).order('created_at'),
  ])
  if (!meeting) notFound()
  const m = meeting as Meeting
  const items = ((agenda ?? []) as unknown as AgendaRow[]).map((a) => a.topic).filter((t) => t !== null)
  const canManage = m.host_id === user.id || role === 'owner'

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/w/${workspaceId}/meetings`} className="text-sm text-ink-soft hover:text-ink">
        ← 회의
      </Link>

      <div className="px-card mt-4 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-tag ${m.status === 'scheduled' ? 'bg-cup text-ink' : m.status === 'live' ? 'bg-thread text-white' : 'bg-mist'}`}>
            {MEETING_STATUS_LABEL[m.status]}
          </span>
          <span className="text-xs text-ink-soft">
            방장 {m.host?.nickname} · {m.duration_minutes}분
          </span>
        </div>
        <h1 className="mt-3 font-display text-3xl leading-tight">{m.title}</h1>

        {m.scheduled_at ? (
          <div className="mt-4 rounded-xl border border-line bg-mist p-3">
            <MemberTimes at={new Date(m.scheduled_at)} people={members.map((x) => x.profile)} />
          </div>
        ) : (
          <p className="mt-4 text-sm text-ink-soft">시간 미정</p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {m.status === 'scheduled' || m.status === 'live' ? (
            <Link href={`/w/${workspaceId}/meetings/${m.id}/room`} className="px-btn px-btn-thread">
              {m.status === 'live' ? '▶ 진행 중인 회의 들어가기' : '▶ 회의 입장'}
            </Link>
          ) : (
            <span className="text-sm text-ink-soft">{m.status === 'ended' ? '끝난 회의예요.' : '취소된 회의예요.'}</span>
          )}
          {m.status !== 'cancelled' && (
            <Link href={`/w/${workspaceId}/meetings/${m.id}/minutes`} className={`px-btn ${m.status === 'ended' ? 'px-btn-primary' : ''}`}>
              📝 회의록{m.record_minutes && m.status !== 'ended' ? ' (기록 켜짐)' : ''}
            </Link>
          )}
        </div>
      </div>

      <section className="mt-8">
        <h2 className="font-display text-xl">안건</h2>
        {items.length === 0 ? (
          <div className="px-card mt-3 p-6 text-sm text-ink-soft">아직 올린 안건이 없어요.</div>
        ) : (
          <ol className="mt-3 space-y-2">
            {items.map((t, i) => {
              const openQs = t.topic_comments.filter((c) => c.kind === 'question' && !c.resolved).length
              return (
                <li key={t.id}>
                  <Link
                    href={`/w/${workspaceId}/board/${t.id}`}
                    className="px-card group flex items-center gap-3 p-3 transition-transform hover:-translate-y-0.5"
                  >
                    <span className="w-6 text-center font-semibold text-sm text-ink-soft">{i + 1}</span>
                    <StatusTag status={t.status} />
                    <span className="min-w-0 flex-1 truncate font-medium group-hover:text-thread">{t.title}</span>
                    {openQs > 0 && <span className="px-tag bg-leaf">질문 {openQs}</span>}
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </section>

      <TargetFiles
        workspaceId={workspaceId}
        target={{ meeting_id: m.id }}
        items={(files ?? []) as unknown as Attachment[]}
        userId={user.id}
        isOwner={role === 'owner'}
        emptyText="회의 중 주고받은 파일이 여기에 모여요. 미리 올려 둬도 돼요."
      />

      {canManage && m.status !== 'cancelled' && (
        <MeetingHostTools
          workspaceId={workspaceId}
          meetingId={m.id}
          selected={items.map((t) => t.id)}
          candidates={(candidates ?? []) as Pick<Topic, 'id' | 'title' | 'category' | 'status'>[]}
        />
      )}
    </div>
  )
}
