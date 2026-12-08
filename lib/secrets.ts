import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { decryptSecret } from './crypto'

/** 로그인 사용자 본인의 Anthropic 키를 꺼낸다 (서버에서만, 브라우저로 내려보내지 않음) */
export async function getMyAnthropicKey(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from('user_secrets').select('anthropic_key_enc').eq('user_id', userId).maybeSingle()
  if (!data) return null
  try {
    return await decryptSecret(data.anthropic_key_enc as string, userId)
  } catch {
    return null
  }
}

export async function getMyKeyHint(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from('user_secrets').select('key_hint, updated_at').eq('user_id', userId).maybeSingle()
  return (data as { key_hint: string; updated_at: string } | null) ?? null
}
