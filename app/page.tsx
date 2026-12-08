import Link from 'next/link'
import { AppHeader } from '@/components/layout/AppHeader'
import { createClient, getMyProfile, getUser } from '@/lib/supabase/server'
import { APP_NAME, APP_TAGLINE } from '@/lib/app'
import type { Role, Workspace } from '@/lib/types'
import { CupPhone } from '@/components/ui/CupPhone'
import { CreateWorkspaceForm } from './CreateWorkspaceForm'
import { MeetingCalendar, monthGrid, type CalendarMeeting } from '@/components/home/MeetingCalendar'
import { dateToZonedLocal, formatInTz, zonedLocalToDate } from '@/lib/time'

const SPACE_COLORS = ['bg-thread', 'bg-cup', 'bg-sky', 'bg-grape', 'bg-cup-deep', 'bg-ink-soft']

function requestTime() {
  return new Date()
}

const FEATURES = [
  { color: 'bg-thread', title: '사전 안건 게시판', desc: '회의 전에 주제와 질문을 올려 두고 미리 이야기해요.' },
  { color: 'bg-cup', title: '영상 회의', desc: '해외에서도 링크 하나로. 배경 흐림과 재미 필터까지.' },
  { color: 'bg-sky', title: '자동 회의록', desc: '방장이 켜면 발언을 기록하고 결정 사항을 정리해요.' },
  { color: 'bg-grape', title: '가상 회의실', desc: '내 캐릭터로 걸어 들어가는 우리 팀만의 방.' },
]

export default async function HomePage({ searchParams }: PageProps<'/'>) {
  const user = await getUser()
  if (!user) return <Landing />

  const me = await getMyProfile()
  const tz = me?.timezone || 'Asia/Seoul'
  const now = requestTime()
  const today = dateToZonedLocal(now, tz).slice(0, 10)
  const { month: monthParam } = await searchParams
  const month = typeof monthParam === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam) ? monthParam : today.slice(0, 7)
  const grid = monthGrid(month)

  const supabase = await createClient()
  const meetingCols = 'id, title, scheduled_at, status, workspace_id'
  const [{ data: rows }, { data: isAdmin }, { data: monthMeetings }, { data: upcoming }] = await Promise.all([
    supabase
      .from('workspace_members')
      .select('role, workspace:workspaces(*)')
      .eq('user_id', user.id)
      .order('joined_at', { ascending: true }),
    supabase.rpc('is_admin'),
    // RLS 때문에 내가 속한 공간의 회의만 온다
    supabase
      .from('meetings')
      .select(meetingCols)
      .neq('status', 'cancelled')
      .gte('scheduled_at', zonedLocalToDate(`${grid.startKey}T00:00`, tz).toISOString())
      .lt('scheduled_at', zonedLocalToDate(`${grid.endExclusive}T00:00`, tz).toISOString()),
    supabase
      .from('meetings')
      .select(meetingCols)
      .in('status', ['scheduled', 'live'])
      .gte('scheduled_at', new Date(now.getTime() - 3 * 3600_000).toISOString())
      .order('scheduled_at')
      .limit(5),
  ])
  const spaces = ((rows ?? []) as unknown as { role: Role; workspace: Workspace }[]).filter((r) => r.workspace)
  const calSpaces = spaces.map(({ workspace }, i) => ({ id: workspace.id, name: workspace.name, color: SPACE_COLORS[i % SPACE_COLORS.length] }))
  const spaceOf = new Map(calSpaces.map((s) => [s.id, s]))

  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl px-4 py-10">
        <h1 className="font-display text-3xl">내 공간</h1>
        <p className="mt-1 text-sm text-ink-soft">팀마다 따로 쓰는 게시판·회의·회의실이에요.</p>

        {spaces.length > 0 ? (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {spaces.map(({ role, workspace }) => (
              <li key={workspace.id} className="px-card flex flex-col p-5 transition-transform hover:-translate-y-0.5">
                <div className="flex items-center gap-2">
                  <span aria-hidden className={`size-2.5 rounded-full ${spaceOf.get(workspace.id)?.color}`} />
                  <Link href={`/w/${workspace.id}/board`} className="min-w-0 flex-1 truncate font-display text-xl hover:text-thread">
                    {workspace.name}
                  </Link>
                  {role === 'owner' && <span className="px-tag bg-leaf">소유자</span>}
                </div>
                <div className="mt-3 flex items-center justify-between text-xs font-semibold">
                  <Link href={`/w/${workspace.id}/board`} className="text-thread">
                    들어가기 →
                  </Link>
                  <Link href={`/w/${workspace.id}/settings`} className="text-ink-soft hover:text-ink">
                    설정
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-card mt-6 p-6 text-sm leading-6">
            아직 들어간 공간이 없어요.{' '}
            {isAdmin ? '아래에서 첫 공간을 만들어 보세요.' : '공간 소유자에게 초대 링크를 받아 열어 주세요.'}
          </div>
        )}

        {spaces.length > 0 && (
          <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_17rem]">
            <MeetingCalendar month={month} today={today} tz={tz} meetings={(monthMeetings ?? []) as CalendarMeeting[]} spaces={calSpaces} />
            <section>
              <h2 className="font-display text-xl">다가오는 회의</h2>
              {(upcoming ?? []).length === 0 ? (
                <p className="px-card mt-3 p-4 text-sm text-ink-soft">예정된 회의가 없어요.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {((upcoming ?? []) as CalendarMeeting[]).map((mt) => (
                    <li key={mt.id}>
                      <Link
                        href={`/w/${mt.workspace_id}/meetings/${mt.id}`}
                        className="px-card group block p-3 transition-transform hover:-translate-y-0.5"
                      >
                        <div className="flex items-center gap-1.5 text-xs text-ink-soft">
                          <span className={`size-2 rounded-full ${spaceOf.get(mt.workspace_id)?.color ?? 'bg-ink-soft'}`} />
                          {spaceOf.get(mt.workspace_id)?.name}
                          {mt.status === 'live' && <span className="px-tag ml-auto bg-thread text-white">진행중</span>}
                        </div>
                        <p className="mt-1 truncate font-medium group-hover:text-thread">{mt.title}</p>
                        <p className="text-xs text-ink-soft">{formatInTz(mt.scheduled_at, tz)}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {isAdmin && (
          <section className="mt-10">
            <h2 className="font-display text-xl">새 공간 만들기</h2>
            <CreateWorkspaceForm />
          </section>
        )}
      </main>
    </>
  )
}

function Landing() {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-12 sm:py-16">
      <div className="grid items-center gap-8 md:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="font-display text-6xl leading-tight sm:text-7xl">{APP_NAME}</h1>
          <p className="mt-4 max-w-md text-lg text-ink-soft">{APP_TAGLINE}</p>
          <Link href="/login" className="px-btn px-btn-primary mt-8 px-7 py-3 text-base">
            들어가기
          </Link>
        </div>
        <CupPhone className="w-full" />
      </div>
      <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <li key={f.title} className="px-card p-5">
            <span aria-hidden className={`block size-3 rounded-full ${f.color}`} />
            <h2 className="mt-3 font-display text-lg">{f.title}</h2>
            <p className="mt-1 text-sm text-ink-soft">{f.desc}</p>
          </li>
        ))}
      </ul>
    </main>
  )
}
