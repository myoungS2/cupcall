import { redirect } from 'next/navigation'
import { Logo } from '@/components/ui/Logo'
import { isSupabaseConfigured } from '@/lib/supabase/env'

export const metadata = { title: '처음 설정' }

export default function SetupPage() {
  if (isSupabaseConfigured) redirect('/')
  return (
    <main className="mx-auto w-full max-w-xl px-5 py-12">
      <Logo />
      <div className="px-card mt-8 space-y-4 p-6">
        <h1 className="font-display text-2xl">처음 한 번만 설정이 필요해요</h1>
        <ol className="list-decimal space-y-3 pl-5 text-sm leading-6">
          <li>
            <a className="font-semibold underline" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
              Supabase
            </a>
            에서 새 프로젝트를 만들어요 (무료).
          </li>
          <li>
            SQL Editor 에 <code className="bg-mist px-1">supabase/migrations/0001_workspaces_board.sql</code> 내용을 붙여 넣고 실행해요.
          </li>
          <li>
            같은 곳에서 내 이메일을 관리자로 등록해요:
            <pre className="mt-1 overflow-x-auto rounded-xl border border-line bg-ink p-2 text-xs text-paper">
              insert into public.app_admins(email) values (&apos;내이메일@example.com&apos;);
            </pre>
          </li>
          <li>
            <code className="bg-mist px-1">.env.example</code> 을 <code className="bg-mist px-1">.env.local</code> 로 복사하고 URL 과 publishable key 를 채운 뒤 서버를 다시 켜요.
          </li>
        </ol>
        <p className="text-xs text-ink-soft">자세한 순서는 README 에 있어요.</p>
      </div>
    </main>
  )
}
