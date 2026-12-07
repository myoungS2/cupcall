// 시간대 변환 유틸 (외부 라이브러리 없이 Intl 만 사용)

/** 해당 시각에 tz 가 UTC 보다 몇 ms 앞서는지 */
function tzOffsetMs(ts: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ts))
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return asUtc - Math.floor(ts / 1000) * 1000
}

/** "2026-12-10T21:00" 을 tz 의 현지 시각으로 보고 실제 시각(Date)으로 바꾼다. */
export function zonedLocalToDate(local: string, tz: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(local)
  if (!m) throw new Error('잘못된 날짜 형식')
  const [, y, mo, d, h, mi] = m.map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const off1 = tzOffsetMs(guess, tz)
  let utc = guess - off1
  const off2 = tzOffsetMs(utc, tz)
  if (off2 !== off1) utc = guess - off2 // 서머타임 경계 보정
  return new Date(utc)
}

/** Date 를 tz 기준 datetime-local 입력값("YYYY-MM-DDTHH:mm")으로 */
export function dateToZonedLocal(date: Date, tz: string): string {
  const shifted = new Date(date.getTime() + tzOffsetMs(date.getTime(), tz))
  return shifted.toISOString().slice(0, 16)
}

/**
 * tz 기준으로 "12월 10일 (목) 오후 9:00" 처럼 표시한다.
 * 서버(Node)와 브라우저의 Intl 이 오전/오후를 "AM/PM" 등으로 다르게 내놓는 경우가 있어서 시각 부분은 직접 만든다.
 * opts 에서 month/day/weekday 를 undefined 로 주면 그 부분을 뺀다.
 */
export function formatInTz(
  iso: string | Date,
  tz: string,
  opts: { month?: 'long' | 'numeric'; day?: 'numeric'; weekday?: 'short' } = {},
) {
  const o = { month: 'long' as const, day: 'numeric' as const, weekday: 'short' as const, ...opts }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const hour = Number(get('hour')) % 24
  const weekdayKo: Record<string, string> = { Sun: '일', Mon: '월', Tue: '화', Wed: '수', Thu: '목', Fri: '금', Sat: '토' }

  const out: string[] = []
  if (o.month === 'long') out.push(`${get('month')}월`)
  if (o.month === 'numeric') out.push(`${get('month')}.`)
  if (o.day) out.push(o.month === 'numeric' ? `${get('day')}.` : `${get('day')}일`)
  if (o.weekday) out.push(`(${weekdayKo[get('weekday')]})`)
  out.push(`${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}:${get('minute')}`)
  return out.join(' ')
}

/** "Asia/Seoul" → "Seoul" 같은 짧은 도시 이름 */
export function tzCity(tz: string) {
  return (tz.split('/').pop() ?? tz).replace(/_/g, ' ')
}

export function tzOffsetLabel(tz: string, at: Date = new Date()) {
  const mins = Math.round(tzOffsetMs(at.getTime(), tz) / 60000)
  const sign = mins >= 0 ? '+' : '-'
  const abs = Math.abs(mins)
  return `UTC${sign}${Math.floor(abs / 60)}${abs % 60 ? ':' + String(abs % 60).padStart(2, '0') : ''}`
}

export function isValidTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function relativeTime(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return '방금'
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}일 전`
  return new Date(iso).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })
}
