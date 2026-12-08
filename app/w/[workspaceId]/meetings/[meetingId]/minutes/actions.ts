'use server'

import { refresh } from 'next/cache'
import { z } from 'zod'
import { createClient, requireUser } from '@/lib/supabase/server'
import { saveMinutes } from '@/lib/minutes/server'
import { looksLikeMinutes } from '@/lib/minutes/parse'
import type { ActionState } from '@/lib/actions'

const schema = z.object({
  body_md: z.string().trim().min(1, '내용을 붙여 넣어 주세요').max(100000, '너무 길어요'),
})

/** 붙여 넣거나 고친 회의록 저장 (방장·소유자) */
export async function saveMinutesText(meetingId: string, source: 'api' | 'manual', checkFormat: boolean, _: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser()
  const id = z.uuid().parse(meetingId)
  const parsed = schema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: parsed.error.issues[0]?.message }
  // Claude 가 형식 앞뒤에 인사말을 붙였으면 "## 요약" 부터만 쓴다
  let body = parsed.data.body_md
  const at = body.search(/^##\s*요약/m)
  if (at > 0) body = body.slice(at)
  if (checkFormat && !looksLikeMinutes(body)) return { error: '"## 요약", "## 결정 사항" 같은 제목이 보이지 않아요. Claude 의 답을 통째로 복사해 붙여 넣어 주세요.' }
  const supabase = await createClient()
  const r = await saveMinutes(supabase, id, body, source === 'api' ? 'api' : 'manual')
  if ('error' in r) return { error: r.error }
  refresh()
  return { ok: true, message: r.decided ? `저장했어요. 안건 ${r.decided}개를 '결정됨'으로 바꿨어요.` : '저장했어요.' }
}
