import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getWorkspaceContext } from '@/lib/workspace'
import { getMyProfile } from '@/lib/supabase/server'
import { formatInTz, relativeTime } from '@/lib/time'
import { loadMinutesContext, type MinutesRow } from '@/lib/minutes/server'
import { buildCopyPrompt } from '@/lib/minutes/prompt'
import { getMyKeyHint } from '@/lib/secrets'
import { MinutesMaker } from './MinutesMaker'
import { MinutesView } from './MinutesView'

export const metadata = { title: '회의록' }

export default async function MinutesPage({ params }: PageProps<'/w/[workspaceId]/meetings/[meetingId]/minutes'>) {
  const { workspaceId, meetingId } = await params
  const { supabase, user, role } = await getWorkspaceContext(workspaceId)
  if (!/^[0-9a-f-]{36}$/i.test(meetingId)) notFound()
  const me = await getMyProfile()
  const tz = me?.timezone ?? 'Asia/Seoul'

  const [context, { data: minutes }] = await Promise.all([
    loadMinutesContext(supabase, meetingId, tz),
    supabase.from('minutes').select('meeting_id, body_md, decisions, action_items, source, updated_at, editor:profiles(nickname)').eq('meeting_id', meetingId).maybeSingle(),
  ])
  if (!context || context.meeting.workspace_id !== workspaceId) notFound()
  const { meeting, segments, input } = context
  const canManage = meeting.host_id === user.id || role === 'owner'
  const hint = canManage ? await getMyKeyHint(supabase, user.id) : null
  const row = minutes as unknown as MinutesRow | null
  const when = meeting.started_at ?? meeting.scheduled_at
  const ymd = (when ?? new Date().toISOString()).slice(0, 10)
  const back = `/w/${workspaceId}/meetings/${meetingId}`

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={back} className="text-sm text-ink-soft hover:text-ink">
        ← 회의 페이지
      </Link>
      <h1 className="mt-2 font-display text-3xl">📝 {meeting.title} 회의록</h1>
      <p className="mt-1 text-sm text-ink-soft">
        {when ? formatInTz(when, tz) : '일정 미정'}
        {meeting.status === 'live' && ' · 진행 중'}
        {meeting.record_minutes && meeting.status === 'live' && ' · 기록 중'}
      </p>

      {meeting.status === 'live' && (
        <p className="mt-4 rounded-2xl bg-leaf/40 p-3 text-sm">회의가 아직 진행 중이에요. 회의가 끝난 뒤 정리하면 모든 발화가 들어가요.</p>
      )}

      <section className="px-card mt-6 p-6">
        {row ? (
          <>
            <p className="mb-3 text-xs text-ink-soft">
              {row.source === 'api' ? '⚡ Claude API로 자동 정리' : '📋 Claude에서 정리해 붙여넣음'} · {row.editor?.nickname ?? ''}{' '}
              <span title={formatInTz(row.updated_at, tz)}>{relativeTime(row.updated_at)}</span>
              {row.decisions.some((d) => d.topic_id) && ' · 결정 사항이 안건에 반영됐어요'}
            </p>
            <MinutesView
              meetingId={meetingId}
              title={meeting.title}
              body={row.body_md}
              source={row.source}
              canEdit={canManage}
              fileName={`회의록-${ymd}-${meeting.title.replace(/[\\/:*?"<>|]/g, '').slice(0, 40)}.md`}
            />
          </>
        ) : canManage ? (
          <>
            <h2 className="mb-1 font-display text-xl">회의록 만들기</h2>
            <p className="mb-4 text-sm text-ink-soft">기록된 발화 {segments.length}개로 회의록을 정리해요.</p>
            {segments.length === 0 ? (
              <p className="rounded-2xl bg-mist p-4 text-sm leading-6">
                기록된 발화가 없어요. 회의 중에 방장이 &lsquo;⏺ 회의록 기록&rsquo;을 켜면 참석자들의 말이 자동으로 적혀요. (PC 크롬 권장)
              </p>
            ) : (
              <MinutesMaker meetingId={meetingId} copyText={buildCopyPrompt(input)} hasKey={!!hint} segmentCount={segments.length} />
            )}
          </>
        ) : (
          <p className="text-sm text-ink-soft">아직 회의록이 없어요. 방장이 정리하면 여기에 보여요.</p>
        )}
      </section>

      {row && canManage && segments.length > 0 && (
        <details className="px-card mt-4 p-5">
          <summary className="cursor-pointer text-sm font-semibold">다시 만들기</summary>
          <p className="mb-4 mt-2 text-xs text-ink-soft">새로 만들면 지금 회의록을 덮어써요.</p>
          <MinutesMaker meetingId={meetingId} copyText={buildCopyPrompt(input)} hasKey={!!hint} segmentCount={segments.length} />
        </details>
      )}

      <details className="px-card mt-4 p-5">
        <summary className="cursor-pointer text-sm font-semibold">발화 기록 원문 ({segments.length})</summary>
        {segments.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">기록된 발화가 없어요.</p>
        ) : (
          <ol className="mt-3 max-h-[60vh] space-y-1.5 overflow-y-auto text-sm">
            {segments.map((s) => (
              <li key={s.id} className="flex gap-2 leading-6">
                <span className="w-16 shrink-0 text-xs leading-6 text-ink-soft">
                  {formatInTz(s.spoken_at, tz, { month: undefined, day: undefined, weekday: undefined })}
                </span>
                <b className="shrink-0">{s.speaker?.nickname ?? '참석자'}</b>
                <span className="min-w-0 break-words">{s.text}</span>
              </li>
            ))}
          </ol>
        )}
      </details>
    </div>
  )
}
