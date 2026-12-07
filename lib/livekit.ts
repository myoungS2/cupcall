import 'server-only'
import { AccessToken } from 'livekit-server-sdk'

const URL = process.env.LIVEKIT_URL
const KEY = process.env.LIVEKIT_API_KEY
const SECRET = process.env.LIVEKIT_API_SECRET

export const isLivekitConfigured = Boolean(URL && KEY && SECRET)

/** 공간·회의 id 를 모두 넣어 다른 공간의 통화와 절대 섞이지 않게 한다. */
export function roomName(workspaceId: string, meetingId: string) {
  return `ws_${workspaceId}_m_${meetingId}`
}

export async function createJoinToken(opts: { room: string; identity: string; name: string }) {
  if (!URL || !KEY || !SECRET) throw new Error('LiveKit 환경 변수가 없어요')
  const at = new AccessToken(KEY, SECRET, { identity: opts.identity, name: opts.name, ttl: '4h' })
  at.addGrant({ room: opts.room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true })
  return { token: await at.toJwt(), url: URL }
}

/** 방을 닫아 남아 있던 사람까지 모두 내보낸다. 방이 이미 없으면 조용히 넘어간다. */
export async function closeRoom(room: string) {
  if (!URL || !KEY || !SECRET) return
  const { RoomServiceClient } = await import('livekit-server-sdk')
  const client = new RoomServiceClient(URL.replace(/^ws/, 'http'), KEY, SECRET)
  await client.deleteRoom(room).catch(() => {})
}
