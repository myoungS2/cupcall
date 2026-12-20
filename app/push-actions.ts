'use server'

import { createClient, requireUser } from '@/lib/supabase/server'
import { isPushConfigured, sendPush, type PushTarget } from '@/lib/push'

/** 이 기기의 푸시 구독을 내 계정에 저장한다 */
export async function savePushSubscription(sub: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }) {
  await requireUser()
  const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint : ''
  const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh : ''
  const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth : ''
  if (!endpoint.startsWith('https://') || !p256dh || !auth) return { error: '알림 구독 정보가 올바르지 않아요.' }
  const supabase = await createClient()
  const { error } = await supabase.rpc('save_push_subscription', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth })
  if (error) return { error: '알림 설정을 저장하지 못했어요.' }
  return { ok: true }
}

/** 이 기기의 푸시 구독을 지운다 */
export async function deletePushSubscription(endpoint: string) {
  await requireUser()
  const supabase = await createClient()
  await supabase.from('push_subscriptions').delete().eq('endpoint', String(endpoint))
  return { ok: true }
}

/** 내 기기들로 시험 알림을 보낸다 (알림이 잘 오는지 확인용) */
export async function sendTestPush() {
  await requireUser()
  if (!isPushConfigured) return { error: '서버에 알림 키가 아직 설정되지 않았어요.' }
  const supabase = await createClient()
  const { data } = await supabase.from('push_subscriptions').select('endpoint, p256dh, auth')
  const { sent, gone } = await sendPush((data ?? []) as PushTarget[], {
    title: '컵콜',
    body: '🔔 알림이 잘 와요! 팀원이 부르면 이렇게 알려 드려요.',
    url: '/',
    tag: 'test',
  })
  if (gone.length) await supabase.from('push_subscriptions').delete().in('endpoint', gone)
  if (!sent) return { error: '보낼 수 있는 기기가 없어요. 알림을 다시 켜 주세요.' }
  return { ok: true, sent }
}
