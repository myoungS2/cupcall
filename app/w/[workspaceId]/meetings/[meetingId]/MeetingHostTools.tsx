'use client'

import { useState, useTransition } from 'react'
import { FormError } from '@/components/ui/FormError'
import { StatusTag } from '@/components/workspace/StatusTag'
import type { Topic } from '@/lib/types'
import { cancelMeeting, deleteMeeting, setMeetingTopics } from '../../actions'

export function MeetingHostTools({
  workspaceId,
  meetingId,
  selected,
  candidates,
}: {
  workspaceId: string
  meetingId: string
  selected: string[]
  candidates: Pick<Topic, 'id' | 'title' | 'category' | 'status'>[]
}) {
  const [editing, setEditing] = useState(false)
  // 이미 올린 순서를 유지하고, 새로 체크한 안건은 뒤에 붙인다
  const [picked, setPicked] = useState<string[]>(selected)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const run = (fn: () => Promise<{ error?: string } | null | undefined>, after?: () => void) =>
    start(async () => {
      setError(null)
      const r = await fn()
      if (r?.error) setError(r.error)
      else after?.()
    })

  return (
    <section className="mt-8 rounded-xl border border-dashed border-line p-4">
      <p className="px-label">방장·소유자 도구</p>
      {editing ? (
        <div className="space-y-3">
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {candidates.map((t) => {
              const on = picked.includes(t.id)
              return (
                <li key={t.id}>
                  <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-2 py-1.5 ${on ? 'border-line bg-leaf/25' : 'border-transparent hover:border-line'}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => setPicked((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                      className="size-4 accent-thread"
                    />
                    {on && <span className="w-5 font-semibold text-xs">{picked.indexOf(t.id) + 1}</span>}
                    <StatusTag status={t.status} />
                    <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                  </label>
                </li>
              )
            })}
          </ul>
          <div className="flex gap-2">
            <button className="px-btn px-btn-primary" disabled={pending} onClick={() => run(() => setMeetingTopics(meetingId, picked), () => setEditing(false))}>
              안건 저장
            </button>
            <button className="px-btn px-btn-ghost" onClick={() => { setPicked(selected); setEditing(false) }}>
              취소
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button className="px-btn" onClick={() => setEditing(true)}>
            안건 고르기
          </button>
          <button
            className="px-btn"
            disabled={pending}
            onClick={() => confirm('회의를 취소할까요? 기록은 남아요.') && run(() => cancelMeeting(meetingId))}
          >
            회의 취소
          </button>
          <button
            className="px-btn px-btn-ghost text-thread"
            disabled={pending}
            onClick={() => confirm('회의를 완전히 지울까요? 되돌릴 수 없어요.') && run(() => deleteMeeting(workspaceId, meetingId))}
          >
            삭제
          </button>
        </div>
      )}
      <div className="mt-3">
        <FormError message={error} />
      </div>
    </section>
  )
}
