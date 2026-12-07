import Link from 'next/link'
import { getMembers, getWorkspaceContext } from '@/lib/workspace'
import { getMyProfile } from '@/lib/supabase/server'
import { formatInTz, tzCity } from '@/lib/time'
import { MEETING_STATUS_LABEL, type Meeting } from '@/lib/types'

export const metadata = { title: '회의' }

/** 요청 시점 (서버에서 한 번 렌더하므로 안전) */
function requestTime() {
  return new Date().getTime()
}

export default async function MeetingsPage({ params }: PageProps<'/w/[workspaceId]/meetings'>) {
  const { workspaceId } = await params
  const { supabase } = await getWorkspaceContext(workspaceId)
  const [{ data }, me, members] = await Promise.all([
    supabase
      .from('meetings')
      .select('*, host:profiles(nickname), meeting_topics(count)')
      .eq('workspace_id', workspaceId)
      .order('scheduled_at', { ascending: true, nullsFirst: false })
      .limit(200),
    getMyProfile(),
    getMembers(workspaceId),
  ])
  const tz = me?.timezone ?? 'Asia/Seoul'
  const otherTzs = [...new Set(members.map((m) => m.profile.timezone))].filter((z) => z !== tz)

  const all = (data ?? []) as (Meeting & { meeting_topics: { count: number }[] })[]
  const now = requestTime()
  const isUpcoming = (m: Meeting) =>
    m.status === 'live' ||
    (m.status === 'scheduled' && (!m.scheduled_at || new Date(m.scheduled_at).getTime() + m.duration_minutes * 60_000 > now))
  const upcoming = all.filter(isUpcoming)
  const past = all.filter((m) => !isUpcoming(m)).reverse()

  const Item = ({ m }: { m: (typeof all)[number] }) => (
    <li>
      <Link
        href={`/w/${workspaceId}/meetings/${m.id}`}
        className={`px-card group flex flex-col gap-1 p-4 transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center sm:gap-4 ${
          m.status === 'cancelled' ? 'opacity-60' : ''
        }`}
      >
        <div className="sm:w-56">
          <div className="font-semibold">{m.scheduled_at ? formatInTz(m.scheduled_at, tz) : '시간 미정'}</div>
          {m.scheduled_at &&
            otherTzs.map((z) => (
              <div key={z} className="text-xs text-ink-soft">
                {tzCity(z)} {formatInTz(m.scheduled_at!, z, { month: 'numeric' })}
              </div>
            ))}
        </div>
        <div className="min-w-0 flex-1">
          <span className="font-display text-lg group-hover:text-thread">{m.title}</span>
          <div className="text-xs text-ink-soft">
            방장 {m.host?.nickname} · 안건 {m.meeting_topics[0]?.count ?? 0}개 · {m.duration_minutes}분
          </div>
        </div>
        <span className={`px-tag self-start sm:self-center ${m.status === 'live' ? 'bg-thread text-white' : m.status === 'scheduled' ? 'bg-cup text-ink' : 'bg-mist'}`}>
          {MEETING_STATUS_LABEL[m.status]}
        </span>
      </Link>
    </li>
  )

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">회의</h1>
          <p className="mt-1 text-sm text-ink-soft">시간은 내 시간대({tzCity(tz)}) 기준이고, 다른 멤버의 현지 시각도 함께 보여요.</p>
        </div>
        <Link href={`/w/${workspaceId}/meetings/new`} className="px-btn px-btn-primary">
          + 회의 잡기
        </Link>
      </div>

      <h2 className="mt-8 font-semibold text-xs tracking-wide text-ink-soft">다가오는 회의</h2>
      {upcoming.length ? (
        <ul className="mt-3 space-y-3">{upcoming.map((m) => <Item key={m.id} m={m} />)}</ul>
      ) : (
        <div className="px-card mt-3 p-6 text-center text-sm text-ink-soft">예정된 회의가 없어요.</div>
      )}

      {past.length > 0 && (
        <>
          <h2 className="mt-10 font-semibold text-xs tracking-wide text-ink-soft">지난 회의</h2>
          <ul className="mt-3 space-y-3">{past.map((m) => <Item key={m.id} m={m} />)}</ul>
        </>
      )}
    </div>
  )
}
