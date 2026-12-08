'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { StatusTag } from '@/components/workspace/StatusTag'
import type { TopicStatus } from '@/lib/types'

export type AgendaComment = {
  id: string
  kind: 'comment' | 'question'
  body: string
  resolved: boolean
  created_at: string
  author: { nickname: string } | null
}

export type AgendaTopic = {
  id: string
  title: string
  body: string
  category: string
  status: TopicStatus
  comments: AgendaComment[]
}

/**
 * 회의 중 옆에 띄워 두는 안건 패널.
 * 안건을 눌러도 화면이 이동하지 않고 그 자리에서 펼쳐 본문·질문·댓글을 보여 준다.
 */
export function AgendaPanel({ workspaceId, topics, onClose }: { workspaceId: string; topics: AgendaTopic[]; onClose: () => void }) {
  const router = useRouter()
  const [open, setOpen] = useState<Set<string>>(() => new Set(topics[0] ? [topics[0].id] : []))
  const [refreshing, startRefresh] = useTransition()

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <aside className="absolute inset-x-2 bottom-20 top-14 z-10 flex flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-xl md:static md:mr-2 md:w-[22rem] md:shrink-0 lg:w-[26rem]">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <p className="font-display text-lg">오늘의 안건</p>
        <span className="text-xs text-ink-soft">{topics.length}개</span>
        <button
          className="ml-auto rounded-full px-2 py-1 text-xs text-ink-soft hover:bg-mist hover:text-ink"
          disabled={refreshing}
          onClick={() => startRefresh(() => router.refresh())}
          title="새 댓글·질문 불러오기"
        >
          {refreshing ? '불러오는 중…' : '↻ 새로고침'}
        </button>
        <button className="rounded-full px-2 py-1 text-xs text-ink-soft hover:bg-mist hover:text-ink" onClick={onClose}>
          닫기
        </button>
      </div>

      {topics.length === 0 ? (
        <p className="p-4 text-sm text-ink-soft">이 회의에 올린 안건이 없어요. 회의 페이지에서 방장이 안건을 고를 수 있어요.</p>
      ) : (
        <ol className="flex-1 space-y-2 overflow-y-auto p-3">
          {topics.map((t, i) => {
            const expanded = open.has(t.id)
            const questions = t.comments.filter((c) => c.kind === 'question')
            const openQs = questions.filter((c) => !c.resolved).length
            const comments = t.comments.filter((c) => c.kind === 'comment')
            return (
              <li key={t.id} className={`rounded-2xl border ${expanded ? 'border-cup bg-mist/50' : 'border-line'}`}>
                <button className="flex w-full items-center gap-2 p-2.5 text-left" aria-expanded={expanded} onClick={() => toggle(t.id)}>
                  <span className="w-5 shrink-0 text-center text-xs font-semibold text-ink-soft">{i + 1}</span>
                  <StatusTag status={t.status} />
                  <span className={`min-w-0 flex-1 text-sm font-medium ${expanded ? '' : 'truncate'}`}>{t.title}</span>
                  {openQs > 0 && <span className="px-tag shrink-0 bg-leaf">질문 {openQs}</span>}
                  <span aria-hidden className={`shrink-0 text-xs text-ink-soft transition-transform ${expanded ? 'rotate-180' : ''}`}>
                    ▾
                  </span>
                </button>

                {expanded && (
                  <div className="space-y-3 px-3 pb-3 text-sm">
                    {t.body ? (
                      <p className="whitespace-pre-wrap break-words rounded-xl bg-paper p-3 leading-6">{t.body}</p>
                    ) : (
                      <p className="text-xs text-ink-soft">본문이 없어요.</p>
                    )}

                    {questions.length > 0 && (
                      <div>
                        <p className="px-label">질문</p>
                        <ul className="space-y-1.5">
                          {questions.map((c) => (
                            <li key={c.id} className={`rounded-xl p-2.5 ${c.resolved ? 'bg-paper text-ink-soft' : 'bg-leaf/60'}`}>
                              <p className="text-xs text-ink-soft">
                                {c.resolved ? '✓ 해결됨 · ' : '❓ '}
                                {c.author?.nickname ?? '알 수 없음'}
                              </p>
                              <p className={`mt-0.5 whitespace-pre-wrap break-words leading-5 ${c.resolved ? 'line-through' : ''}`}>{c.body}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {comments.length > 0 && (
                      <div>
                        <p className="px-label">댓글</p>
                        <ul className="space-y-1.5">
                          {comments.map((c) => (
                            <li key={c.id} className="rounded-xl bg-paper p-2.5">
                              <p className="text-xs text-ink-soft">{c.author?.nickname ?? '알 수 없음'}</p>
                              <p className="mt-0.5 whitespace-pre-wrap break-words leading-5">{c.body}</p>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <a
                      href={`/w/${workspaceId}/board/${t.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block text-xs font-semibold text-thread hover:underline"
                    >
                      게시판에서 열기 (새 탭) ↗
                    </a>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </aside>
  )
}
