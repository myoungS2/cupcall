import { createBrowserClient } from '@supabase/ssr'
import { createClient as createPlainClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from './env'

export function createClient() {
  // 탭이 뒤로 가거나 화면이 꺼져도 실시간 연결 확인(heartbeat)이 멈추지 않게 Web Worker 에서 보낸다.
  // 멈추면 서버가 나간 사람으로 처리해 가상 회의실에서 갑자기 사라진다.
  return createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { realtime: { worker: true } })
}

/**
 * 로그인 메일 발송 전용 클라이언트.
 * 기본(PKCE) 방식은 메일을 요청한 브라우저에서 링크를 열어야만 로그인된다.
 * 휴대폰 메일 앱 등 다른 브라우저에서 열어도 되도록 implicit 방식으로 보낸다.
 * 링크는 /auth/confirm 으로 돌아오고, 거기서 세션을 쿠키에 저장한다.
 */
export function createMagicLinkClient() {
  return createPlainClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
