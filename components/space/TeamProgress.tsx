'use client'

import { useEffect, useState } from 'react'
import { POINT_RULES, UNLOCKS, nextUnlock } from '@/lib/space/unlocks'

/** 팀 포인트와 해금 진행. 지난번 본 뒤로 새로 생긴 물건이 있으면 알려 준다. */
export function TeamProgress({ workspaceId, points }: { workspaceId: string; points: number }) {
  const [fresh, setFresh] = useState<(typeof UNLOCKS)[number][]>([])
  const [showRules, setShowRules] = useState(false)

  useEffect(() => {
    const key = `cupcall:space-seen:${workspaceId}`
    const raw = localStorage.getItem(key)
    const seen = raw === null ? null : Number(raw)
    localStorage.setItem(key, String(points))
    // 처음 들어온 사람에게는 이미 있던 물건을 '새로 생겼다'고 하지 않는다
    if (seen === null || !Number.isFinite(seen)) return
    const news = UNLOCKS.filter((u) => u.points > seen && u.points <= points)
    if (news.length) queueMicrotask(() => setFresh(news))
  }, [workspaceId, points])

  const next = nextUnlock(points)
  const prev = [...UNLOCKS].reverse().find((u) => u.points <= points)?.points ?? 0
  const ratio = next ? (points - prev) / (next.points - prev) : 1

  return (
    <section className="mt-4">
      {fresh.length > 0 && (
        <div role="status" className="px-card mb-3 flex items-start gap-3 bg-cup/20 p-3 text-sm">
          <span className="text-2xl" aria-hidden>
            🎉
          </span>
          <div className="flex-1">
            {fresh.map((u) => (
              <p key={u.id}>
                <b>
                  회의실에 {u.emoji} {u.name}
                  {/[가-힣]$/.test(u.name) && (u.name.charCodeAt(u.name.length - 1) - 0xac00) % 28 ? '이' : '가'} 생겼어요!
                </b>{' '}
                <span className="text-ink-soft">{u.line}</span>
              </p>
            ))}
          </div>
          <button className="text-ink-soft" aria-label="알림 닫기" onClick={() => setFresh([])}>
            ✕
          </button>
        </div>
      )}

      <div className="px-card p-3 text-sm">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <b>팀 포인트 {points}점</b>
          <span className="text-xs text-ink-soft">
            {next ? `다음 ${next.emoji} ${next.name}까지 ${next.points - points}점` : '모든 물건을 모았어요! 🎊'}
          </span>
          <button className="ml-auto text-xs text-ink-soft underline" aria-expanded={showRules} onClick={() => setShowRules(!showRules)}>
            포인트 모으는 법
          </button>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}>
          <div className="h-full rounded-full bg-cup-deep transition-[width]" style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {UNLOCKS.map((u) => {
            const on = points >= u.points
            return (
              <li
                key={u.id}
                title={on ? u.line : `${u.points}점이 되면 생겨요`}
                className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-cup-deep bg-white font-bold' : 'border-dashed border-line text-ink-soft'}`}
              >
                {on ? u.emoji : '🔒'} {u.name} <span className="font-normal text-ink-soft">{u.points}</span>
              </li>
            )
          })}
        </ul>
        {showRules && (
          <p className="mt-3 text-xs text-ink-soft">
            회의를 마치면 +{POINT_RULES.meetingEnded}, 회의록을 저장하면 +{POINT_RULES.minutesSaved}, 안건이 결정되면 +{POINT_RULES.topicDecided}, 안건을 올리면 +
            {POINT_RULES.topicPosted}. 팀 모두가 함께 모아요.
          </p>
        )}
      </div>
    </section>
  )
}
