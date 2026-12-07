import { getMembers, getWorkspaceContext } from '@/lib/workspace'
import { formatInTz, tzCity } from '@/lib/time'
import type { Invite } from '@/lib/types'
import { InvitePanel } from './InvitePanel'
import { MemberRowActions, LeaveButton, RenameForm } from './MemberControls'

export const metadata = { title: '멤버' }

export default async function MembersPage({ params }: PageProps<'/w/[workspaceId]/members'>) {
  const { workspaceId } = await params
  const { supabase, user, role, workspace } = await getWorkspaceContext(workspaceId)
  const members = await getMembers(workspaceId)
  const isOwner = role === 'owner'
  const invites = isOwner
    ? (((await supabase.from('workspace_invites').select('*').eq('workspace_id', workspaceId).order('created_at', { ascending: false })).data ??
        []) as Invite[])
    : []
  const now = new Date()

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl">멤버</h1>
      <p className="mt-1 text-sm text-ink-soft">{members.length}명 · 지금 각자의 현지 시각</p>

      <ul className="px-card mt-6 divide-y divide-line">
        {members.map((m) => (
          <li key={m.user_id} className="flex flex-wrap items-center gap-3 p-4">
            <span aria-hidden className="grid size-9 place-items-center rounded-xl border border-line bg-leaf font-display text-lg">
              {m.profile.nickname.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <b className="truncate">{m.profile.nickname}</b>
                {m.role === 'owner' && <span className="px-tag bg-leaf">소유자</span>}
                {m.user_id === user.id && <span className="text-xs text-ink-soft">(나)</span>}
              </div>
              <div className="text-xs text-ink-soft">
                {tzCity(m.profile.timezone)} · 지금 {formatInTz(now, m.profile.timezone, { month: undefined, day: undefined })}
              </div>
            </div>
            {isOwner && m.role !== 'owner' && <MemberRowActions workspaceId={workspaceId} userId={m.user_id} nickname={m.profile.nickname} />}
          </li>
        ))}
      </ul>

      {isOwner ? (
        <>
          <InvitePanel
            workspaceId={workspaceId}
            invites={invites.map((i) => ({ ...i, expired: new Date(i.expires_at) <= now || i.remaining_uses === 0 }))}
          />
          <section className="mt-10">
            <h2 className="font-display text-xl">공간 설정</h2>
            <RenameForm workspaceId={workspaceId} name={workspace.name} />
          </section>
        </>
      ) : (
        <section className="mt-10">
          <p className="text-sm text-ink-soft">새 멤버 초대는 공간 소유자가 할 수 있어요.</p>
          <LeaveButton workspaceId={workspaceId} />
        </section>
      )}
    </div>
  )
}
