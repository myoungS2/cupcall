'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { safeNext } from '@/lib/actions'
import { Logo } from '@/components/ui/Logo'

/** 성공하면 이동하고 null, 실패하면 보여 줄 문장을 돌려준다 */
async function finishSignIn(): Promise<string | null> {
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const query = new URLSearchParams(window.location.search)
  const next = safeNext(query.get('next'))
  // 토큰이 주소창·방문 기록에 남지 않게 바로 지운다
  window.history.replaceState(null, '', window.location.pathname + window.location.search)

  const accessToken = hash.get('access_token')
  const refreshToken = hash.get('refresh_token')
  if (!accessToken || !refreshToken) {
    const code = hash.get('error_code') ?? query.get('error_code')
    return code === 'otp_expired' ? '이미 사용했거나 만료된 링크예요.' : '로그인 링크가 올바르지 않아요.'
  }

  const { error } = await createClient().auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
  if (error) return '로그인을 마무리하지 못했어요.'
  window.location.replace(next) // 전체 새로고침으로 서버가 새 쿠키를 읽게 한다
  return null
}

// 메일 링크 도착 지점. 토큰은 주소의 # 뒤에 있어서 서버로 전달되지 않으므로 브라우저에서 처리한다.
export default function ConfirmPage() {
  const [error, setError] = useState<string | null>(null)

  const started = useRef(false)

  useEffect(() => {
    // 개발 모드에서 effect 가 두 번 돌아도 토큰 처리는 한 번만
    if (started.current) return
    started.current = true
    finishSignIn().then((message) => {
      if (message) setError(message)
    })
  }, [])

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <div className="px-card p-6 text-center">
        {error ? (
          <>
            <h1 className="font-display text-2xl">{error}</h1>
            <p className="mt-2 text-sm text-ink-soft">로그인 메일을 다시 받아 주세요. 링크는 한 번만 쓸 수 있어요.</p>
            <Link href="/login" className="px-btn px-btn-primary mt-6 w-full">
              다시 받기
            </Link>
          </>
        ) : (
          <p className="text-sm text-ink-soft" role="status">
            실을 잇는 중이에요…
          </p>
        )}
      </div>
    </main>
  )
}
