import { z } from 'zod'
import { createClient, getMyProfile, getUser } from '@/lib/supabase/server'
import { createJoinToken, isLivekitConfigured, roomName } from '@/lib/livekit'

const Body = z.object({ meetingId: z.uuid() })

/**
 * 회의 접속 토큰 발급.
 * 회의 조회는 RLS 를 거치므로, 그 공간 멤버가 아니면 회의가 보이지 않아 404 가 된다.
 */
export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return Response.json({ error: '로그인이 필요해요.' }, { status: 401 })
  if (!isLivekitConfigured) return Response.json({ error: '영상 서버가 아직 연결되지 않았어요.' }, { status: 503 })

  const parsed = Body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: '잘못된 요청이에요.' }, { status: 400 })

  const supabase = await createClient()
  const { data: meeting } = await supabase
    .from('meetings')
    .select('id, workspace_id, status')
    .eq('id', parsed.data.meetingId)
    .maybeSingle()
  if (!meeting) return Response.json({ error: '회의를 찾을 수 없어요.' }, { status: 404 })
  if (meeting.status === 'cancelled' || meeting.status === 'ended') {
    return Response.json({ error: '이미 끝났거나 취소된 회의예요.' }, { status: 409 })
  }

  const profile = await getMyProfile()
  const { token, url } = await createJoinToken({
    room: roomName(meeting.workspace_id, meeting.id),
    identity: user.id,
    name: profile?.nickname || user.email.split('@')[0],
  })
  return Response.json({ token, url }, { headers: { 'Cache-Control': 'no-store' } })
}
