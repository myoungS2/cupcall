import { randomInt } from 'node:crypto'
import { notFound } from 'next/navigation'
import { createJoinToken, isLivekitConfigured, roomName } from '@/lib/livekit'
import { GuestRoom } from './GuestRoom'

/**
 * 개발 전용: 로그인 없이 시험용 손님으로 회의에 들어간다.
 * /dev/guest?ws=<workspaceId>&m=<meetingId>
 * 배포(production)에서는 항상 404.
 */
export default async function GuestPage({ searchParams }: PageProps<'/dev/guest'>) {
  if (process.env.NODE_ENV !== 'development' || !isLivekitConfigured) notFound()
  const { ws, m } = await searchParams
  const uuid = /^[0-9a-f-]{36}$/i
  if (typeof ws !== 'string' || typeof m !== 'string' || !uuid.test(ws) || !uuid.test(m)) notFound()

  const n = randomInt(100, 1000)
  const { token, url } = await createJoinToken({ room: roomName(ws, m), identity: `guest-${n}`, name: `손님 ${n}` })
  return <GuestRoom token={token} url={url} />
}
