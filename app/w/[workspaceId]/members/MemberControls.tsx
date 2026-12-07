'use client'

import { useActionState, useState, useTransition } from 'react'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { leaveWorkspace, removeMember, renameWorkspace } from '../actions'

export function MemberRowActions({ workspaceId, userId, nickname }: { workspaceId: string; userId: string; nickname: string }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="px-btn px-btn-ghost py-1 text-xs text-thread"
        disabled={pending}
        onClick={() => {
          if (!confirm(`${nickname} 님을 이 공간에서 내보낼까요?`)) return
          start(async () => {
            const r = await removeMember(workspaceId, userId)
            setError(r?.error ?? null)
          })
        }}
      >
        내보내기
      </button>
      {error && <span className="text-xs text-thread">{error}</span>}
    </div>
  )
}

export function LeaveButton({ workspaceId }: { workspaceId: string }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-3 space-y-2">
      <button
        className="px-btn text-thread"
        disabled={pending}
        onClick={() => {
          if (!confirm('이 공간에서 나갈까요? 다시 들어오려면 초대 링크가 필요해요.')) return
          start(async () => {
            const r = await leaveWorkspace(workspaceId)
            setError(r?.error ?? null)
          })
        }}
      >
        공간 나가기
      </button>
      <FormError message={error} />
    </div>
  )
}

export function RenameForm({ workspaceId, name }: { workspaceId: string; name: string }) {
  const [state, action] = useActionState(renameWorkspace.bind(null, workspaceId), null)
  return (
    <form action={action} className="px-card mt-3 flex flex-wrap items-end gap-3 p-4">
      <div className="min-w-48 flex-1">
        <label htmlFor="ws-rename" className="px-label">
          이름
        </label>
        <input id="ws-rename" name="name" defaultValue={name} required maxLength={40} className="px-input" />
      </div>
      <SubmitButton className="px-btn" pendingText="저장 중…">
        이름 바꾸기
      </SubmitButton>
      <div className="basis-full">
        <FormError message={state?.error} />
        {state?.ok && <p className="text-sm font-semibold text-cup-deep">{state.message}</p>}
      </div>
    </form>
  )
}
