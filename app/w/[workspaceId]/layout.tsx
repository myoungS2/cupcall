import { AppHeader } from '@/components/layout/AppHeader'
import { WorkspaceNav } from '@/components/workspace/WorkspaceNav'
import { WorkspaceSwitcher } from '@/components/workspace/WorkspaceSwitcher'
import { TimezoneNudge } from '@/components/workspace/TimezoneNudge'
import { getWorkspaceContext } from '@/lib/workspace'
import { getMyProfile } from '@/lib/supabase/server'
import { LobbyProvider } from '@/components/space/Lobby'

export default async function WorkspaceLayout({ children, params }: LayoutProps<'/w/[workspaceId]'>) {
  const { workspaceId } = await params
  const { workspace, user, supabase } = await getWorkspaceContext(workspaceId)
  const [{ data: rows }, me] = await Promise.all([
    supabase.from('workspace_members').select('workspace:workspaces(id, name)').eq('user_id', user.id).order('joined_at'),
    getMyProfile(),
  ])
  const spaces = ((rows ?? []) as unknown as { workspace: { id: string; name: string } | null }[])
    .map((r) => r.workspace)
    .filter((w): w is { id: string; name: string } => Boolean(w))

  return (
    <>
      <AppHeader>
        <WorkspaceSwitcher current={workspace} spaces={spaces} />
      </AppHeader>
      <WorkspaceNav workspaceId={workspaceId} />
      {me && <TimezoneNudge profileTz={me.timezone} />}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <LobbyProvider workspaceId={workspaceId} me={{ id: user.id, nickname: me?.nickname ?? '팀원' }}>
          {children}
        </LobbyProvider>
      </main>
    </>
  )
}
