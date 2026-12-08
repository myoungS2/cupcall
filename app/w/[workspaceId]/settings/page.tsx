import { getWorkspaceContext } from '@/lib/workspace'
import { DeleteWorkspaceForm, LeaveButton, RenameForm } from '../members/MemberControls'

export default async function WorkspaceSettingsPage({ params }: PageProps<'/w/[workspaceId]/settings'>) {
  const { workspaceId } = await params
  const { workspace, role } = await getWorkspaceContext(workspaceId)

  if (role !== 'owner') {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-3xl">공간 설정</h1>
        <p className="mt-2 text-sm text-ink-soft">이름 변경과 삭제는 공간 소유자가 할 수 있어요.</p>
        <section className="mt-8">
          <h2 className="font-display text-xl">공간 나가기</h2>
          <LeaveButton workspaceId={workspaceId} />
        </section>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl">공간 설정</h1>
      <section className="mt-8">
        <h2 className="font-display text-xl">이름 바꾸기</h2>
        <RenameForm workspaceId={workspaceId} name={workspace.name} />
      </section>
      <section className="mt-10">
        <h2 className="font-display text-xl text-thread">공간 삭제</h2>
        <DeleteWorkspaceForm workspaceId={workspaceId} name={workspace.name} />
      </section>
    </div>
  )
}
