import 'server-only'
import { buildPushHTTPRequest } from '@pushforge/builder'
import { APP_URL } from '@/lib/app'

export const isPushConfigured = Boolean(process.env.VAPID_PRIVATE_JWK && process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)

export type PushTarget = { endpoint: string; p256dh: string; auth: string }
export type PushPayload = { title: string; body: string; url: string; tag?: string }

/**
 * 여러 기기에 푸시를 보낸다. 푸시 서비스가 '없는 구독'이라고 답한 주소를 돌려준다 (지우라고).
 * 하나가 실패해도 나머지는 보낸다.
 */
export async function sendPush(targets: PushTarget[], payload: PushPayload) {
  const jwk = process.env.VAPID_PRIVATE_JWK
  if (!jwk || targets.length === 0) return { sent: 0, gone: [] as string[] }
  const gone: string[] = []
  let sent = 0
  await Promise.all(
    targets.map(async (t) => {
      try {
        const req = await buildPushHTTPRequest({
          privateJWK: jwk,
          subscription: { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
          message: { payload, adminContact: APP_URL, options: { ttl: 300, urgency: 'high' } },
        })
        const res = await fetch(req.endpoint, { method: 'POST', headers: req.headers, body: req.body })
        if (res.status === 404 || res.status === 410) gone.push(t.endpoint)
        else if (res.ok) sent++
        else console.warn('push failed', res.status)
      } catch (e) {
        console.warn('push error', e instanceof Error ? e.message : e)
      }
    }),
  )
  return { sent, gone }
}
