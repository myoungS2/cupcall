'use client'

import { useActionState, useMemo, useRef, useSyncExternalStore } from 'react'
import { updateProfile } from '@/app/actions'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { tzOffsetLabel } from '@/lib/time'

export function ProfileForm({ nickname, timezone }: { nickname: string; timezone: string }) {
  const [state, action] = useActionState(updateProfile, null)
  const zones = useMemo(() => Intl.supportedValuesOf('timeZone'), [])
  // 서버에서는 알 수 없으므로 브라우저에서만 읽는다
  const browserTz = useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  )
  const selectRef = useRef<HTMLSelectElement>(null)

  return (
    <form action={action} className="px-card mt-6 space-y-5 p-6">
      <div>
        <label htmlFor="nickname" className="px-label">
          닉네임
        </label>
        <input id="nickname" name="nickname" defaultValue={nickname} required maxLength={30} className="px-input" />
      </div>
      <div>
        <label htmlFor="timezone" className="px-label">
          시간대
        </label>
        <select ref={selectRef} id="timezone" name="timezone" defaultValue={timezone} className="px-input">
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, ' ')} ({tzOffsetLabel(z)})
            </option>
          ))}
        </select>
        {browserTz && (
          <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
            <span>
              회의 시간이 이 시간대로 보여요. 이 기기는 <b>{browserTz}</b> 이에요.
            </span>
            {browserTz !== timezone && (
              <button
                type="button"
                className="underline hover:text-thread"
                onClick={() => {
                  if (selectRef.current) selectRef.current.value = browserTz
                }}
              >
                이 기기 시간대로 바꾸기
              </button>
            )}
          </p>
        )}
      </div>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-sm font-semibold text-cup-deep">{state.message}</p>}
      <SubmitButton pendingText="저장 중…">저장</SubmitButton>
    </form>
  )
}
