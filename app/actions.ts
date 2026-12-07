'use server'

import { redirect } from 'next/navigation'
import { refresh } from 'next/cache'
import { z } from 'zod'
import { createClient, requireUser } from '@/lib/supabase/server'
import { friendlyError, type ActionState } from '@/lib/actions'
import { isValidTimeZone } from '@/lib/time'

export async function createWorkspace(_: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser()
  const parsed = z.string().trim().min(1, '이름을 입력해 주세요').max(40, '40자 이내로 써 주세요').safeParse(formData.get('name'))
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('create_workspace', { p_name: parsed.data })
  if (error) return { error: friendlyError(error) }
  redirect(`/w/${data}/board`)
}

export async function acceptInvite(token: string): Promise<ActionState> {
  await requireUser(`/invite/${token}`)
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('accept_invite', { p_token: token })
  if (error) return { error: friendlyError(error) }
  redirect(`/w/${data}/board`)
}

const profileSchema = z.object({
  nickname: z.string().trim().min(1, '닉네임을 입력해 주세요').max(30, '30자 이내로 써 주세요'),
  timezone: z.string().refine(isValidTimeZone, '시간대를 다시 골라 주세요'),
})

export async function updateProfile(_: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser()
  const parsed = profileSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: parsed.error.issues[0].message }

  const supabase = await createClient()
  const { error } = await supabase.from('profiles').update(parsed.data).eq('id', user.id)
  if (error) return { error: friendlyError(error) }
  refresh()
  return { ok: true, message: '저장했어요' }
}
