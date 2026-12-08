export type ActionState = { error?: string; ok?: boolean; message?: string; id?: string } | null

/** next 파라미터는 같은 사이트 내부 경로만 허용 (오픈 리다이렉트 방지) */
export function safeNext(next: string | null | undefined, fallback = '/') {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback
  return next
}

/** Supabase/Postgres 오류를 사용자에게 보여 줄 문장으로 */
export function friendlyError(err: { message?: string; code?: string } | null | undefined, fallback = '문제가 생겼어요. 잠시 후 다시 시도해 주세요.') {
  if (!err) return fallback
  // DB 함수에서 한국어로 raise 한 메시지는 그대로 보여 준다
  if (err.message && /[가-힣]/.test(err.message)) return err.message
  if (err.code === '42501') return '권한이 없어요.'
  if (err.code === '23514') return '입력값을 확인해 주세요.'
  return fallback
}
