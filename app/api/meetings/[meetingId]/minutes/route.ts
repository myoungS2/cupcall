import Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient, getMyProfile, getUser } from '@/lib/supabase/server'
import { getMyAnthropicKey } from '@/lib/secrets'
import { loadMinutesContext, saveMinutes } from '@/lib/minutes/server'
import { MINUTES_SYSTEM } from '@/lib/minutes/prompt'
import { looksLikeMinutes } from '@/lib/minutes/parse'

// 회의 한 번 정리에 1분 넘게 걸릴 수 있다
export const maxDuration = 300

const MODEL = process.env.MINUTES_MODEL || 'claude-opus-5-5'
const fail = (status: number, error: string) => NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })

/** 방장의 Anthropic 키로 회의록을 자동 정리해 저장한다 */
export async function POST(_req: Request, ctx: RouteContext<'/api/meetings/[meetingId]/minutes'>) {
  const user = await getUser()
  if (!user) return fail(401, '로그인이 필요해요.')
  const { meetingId } = await ctx.params
  if (!z.uuid().safeParse(meetingId).success) return fail(400, '잘못된 회의예요.')

  const supabase = await createClient()
  const me = await getMyProfile()
  const context = await loadMinutesContext(supabase, meetingId, me?.timezone ?? 'Asia/Seoul')
  if (!context) return fail(404, '회의를 찾을 수 없어요.')
  const { meeting, segments, input } = context
  if (meeting.host_id !== user.id) {
    const { data: mem } = await supabase
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', meeting.workspace_id)
      .eq('user_id', user.id)
      .maybeSingle()
    if (mem?.role !== 'owner') return fail(403, '방장이나 공간 소유자만 회의록을 만들 수 있어요.')
  }
  if (segments.length === 0) return fail(409, '기록된 발화가 없어요. 회의 중에 회의록 기록을 켜야 해요.')

  const apiKey = await getMyAnthropicKey(supabase, user.id)
  if (!apiKey) return fail(412, '내 설정에서 Anthropic API 키를 먼저 등록해 주세요.')

  let text = ''
  try {
    const client = new Anthropic({ apiKey })
    const message = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 16000,
        // 안전 분류기가 거절하면 서버에서 다른 모델로 이어서 처리한다
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium' },
        system: MINUTES_SYSTEM,
        messages: [{ role: 'user', content: input }],
      })
      .finalMessage()
    if (message.stop_reason === 'refusal') return fail(422, '정리를 거절당했어요. 붙여넣기 방식으로 시도해 주세요.')
    text = message.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('')
      .trim()
    if (message.stop_reason === 'max_tokens') text += '\n\n> (회의록이 너무 길어 일부가 잘렸어요.)'
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return fail(400, 'API 키가 올바르지 않아요. 내 설정에서 다시 등록해 주세요.')
    if (e instanceof Anthropic.PermissionDeniedError) return fail(400, '이 API 키로는 이 모델을 쓸 수 없어요.')
    if (e instanceof Anthropic.RateLimitError) return fail(429, '요청이 많아요. 잠시 후 다시 시도해 주세요.')
    if (e instanceof Anthropic.APIError) return fail(502, `Claude 응답 오류 (${e.status ?? '연결'}). 잠시 후 다시 시도해 주세요.`)
    return fail(502, 'Claude 에 연결하지 못했어요.')
  }
  if (!text || !looksLikeMinutes(text)) return fail(502, '정리 결과가 형식에 맞지 않아요. 다시 시도해 주세요.')

  const saved = await saveMinutes(supabase, meetingId, text, 'api')
  if ('error' in saved) return fail(403, saved.error ?? '저장하지 못했어요.')
  return NextResponse.json({ ok: true, decided: saved.decided }, { headers: { 'Cache-Control': 'no-store' } })
}
