import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getWorkspaceContext } from '@/lib/workspace'
import { getMyProfile } from '@/lib/supabase/server'
import { formatInTz, relativeTime } from '@/lib/time'
import type { Topic, TopicComment } from '@/lib/types'
import { RealtimeRefresh } from '@/components/workspace/RealtimeRefresh'
import { TopicHeader } from './TopicHeader'
import { CommentForm } from './CommentForm'
import { CommentActions } from './CommentActions'
import { ATTACHMENT_COLUMNS, groupBy, type Attachment } from '@/lib/attachments'
import { TargetFiles } from '@/components/files/TargetFiles'
import { AttachmentList } from '@/components/files/AttachmentList'

export default async function TopicPage({ params }: PageProps<'/w/[workspaceId]/board/[topicId]'>) {
  const { workspaceId, topicId } = await params
  const { supabase, user, role } = await getWorkspaceContext(workspaceId)
  if (!/^[0-9a-f-]{36}$/i.test(topicId)) notFound()

  const [{ data: topic }, { data: comments }, { data: links }, { data: cats }, me, { data: topicFiles }] = await Promise.all([
    supabase.from('topics').select('*, author:profiles(nickname)').eq('id', topicId).eq('workspace_id', workspaceId).maybeSingle(),
    supabase.from('topic_comments').select('*, author:profiles(nickname)').eq('topic_id', topicId).order('created_at'),
    supabase.from('meeting_topics').select('meeting:meetings(id, title, scheduled_at, status)').eq('topic_id', topicId),
    supabase.from('topics').select('category').eq('workspace_id', workspaceId).limit(500),
    getMyProfile(),
    supabase.from('attachments').select(ATTACHMENT_COLUMNS).eq('topic_id', topicId).order('created_at'),
  ])
  if (!topic) notFound()
  const t = topic as Topic
  const list = (comments ?? []) as TopicComment[]
  const meetings = ((links ?? []) as unknown as { meeting: { id: string; title: string; scheduled_at: string | null; status: string } | null }[])
    .map((l) => l.meeting)
    .filter((m) => m !== null)
  const categories = [...new Set((cats ?? []).map((r) => r.category as string))]
  const tz = me?.timezone ?? 'Asia/Seoul'
  const { data: commentFiles } = list.length
    ? await supabase.from('attachments').select(ATTACHMENT_COLUMNS).in('comment_id', list.map((c) => c.id)).order('created_at')
    : { data: [] }
  const filesByComment = groupBy((commentFiles ?? []) as unknown as Attachment[], 'comment_id')
  const isOwner = role === 'owner'
  // 이 안건이 올라간 회의들의 회의록에서, 이 안건에 연결된 결정 사항만 모은다
  const { data: mins } = meetings.length
    ? await supabase.from('minutes').select('meeting_id, decisions').in('meeting_id', meetings.map((m) => m.id))
    : { data: [] }
  const decisions = ((mins ?? []) as { meeting_id: string; decisions: { topic_id: string | null; text: string }[] }[]).flatMap((r) =>
    r.decisions.filter((d) => d.topic_id === t.id).map((d) => ({ ...d, meeting: meetings.find((m) => m.id === r.meeting_id) })),
  )

  const questions = list.filter((c) => c.kind === 'question')
  const openQuestions = questions.filter((q) => !q.resolved)

  return (
    <div className="mx-auto max-w-3xl">
      <RealtimeRefresh workspaceId={workspaceId} tables={['topics', 'topic_comments', 'attachments']} />
      <Link href={`/w/${workspaceId}/board`} className="text-sm text-ink-soft hover:text-ink">
        ← 게시판
      </Link>

      <TopicHeader
        topic={t}
        workspaceId={workspaceId}
        categories={categories}
        canEdit={t.author_id === user.id}
        canDelete={t.author_id === user.id || role === 'owner'}
      />

      <TargetFiles
        workspaceId={workspaceId}
        target={{ topic_id: t.id }}
        items={(topicFiles ?? []) as unknown as Attachment[]}
        userId={user.id}
        isOwner={isOwner}
        emptyText="기획서·사진·참고 자료를 올려 두면 회의 중에도 바로 열어 볼 수 있어요."
      />

      {meetings.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="px-label mb-0">연결된 회의</span>
          {meetings.map((m) => (
            <Link key={m.id} href={`/w/${workspaceId}/meetings/${m.id}`} className="px-tag bg-cup/20 hover:bg-cup/40">
              {m.title}
              {m.scheduled_at ? ` · ${formatInTz(m.scheduled_at, tz, { weekday: undefined })}` : ''}
            </Link>
          ))}
        </div>
      )}

      {decisions.length > 0 && (
        <section className="mt-6 rounded-2xl border border-cup bg-cup/15 p-4">
          <h2 className="text-sm font-semibold">✅ 회의에서 결정된 내용</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {decisions.map((d, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-2 leading-6">
                <span>• {d.text}</span>
                {d.meeting && (
                  <Link href={`/w/${workspaceId}/meetings/${d.meeting.id}/minutes`} className="text-xs text-ink-soft hover:underline">
                    {d.meeting.title} 회의록 →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10">
        <h2 className="flex items-center gap-2 font-display text-xl">
          댓글 · 질문
          <span className="font-sans text-sm text-ink-soft">
            댓글 {list.length - questions.length} · 질문 {questions.length}
            {openQuestions.length > 0 && ` (미해결 ${openQuestions.length})`}
          </span>
        </h2>

        <ul className="mt-4 space-y-3">
          {list.map((c) => (
            <li
              key={c.id}
              className={`rounded-xl border border-line p-4 ${c.kind === 'question' ? (c.resolved ? 'bg-cup/10' : 'bg-leaf/25') : 'bg-white'}`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {c.kind === 'question' && (
                  <span className={`px-tag ${c.resolved ? 'bg-cup text-ink' : 'bg-leaf'}`}>{c.resolved ? '해결된 질문' : '질문'}</span>
                )}
                <b className="text-sm">{c.author?.nickname}</b>
                <span className="text-ink-soft" title={formatInTz(c.created_at, tz)}>
                  {relativeTime(c.created_at)}
                </span>
                <CommentActions
                  commentId={c.id}
                  isQuestion={c.kind === 'question'}
                  resolved={c.resolved}
                  canResolve={c.author_id === user.id || t.author_id === user.id}
                  canDelete={c.author_id === user.id || role === 'owner'}
                />
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{c.body}</p>
              <AttachmentList items={filesByComment.get(c.id) ?? []} userId={user.id} isOwner={isOwner} compact />
            </li>
          ))}
        </ul>

        <CommentForm topicId={t.id} workspaceId={workspaceId} />
      </section>
    </div>
  )
}
