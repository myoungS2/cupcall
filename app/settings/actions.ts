'use server'

import Anthropic from '@anthropic-ai/sdk'
import { refresh } from 'next/cache'
import { createClient, requireUser } from '@/lib/supabase/server'
import { encryptSecret, isSecretsConfigured } from '@/lib/crypto'
import type { ActionState } from '@/lib/actions'

/** Anthropic API 키 등록: 실제로 쓸 수 있는 키인지 확인한 뒤 암호화해서 저장한다 */
export async function saveApiKey(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser()
  if (!isSecretsConfigured) return { error: '서버에 암호화 키(SECRETS_KEY)가 아직 설정되지 않았어요.' }
  const key = String(formData.get('api_key') ?? '').trim()
  if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) return { error: 'sk-ant- 로 시작하는 Anthropic API 키를 붙여 넣어 주세요.' }

  try {
    // 토큰을 쓰지 않는 모델 목록 조회로 키가 유효한지만 확인
    await new Anthropic({ apiKey: key }).models.list({ limit: 1 })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { error: '키가 올바르지 않아요. 다시 확인해 주세요.' }
    if (e instanceof Anthropic.PermissionDeniedError) return { error: '이 키에는 권한이 없어요.' }
    return { error: 'Anthropic 에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.' }
  }

  const supabase = await createClient()
  const { error } = await supabase.from('user_secrets').upsert({
    user_id: user.id,
    anthropic_key_enc: await encryptSecret(key, user.id),
    key_hint: `…${key.slice(-4)}`,
    updated_at: new Date().toISOString(),
  })
  if (error) return { error: '키를 저장하지 못했어요.' }
  refresh()
  return { ok: true, message: '등록했어요.' }
}

export async function deleteApiKey() {
  const user = await requireUser()
  const supabase = await createClient()
  await supabase.from('user_secrets').delete().eq('user_id', user.id)
  refresh()
}
