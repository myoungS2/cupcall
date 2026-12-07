'use client'

import { useActionState, useState, useSyncExternalStore, useTransition } from 'react'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import type { Invite } from '@/lib/types'
import { createInvite, deleteInvite } from '../actions'

export function InvitePanel({ workspaceId, invites }: { workspaceId: string; invites: (Invite & { expired: boolean })[] }) {
  const [state, action] = useActionState(createInvite.bind(null, workspaceId), null)
  const origin = useSyncExternalStore(() => () => {}, () => location.origin, () => '')
  const [copied, setCopied] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <section className="mt-10">
      <h2 className="font-display text-xl">초대 링크</h2>
      <p className="mt-1 text-sm text-ink-soft">링크를 받은 사람은 로그인한 뒤 이 공간에 들어올 수 있어요.</p>

      <form action={action} className="px-card mt-3 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label htmlFor="days" className="px-label">
            만료
          </label>
          <select id="days" name="days" defaultValue="7" className="px-input">
            <option value="1">1일 뒤</option>
            <option value="3">3일 뒤</option>
            <option value="7">7일 뒤</option>
            <option value="30">30일 뒤</option>
          </select>
        </div>
        <div>
          <label htmlFor="uses" className="px-label">
            사용 인원
          </label>
          <select id="uses" name="uses" defaultValue="1" className="px-input">
            <option value="1">1명</option>
            <option value="5">5명</option>
            <option value="20">20명</option>
            <option value="unlimited">제한 없음</option>
          </select>
        </div>
        <SubmitButton pendingText="만드는 중…">링크 만들기</SubmitButton>
        <div className="basis-full">
          <FormError message={state?.error} />
        </div>
      </form>

      {invites.length > 0 && (
        <ul className="mt-4 space-y-2">
          {invites.map((inv) => {
            const url = `${origin}/invite/${inv.token}`
            const expired = inv.expired
            return (
              <li key={inv.id} className={`flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3 ${expired ? 'opacity-50' : ''}`}>
                <code className="min-w-0 flex-1 truncate text-xs">{url}</code>
                <span className="text-xs text-ink-soft">
                  {expired
                    ? '만료됨'
                    : `${new Date(inv.expires_at).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' })}까지 · ${
                        inv.remaining_uses === null ? '제한 없음' : `${inv.remaining_uses}명 남음`
                      }`}
                </span>
                {!expired && (
                  <button
                    className="px-btn py-1 text-xs"
                    onClick={async () => {
                      await navigator.clipboard.writeText(url)
                      setCopied(inv.id)
                      setTimeout(() => setCopied(null), 1500)
                    }}
                  >
                    {copied === inv.id ? '복사됨!' : '복사'}
                  </button>
                )}
                <button className="px-btn px-btn-ghost py-1 text-xs text-ink-soft" disabled={pending} onClick={() => start(() => deleteInvite(inv.id))}>
                  지우기
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
