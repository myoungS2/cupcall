import Link from 'next/link'
import { Logo } from '@/components/ui/Logo'
import { createClient, getUser } from '@/lib/supabase/server'
import { AcceptButton } from './AcceptButton'

export const metadata = { title: '초대' }

export default async function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params
  const supabase = await createClient()
  const [{ data }, user] = await Promise.all([supabase.rpc('get_invite_info', { p_token: token }), getUser()])
  const info = (data as { workspace_id: string; workspace_name: string; valid: boolean }[] | null)?.[0]

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-12">
      <div className="mb-8">
        <Logo />
      </div>
      <div className="px-card p-6 text-center">
        {!info ? (
          <>
            <h1 className="font-display text-2xl">초대 링크를 찾을 수 없어요</h1>
            <p className="mt-2 text-sm text-ink-soft">주소가 정확한지 확인하거나, 새 링크를 받아 주세요.</p>
          </>
        ) : (
          <>
            <p className="font-semibold text-xs tracking-wide text-thread">초대장이 도착했어요</p>
            <h1 className="mt-2 font-display text-3xl">{info.workspace_name}</h1>
            <p className="mt-2 text-sm text-ink-soft">이 공간에 초대받았어요.</p>
            {!info.valid ? (
              <p className="mt-6 rounded-xl border border-thread bg-thread/10 p-3 text-sm text-thread">
                만료되었거나 사용 횟수를 다 쓴 링크예요. 새 링크를 요청해 주세요.
              </p>
            ) : user ? (
              <AcceptButton token={token} />
            ) : (
              <Link href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`} className="px-btn px-btn-primary mt-6 w-full">
                로그인하고 참여하기
              </Link>
            )}
          </>
        )}
      </div>
    </main>
  )
}
