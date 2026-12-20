'use server'

import { createClient, getMyProfile, requireUser } from '@/lib/supabase/server'
import { sendPush, type PushTarget } from '@/lib/push'
import { toLook, type Look } from '@/lib/space/look'

/** 내 캐릭터 차림을 프로필에 저장한다 */
export async function saveLook(look: Look) {
  const user = await requireUser()
  // 정해진 선택지 밖의 값은 기본값으로 바뀐다
  const clean = toLook(look, user.id)
  const supabase = await createClient()
  const { error } = await supabase.from('profiles').update({ avatar: clean }).eq('id', user.id)
  if (error) return { error: '저장하지 못했어요.' }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * 팀원 부르기: 앱을 켜 두지 않은 팀원 기기에 푸시 알림을 보낸다.
 * except: 지금 컵콜을 켜 두고 있어 화면 안 알림을 이미 받는 사람들
 */
export async function callTeamByPush(workspaceId: string, except: string[]) {
  await requireUser()
  if (!UUID.test(workspaceId)) return { error: '잘못된 공간이에요.' }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('space_call_targets', {
    ws: workspaceId,
    except_ids: except.filter((id) => UUID.test(id)).slice(0, 200),
  })
  if (error) return { error: error.message.includes('too soon') ? '조금 뒤에 다시 부를 수 있어요.' : '알림을 보내지 못했어요.' }
  const me = await getMyProfile()
  const { sent, gone } = await sendPush((data ?? []) as PushTarget[], {
    title: '컵콜 · 가상 회의실',
    body: `👋 ${me?.nickname ?? '팀원'}님이 가상 회의실로 불러요`,
    url: `/w/${workspaceId}/space`,
    tag: `call-${workspaceId}`,
  })
  if (gone.length) await supabase.rpc('forget_push_endpoints', { ws: workspaceId, endpoints: gone })
  return { ok: true, sent }
}
