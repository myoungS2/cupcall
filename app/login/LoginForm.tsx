'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient, createMagicLinkClient } from '@/lib/supabase/client'
import { FormError } from '@/components/ui/FormError'

export function LoginForm({ next, initialError }: { next: string; initialError: string | null }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(
    initialError ? '로그인 링크가 만료되었거나 이미 사용됐어요. 메일을 다시 받아 주세요.' : null,
  )

  async function sendLink(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await createMagicLinkClient().auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: `${location.origin}/auth/confirm?next=${encodeURIComponent(next)}`,
      },
    })
    setBusy(false)
    if (error) {
      setError(
        error.status === 429
          ? '메일을 너무 자주 보냈어요. 1분쯤 뒤에 다시 시도해 주세요.'
          : '메일을 보내지 못했어요. 주소를 확인해 주세요.',
      )
      return
    }
    setSent(true)
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const supabase = createClient()
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: 'email',
    })
    setBusy(false)
    if (error) {
      setError('코드가 맞지 않거나 만료됐어요.')
      return
    }
    router.replace(next)
    router.refresh()
  }

  if (!sent) {
    return (
      <form onSubmit={sendLink} className="mt-6 space-y-4">
        <div>
          <label htmlFor="email" className="px-label">
            이메일
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className="px-input"
            placeholder="me@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <FormError message={error} />
        <button className="px-btn px-btn-primary w-full" disabled={busy}>
          {busy ? '보내는 중…' : '로그인 메일 받기'}
        </button>
      </form>
    )
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="rounded-xl border border-line bg-leaf/30 p-3 text-sm">
        <b>{email}</b> 로 메일을 보냈어요. 메일의 버튼을 누르거나, 메일에 적힌 숫자 코드를 아래에 입력하세요.
      </div>
      <form onSubmit={verifyCode} className="space-y-3">
        <div>
          <label htmlFor="code" className="px-label">
            메일로 받은 코드
          </label>
          <input
            id="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,10}"
            required
            className="px-input text-center text-xl font-semibold tracking-[0.3em] placeholder:text-base placeholder:font-normal placeholder:tracking-normal"
            placeholder="메일의 숫자 코드"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </div>
        <FormError message={error} />
        <button className="px-btn px-btn-primary w-full" disabled={busy || code.length < 6}>
          {busy ? '확인 중…' : '코드로 들어가기'}
        </button>
      </form>
      <button
        type="button"
        className="px-btn px-btn-ghost w-full text-ink-soft"
        onClick={() => {
          setSent(false)
          setCode('')
        }}
      >
        다른 이메일로 받기
      </button>
    </div>
  )
}
