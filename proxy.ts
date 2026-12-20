import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isSupabaseConfigured, SUPABASE_KEY, SUPABASE_URL } from '@/lib/supabase/env'

// 로그인 없이 볼 수 있는 경로
const PUBLIC_PREFIXES = ['/login', '/auth', '/invite', '/setup']
// 개발 중 혼자 여러 명 통화를 시험하는 손님 입장 페이지 (배포 환경에서는 페이지 자체가 404)
if (process.env.NODE_ENV === 'development') PUBLIC_PREFIXES.push('/dev')

export async function proxy(request: NextRequest) {
  if (!isSupabaseConfigured) {
    if (request.nextUrl.pathname.startsWith('/setup')) return NextResponse.next()
    return NextResponse.redirect(new URL('/setup', request.url))
  }

  let response = NextResponse.next({ request })

  // 세션 쿠키 갱신 (Supabase SSR 권장 패턴)
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v))
      },
    },
  })

  const { data } = await supabase.auth.getClaims()
  const loggedIn = Boolean(data?.claims?.sub)
  const path = request.nextUrl.pathname

  if (!loggedIn && path !== '/' && !PUBLIC_PREFIXES.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`
    return NextResponse.redirect(url)
  }

  return response
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|json)$).*)'],
}
