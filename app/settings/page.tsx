import { AppHeader } from '@/components/layout/AppHeader'
import { getMyProfile, requireUser } from '@/lib/supabase/server'
import { ProfileForm } from './ProfileForm'

export const metadata = { title: '내 설정' }

export default async function SettingsPage() {
  const user = await requireUser('/settings')
  const me = await getMyProfile()
  return (
    <>
      <AppHeader />
      <main className="mx-auto w-full max-w-xl px-4 py-10">
        <h1 className="font-display text-3xl">내 설정</h1>
        <p className="mt-1 text-sm text-ink-soft">{user.email}</p>
        {me && <ProfileForm nickname={me.nickname} timezone={me.timezone} />}
      </main>
    </>
  )
}
