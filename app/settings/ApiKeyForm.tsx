'use client'

import { useActionState, useRef, useTransition } from 'react'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { deleteApiKey, saveApiKey } from './actions'
import type { ActionState } from '@/lib/actions'

export function ApiKeyForm({ hint }: { hint: { key_hint: string; updated_at: string } | null }) {
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData): Promise<ActionState> => {
    const r = await saveApiKey(prev, fd)
    if (r?.ok) formRef.current?.reset()
    return r
  }, null)
  const [removing, startRemove] = useTransition()

  return (
    <section className="px-card mt-6 space-y-4 p-6">
      <div>
        <h2 className="font-display text-xl">회의록 자동 정리 (Claude API)</h2>
        <p className="mt-1 text-sm leading-6 text-ink-soft">
          내가 방장인 회의를 버튼 한 번으로 정리할 때 쓰는 키예요. 키는 암호화해서 저장하고 화면에 다시 보여 주지 않아요. 쓴 만큼 내 Anthropic 계정에
          요금이 나가요. 키가 없어도 &lsquo;Claude에 붙여넣기&rsquo; 방식으로 회의록을 만들 수 있어요.
        </p>
      </div>

      {hint ? (
        <div className="flex items-center gap-3 rounded-2xl bg-mist px-4 py-3 text-sm">
          <span>🔑 등록된 키 <b className="font-mono">sk-ant-{hint.key_hint}</b></span>
          <button
            type="button"
            className="ml-auto text-xs text-thread hover:underline"
            disabled={removing}
            onClick={() => {
              if (confirm('등록된 키를 지울까요?')) startRemove(() => deleteApiKey())
            }}
          >
            {removing ? '지우는 중…' : '지우기'}
          </button>
        </div>
      ) : null}

      <form ref={formRef} action={action} className="space-y-2">
        <label htmlFor="api_key" className="px-label">
          {hint ? '새 키로 바꾸기' : 'API 키'}
        </label>
        <input
          id="api_key"
          name="api_key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          placeholder="sk-ant-…"
          className="px-input font-mono"
          required
        />
        <p className="text-xs text-ink-soft">
          키는{' '}
          <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer" className="underline">
            Claude Console
          </a>
          에서 만들 수 있어요. (claude.ai 구독과는 별도예요)
        </p>
        <FormError message={state?.error} />
        {state?.ok && <p className="text-sm text-cup-deep">✓ {state.message}</p>}
        <SubmitButton pendingText="확인하는 중…">{hint ? '바꾸기' : '등록'}</SubmitButton>
      </form>
    </section>
  )
}
