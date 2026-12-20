/** 팀이 회의를 할수록 쌓이는 포인트와, 포인트로 회의실에 생기는 물건 */

export type UnlockId = 'coffee' | 'projector' | 'bookshelf' | 'garland' | 'cat' | 'trophy'

export const UNLOCKS: { id: UnlockId; points: number; name: string; emoji: string; line: string }[] = [
  { id: 'coffee', points: 20, name: '커피 머신', emoji: '☕', line: '회의 전에 한 잔씩 할 수 있어요.' },
  { id: 'projector', points: 50, name: '빔프로젝터', emoji: '📽️', line: '이제 벽에 화면을 띄울 수 있어요.' },
  { id: 'bookshelf', points: 90, name: '책장', emoji: '📚', line: '그동안의 회의록이 꽂혀 있어요.' },
  { id: 'garland', points: 140, name: '전구 장식', emoji: '💡', line: '회의실이 반짝반짝해졌어요.' },
  { id: 'cat', points: 200, name: '사무실 고양이', emoji: '🐈', line: '소파에 고양이가 자리를 잡았어요.' },
  { id: 'trophy', points: 300, name: '황금 실전화 트로피', emoji: '🏆', line: '여기까지 온 팀은 흔치 않아요!' },
]

/** 무엇을 하면 몇 점인지 */
export const POINT_RULES = {
  meetingEnded: 10,
  minutesSaved: 5,
  topicDecided: 3,
  topicPosted: 1,
} as const

export type TeamActivity = { meetingsEnded: number; minutesSaved: number; topicsDecided: number; topicsPosted: number }

export function teamPoints(a: TeamActivity) {
  return (
    a.meetingsEnded * POINT_RULES.meetingEnded +
    a.minutesSaved * POINT_RULES.minutesSaved +
    a.topicsDecided * POINT_RULES.topicDecided +
    a.topicsPosted * POINT_RULES.topicPosted
  )
}

export const unlockedAt = (points: number) => UNLOCKS.filter((u) => points >= u.points).map((u) => u.id)
export const nextUnlock = (points: number) => UNLOCKS.find((u) => points < u.points) ?? null
