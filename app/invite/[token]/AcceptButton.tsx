'use client'

import { useActionState } from 'react'
import { acceptInvite } from '@/app/actions'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'

export function AcceptButton({ token }: { token: string }) {
  const [state, action] = useActionState(() => acceptInvite(token), null)
  return (
    <form action={action} className="mt-6 space-y-3">
      <SubmitButton className="px-btn px-btn-primary w-full" pendingText="들어가는 중…">
        참여하기
      </SubmitButton>
      <FormError message={state?.error} />
    </form>
  )
}
