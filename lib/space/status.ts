/** 가상 회의실에서 보이는 내 상태. 접속해 있는 동안만 보이고, 마지막 선택은 이 브라우저에 기억한다. */
export const STATUSES = [
  { id: 'none', emoji: '', label: '상태 없음' },
  { id: 'working', emoji: '💻', label: '작업 중' },
  { id: 'break', emoji: '☕', label: '쉬는 중' },
  { id: 'meeting', emoji: '🗣️', label: '회의 중' },
  { id: 'focus', emoji: '🎧', label: '집중 중' },
  { id: 'away', emoji: '💤', label: '자리 비움' },
] as const

export type StatusId = (typeof STATUSES)[number]['id']

export const toStatus = (raw: unknown): StatusId => (STATUSES.some((s) => s.id === raw) ? (raw as StatusId) : 'none')
export const statusOf = (id: StatusId) => STATUSES.find((s) => s.id === id) ?? STATUSES[0]
/** 이름 앞에 붙일 표시 (상태 없음이면 이름만) */
export const withStatus = (nickname: string, id: StatusId) => (id === 'none' ? nickname : `${statusOf(id).emoji} ${nickname}`)
