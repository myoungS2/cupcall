import Link from 'next/link'
import { Logo } from '@/components/ui/Logo'
import { getMyProfile } from '@/lib/supabase/server'

export async function AppHeader({ children }: { children?: React.ReactNode }) {
  const me = await getMyProfile()
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
        <Logo />
        <div className="min-w-0 flex-1">{children}</div>
        {me && (
          <div className="flex items-center gap-1">
            <Link href="/settings" className="px-btn px-btn-ghost max-w-[10rem] truncate" title="내 설정">
              <span aria-hidden className="inline-block size-2.5 rounded-full bg-cup" />
              {me.nickname}
            </Link>
            <form action="/auth/signout" method="post">
              <button className="px-btn px-btn-ghost text-ink-soft">나가기</button>
            </form>
          </div>
        )}
      </div>
    </header>
  )
}
