import { formatInTz, tzCity } from '@/lib/time'

type Person = { id: string; nickname: string; timezone: string }

function hourIn(date: Date, tz: string) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(date))
}

/** 한 시각을 멤버별 현지 시각으로 나란히 보여 준다. 밤 11시~아침 7시는 표시. */
export function MemberTimes({ at, people }: { at: Date; people: Person[] }) {
  // 같은 시간대는 한 줄로 묶는다
  const byTz = new Map<string, string[]>()
  for (const p of people) byTz.set(p.timezone, [...(byTz.get(p.timezone) ?? []), p.nickname])

  return (
    <ul className="divide-y divide-dashed divide-line">
      {[...byTz.entries()].map(([tz, names]) => {
        const h = hourIn(at, tz)
        const night = h >= 23 || h < 7
        return (
          <li key={tz} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
            <span className="w-28 shrink-0 font-semibold text-[11px] text-ink-soft">{tzCity(tz)}</span>
            <span className="font-semibold">{formatInTz(at, tz)}</span>
            {night && <span className="px-tag bg-grape text-white">한밤중</span>}
            <span className="text-xs text-ink-soft">{names.join(', ')}</span>
          </li>
        )
      })}
    </ul>
  )
}
