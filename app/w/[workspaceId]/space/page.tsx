import { getWorkspaceContext } from '@/lib/workspace'
import { getMyProfile } from '@/lib/supabase/server'
import { formatInTz } from '@/lib/time'
import { RealtimeRefresh } from '@/components/workspace/RealtimeRefresh'
import { SpaceRoom, type LobbyMeeting } from '@/components/space/SpaceRoom'
import type { Meeting } from '@/lib/types'

export const metadata = { title: '가상 회의실' }

/** 요청 시점 (서버에서 한 번 렌더하므로 안전) */
function requestTime() {
  return new Date().getTime()
}

export default async function SpacePage({ params }: PageProps<'/w/[workspaceId]/space'>) {
  const { workspaceId } = await params
  const { supabase, user } = await getWorkspaceContext(workspaceId)
  const [{ data }, me] = await Promise.all([
    supabase
      .from('meetings')
      .select('id, title, status, scheduled_at, duration_minutes')
      .eq('workspace_id', workspaceId)
      .in('status', ['live', 'scheduled'])
      .order('scheduled_at', { ascending: true, nullsFirst: false })
      .limit(50),
    getMyProfile(),
  ])

  // 테이블에 띄울 회의: 진행 중인 회의가 먼저, 없으면 아직 안 끝난 가장 가까운 예정 회의
  type Row = Pick<Meeting, 'id' | 'title' | 'status' | 'scheduled_at' | 'duration_minutes'>
  const rows = (data ?? []) as Row[]
  const now = requestTime()
  const next =
    rows.find((m) => m.status === 'live') ??
    rows.find((m) => !m.scheduled_at || new Date(m.scheduled_at).getTime() + m.duration_minutes * 60_000 > now)
  const meeting: LobbyMeeting | null = next
    ? {
        id: next.id,
        title: next.title,
        status: next.status === 'live' ? 'live' : 'scheduled',
        when: next.scheduled_at ? formatInTz(next.scheduled_at, me?.timezone ?? 'Asia/Seoul') : null,
      }
    : null

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl">가상 회의실</h1>
      <p className="mt-1 mb-5 text-sm text-ink-soft">회의 전에 모이는 로비예요. 테이블에 앉으면 영상 회의로 이어져요.</p>
      <RealtimeRefresh workspaceId={workspaceId} tables={['meetings']} />
      <SpaceRoom workspaceId={workspaceId} me={{ id: user.id, nickname: me?.nickname ?? '나' }} meeting={meeting} />
    </div>
  )
}
