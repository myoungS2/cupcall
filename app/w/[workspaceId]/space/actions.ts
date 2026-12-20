'use server'

import { createClient, requireUser } from '@/lib/supabase/server'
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
