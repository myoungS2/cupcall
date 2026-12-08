import Link from 'next/link'
import { dateToZonedLocal, formatInTz, tzCity } from '@/lib/time'

export type CalendarMeeting = {
  id: string
  title: string
  scheduled_at: string
  status: string
  workspace_id: string
}

export type CalendarSpace = { id: string; name: string; color: string }

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const DAY_MS = 86_400_000

/** "2026-12" 달을 일요일부터 시작하는 주 단위 칸으로 펼친다. 날짜 키는 "YYYY-MM-DD". */
export function monthGrid(month: string) {
  const [y, m] = month.split('-').map(Number)
  const first = Date.UTC(y, m - 1, 1)
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const lead = new Date(first).getUTCDay()
  const weeks = Math.ceil((lead + daysInMonth) / 7)
  const start = first - lead * DAY_MS
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10))
  const endExclusive = new Date(start + weeks * 7 * DAY_MS).toISOString().slice(0, 10)
  return { days, startKey: days[0], endExclusive }
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7)
}

export function MeetingCalendar({
  month,
  today,
  tz,
  meetings,
  spaces,
}: {
  month: string
  today: string
  tz: string
  meetings: CalendarMeeting[]
  spaces: CalendarSpace[]
}) {
  const { days } = monthGrid(month)
  const spaceOf = new Map(spaces.map((s) => [s.id, s]))
  const byDay = new Map<string, CalendarMeeting[]>()
  for (const mt of meetings) {
    const key = dateToZonedLocal(new Date(mt.scheduled_at), tz).slice(0, 10)
    byDay.set(key, [...(byDay.get(key) ?? []), mt])
  }
  const [y, m] = month.split('-').map(Number)
  const timeOnly = (iso: string) => formatInTz(iso, tz, { month: undefined, day: undefined, weekday: undefined })

  return (
    <section className="px-card overflow-hidden p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-xl">
          {y}년 {m}월
        </h2>
        <span className="text-xs text-ink-soft">{tzCity(tz)} 시간 기준</span>
        <div className="ml-auto flex items-center gap-1">
          <Link href={`/?month=${shiftMonth(month, -1)}`} className="px-btn px-btn-ghost px-3 py-1 text-sm" aria-label="이전 달">
            ←
          </Link>
          {month !== today.slice(0, 7) && (
            <Link href="/" className="px-btn px-btn-ghost px-3 py-1 text-sm">
              오늘
            </Link>
          )}
          <Link href={`/?month=${shiftMonth(month, 1)}`} className="px-btn px-btn-ghost px-3 py-1 text-sm" aria-label="다음 달">
            →
          </Link>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 text-center text-xs font-semibold text-ink-soft">
        {WEEKDAYS.map((w, i) => (
          <div key={w} className={`pb-2 ${i === 0 ? 'text-thread' : ''}`}>
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-2xl border border-line bg-line [gap:1px]">
        {days.map((key) => {
          const inMonth = key.slice(0, 7) === month
          const isToday = key === today
          const list = (byDay.get(key) ?? []).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
          return (
            <div key={key} className={`min-h-16 p-1 sm:min-h-24 sm:p-1.5 ${inMonth ? 'bg-paper' : 'bg-mist/60'}`}>
              <div
                className={`mb-1 flex size-6 items-center justify-center rounded-full text-xs ${
                  isToday ? 'bg-cup font-bold text-ink' : inMonth ? 'text-ink' : 'text-ink-soft/60'
                }`}
              >
                {Number(key.slice(8))}
              </div>
              {/* 휴대폰: 점만, 넓은 화면: 시간과 제목 */}
              <div className="flex flex-wrap gap-0.5 sm:hidden">
                {list.map((mt) => (
                  <span key={mt.id} className={`size-1.5 rounded-full ${spaceOf.get(mt.workspace_id)?.color ?? 'bg-ink-soft'}`} />
                ))}
              </div>
              <ul className="hidden space-y-0.5 sm:block">
                {list.slice(0, 3).map((mt) => (
                  <li key={mt.id}>
                    <Link
                      href={`/w/${mt.workspace_id}/meetings/${mt.id}`}
                      title={`${spaceOf.get(mt.workspace_id)?.name ?? ''} · ${mt.title}`}
                      className={`flex items-center gap-1 truncate rounded-md px-1 py-0.5 text-[11px] leading-tight hover:bg-mist ${
                        mt.status === 'ended' ? 'text-ink-soft line-through' : ''
                      }`}
                    >
                      <span className={`size-1.5 shrink-0 rounded-full ${spaceOf.get(mt.workspace_id)?.color ?? 'bg-ink-soft'}`} />
                      <span className="shrink-0 text-ink-soft">{timeOnly(mt.scheduled_at)}</span>
                      <span className="truncate">{mt.title}</span>
                    </Link>
                  </li>
                ))}
                {list.length > 3 && <li className="px-1 text-[11px] text-ink-soft">+{list.length - 3}개</li>}
              </ul>
            </div>
          )
        })}
      </div>

      {spaces.length > 1 && (
        <ul className="mt-3 flex flex-wrap gap-3 text-xs text-ink-soft">
          {spaces.map((s) => (
            <li key={s.id} className="flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${s.color}`} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
