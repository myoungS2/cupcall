import { redirect } from 'next/navigation'
import { Logo } from '@/components/ui/Logo'
import { getUser } from '@/lib/supabase/server'
import { safeNext } from '@/lib/actions'
import { LoginForm } from './LoginForm'

export const metadata = { title: '로그인' }

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const sp = await searchParams
  const next = safeNext(typeof sp.next === 'string' ? sp.next : null)
  const error = typeof sp.error === 'string' ? sp.error : null
  if (await getUser()) redirect(next)

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <div className="px-card p-6">
        <h1 className="font-display text-2xl">들어가기</h1>
        <p className="mt-1 text-sm text-ink-soft">비밀번호 없이, 이메일로 받은 링크나 코드로 들어와요.</p>
        <LoginForm next={next} initialError={error} />
      </div>
    </main>
  )
}
