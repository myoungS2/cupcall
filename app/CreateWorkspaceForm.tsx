'use client'

import { useActionState } from 'react'
import { createWorkspace } from './actions'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'

export function CreateWorkspaceForm() {
  const [state, action] = useActionState(createWorkspace, null)
  return (
    <form action={action} className="px-card mt-3 space-y-3 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="ws-name" className="px-label">
            이름
          </label>
          <input id="ws-name" name="name" required maxLength={40} className="px-input" placeholder="예: PlanninGo 팀" />
        </div>
        <SubmitButton pendingText="만드는 중…">만들기</SubmitButton>
      </div>
      <FormError message={state?.error} />
    </form>
  )
}
