'use server'

import { redirect } from 'next/navigation'
import { refresh } from 'next/cache'
import { z } from 'zod'
import { createClient, getMyProfile, requireUser } from '@/lib/supabase/server'
import { friendlyError, type ActionState } from '@/lib/actions'
import { isValidTimeZone, zonedLocalToDate } from '@/lib/time'
import type { TopicStatus } from '@/lib/types'
import { closeRoom, roomName } from '@/lib/livekit'

const uuid = z.uuid()
const STATUSES = ['open', 'discussing', 'decided', 'on_hold'] as const

function firstIssue(e: z.ZodError) {
  return e.issues[0]?.message ?? '입력값을 확인해 주세요'
}

// ───────────── 프로필 ─────────────

export async function setMyTimezone(tz: string) {
  const user = await requireUser()
  if (!isValidTimeZone(tz)) return
  const supabase = await createClient()
  await supabase.from('profiles').update({ timezone: tz }).eq('id', user.id)
  refresh()
}

// ───────────── 안건 ─────────────

const topicSchema = z.object({
  title: z.string().trim().min(1, '제목을 입력해 주세요').max(120, '제목은 120자 이내로 써 주세요'),
  body: z.string().max(20000, '본문이 너무 길어요').default(''),
  category: z.string().trim().min(1, '카테고리를 입력해 주세요').max(30, '카테고리는 30자 이내로 써 주세요'),
})

export async function createTopic(workspaceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser()
  const parsed = topicSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: firstIssue(parsed.error) }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('topics')
    .insert({ ...parsed.data, workspace_id: uuid.parse(workspaceId), author_id: user.id })
    .select('id')
    .single()
  if (error) return { error: friendlyError(error) }
  redirect(`/w/${workspaceId}/board/${data.id}`)
}

export async function updateTopic(topicId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser()
  const parsed = topicSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const supabase = await createClient()
  const { error } = await supabase.from('topics').update(parsed.data).eq('id', uuid.parse(topicId))
  if (error) return { error: friendlyError(error) }
  refresh()
  return { ok: true }
}

export async function setTopicStatus(topicId: string, status: TopicStatus) {
  await requireUser()
  if (!STATUSES.includes(status)) return
  const supabase = await createClient()
  await supabase.from('topics').update({ status }).eq('id', uuid.parse(topicId))
  refresh()
}

export async function deleteTopic(workspaceId: string, topicId: string): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase.from('topics').delete().eq('id', uuid.parse(topicId)).select('id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '작성자나 공간 소유자만 지울 수 있어요.' }
  redirect(`/w/${workspaceId}/board`)
}

// ───────────── 댓글 · 질문 ─────────────

const commentSchema = z.object({
  body: z.string().trim().min(1, '내용을 입력해 주세요').max(4000, '4000자 이내로 써 주세요'),
  kind: z.enum(['comment', 'question']).default('comment'),
})

export async function addComment(topicId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser()
  const parsed = commentSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const supabase = await createClient()
  // workspace_id 는 DB 트리거가 안건에서 채운다. 컬럼이 not null 이라 자리만 채워 보낸다.
  const { data: topic } = await supabase.from('topics').select('workspace_id').eq('id', uuid.parse(topicId)).single()
  if (!topic) return { error: '안건을 찾을 수 없어요.' }
  const { data: row, error } = await supabase
    .from('topic_comments')
    .insert({ ...parsed.data, topic_id: topicId, workspace_id: topic.workspace_id, author_id: user.id })
    .select('id')
    .single()
  if (error || !row) return { error: friendlyError(error) }
  refresh()
  // 첨부 파일을 이 댓글에 붙일 수 있게 id 를 돌려준다
  return { ok: true, id: row.id as string }
}

export async function setCommentResolved(commentId: string, resolved: boolean) {
  await requireUser()
  const supabase = await createClient()
  await supabase.from('topic_comments').update({ resolved }).eq('id', uuid.parse(commentId))
  refresh()
}

export async function deleteComment(commentId: string) {
  await requireUser()
  const supabase = await createClient()
  await supabase.from('topic_comments').delete().eq('id', uuid.parse(commentId))
  refresh()
}

// ───────────── 회의 ─────────────

const meetingSchema = z.object({
  title: z.string().trim().min(1, '회의 제목을 입력해 주세요').max(120, '제목은 120자 이내로 써 주세요'),
  scheduled_local: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, '날짜와 시간을 골라 주세요'),
  duration_minutes: z.coerce.number().int().min(5).max(600),
})

export async function createMeeting(workspaceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser()
  const me = await getMyProfile()
  const parsed = meetingSchema.safeParse({
    title: formData.get('title'),
    scheduled_local: formData.get('scheduled_local'),
    duration_minutes: formData.get('duration_minutes'),
  })
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const topicIds = z.array(uuid).max(50).safeParse(formData.getAll('topic_ids'))
  if (!topicIds.success) return { error: '안건 선택을 다시 해 주세요.' }

  // 입력한 시각은 "내 프로필 시간대" 기준
  const scheduledAt = zonedLocalToDate(parsed.data.scheduled_local, me?.timezone ?? 'Asia/Seoul')

  const supabase = await createClient()
  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert({
      workspace_id: uuid.parse(workspaceId),
      title: parsed.data.title,
      scheduled_at: scheduledAt.toISOString(),
      duration_minutes: parsed.data.duration_minutes,
      host_id: user.id,
    })
    .select('id')
    .single()
  if (error) return { error: friendlyError(error) }

  if (topicIds.data.length) {
    const { error: linkError } = await supabase.from('meeting_topics').insert(
      topicIds.data.map((topic_id, i) => ({ meeting_id: meeting.id, topic_id, workspace_id: workspaceId, position: i })),
    )
    if (linkError) return { error: friendlyError(linkError, '회의는 만들었지만 안건을 연결하지 못했어요.') }
  }
  redirect(`/w/${workspaceId}/meetings/${meeting.id}`)
}

export async function setMeetingTopics(meetingId: string, topicIds: string[]): Promise<ActionState> {
  await requireUser()
  const ids = z.array(uuid).max(50).parse(topicIds)
  const supabase = await createClient()
  const { data: meeting } = await supabase.from('meetings').select('workspace_id').eq('id', uuid.parse(meetingId)).single()
  if (!meeting) return { error: '회의를 찾을 수 없어요.' }
  const { error: delError } = await supabase.from('meeting_topics').delete().eq('meeting_id', meetingId)
  if (delError) return { error: friendlyError(delError) }
  if (ids.length) {
    const { error } = await supabase
      .from('meeting_topics')
      .insert(ids.map((topic_id, i) => ({ meeting_id: meetingId, topic_id, workspace_id: meeting.workspace_id, position: i })))
    if (error) return { error: friendlyError(error) }
  }
  refresh()
  return { ok: true }
}

export async function cancelMeeting(meetingId: string): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('meetings')
    .update({ status: 'cancelled' })
    .eq('id', uuid.parse(meetingId))
    .select('id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '방장이나 공간 소유자만 취소할 수 있어요.' }
  refresh()
  return { ok: true }
}

/** 방장(또는 소유자)이 입장하면 회의를 '진행중'으로 바꾼다. 다른 멤버가 들어올 때는 아무것도 하지 않는다. */
export async function startMeeting(meetingId: string): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { error } = await supabase
    .from('meetings')
    .update({ status: 'live', started_at: new Date().toISOString() })
    .eq('id', uuid.parse(meetingId))
    .eq('status', 'scheduled')
  if (error) return { error: friendlyError(error) }
  return { ok: true }
}

/** 방장(또는 소유자)이 회의록 기록을 켜고 끈다. 진행 중인 회의에서만 */
export async function setRecordMinutes(meetingId: string, on: boolean): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('meetings')
    .update({ record_minutes: on })
    .eq('id', uuid.parse(meetingId))
    .in('status', ['scheduled', 'live'])
    .select('id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '방장이나 공간 소유자만 기록을 켜고 끌 수 있어요.' }
  return { ok: true }
}

export async function endMeeting(meetingId: string): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('meetings')
    .update({ status: 'ended', ended_at: new Date().toISOString() })
    .eq('id', uuid.parse(meetingId))
    .in('status', ['scheduled', 'live'])
    .select('id, workspace_id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '방장이나 공간 소유자만 회의를 끝낼 수 있어요.' }
  await closeRoom(roomName(data[0].workspace_id, data[0].id))
  refresh()
  return { ok: true }
}

export async function deleteMeeting(workspaceId: string, meetingId: string): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase.from('meetings').delete().eq('id', uuid.parse(meetingId)).select('id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '방장이나 공간 소유자만 지울 수 있어요.' }
  redirect(`/w/${workspaceId}/meetings`)
}

// ───────────── 멤버 · 초대 ─────────────

const inviteSchema = z.object({
  days: z.coerce.number().int().refine((v) => [1, 3, 7, 30].includes(v)),
  uses: z.string().refine((v) => ['1', '5', '20', 'unlimited'].includes(v)),
})

export async function createInvite(workspaceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser()
  const parsed = inviteSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) return { error: '만료 기간과 사용 횟수를 골라 주세요.' }
  const supabase = await createClient()
  const { error } = await supabase.from('workspace_invites').insert({
    workspace_id: uuid.parse(workspaceId),
    created_by: user.id,
    expires_at: new Date(Date.now() + parsed.data.days * 86400_000).toISOString(),
    remaining_uses: parsed.data.uses === 'unlimited' ? null : Number(parsed.data.uses),
  })
  if (error) return { error: friendlyError(error, '초대 링크는 공간 소유자만 만들 수 있어요.') }
  refresh()
  return { ok: true }
}

export async function deleteInvite(inviteId: string) {
  await requireUser()
  const supabase = await createClient()
  await supabase.from('workspace_invites').delete().eq('id', uuid.parse(inviteId))
  refresh()
}

export async function removeMember(workspaceId: string, userId: string): Promise<ActionState> {
  await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('workspace_members')
    .delete()
    .eq('workspace_id', uuid.parse(workspaceId))
    .eq('user_id', uuid.parse(userId))
    .select('user_id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '내보낼 수 없는 멤버예요.' }
  refresh()
  return { ok: true }
}

export async function leaveWorkspace(workspaceId: string): Promise<ActionState> {
  const user = await requireUser()
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('workspace_members')
    .delete()
    .eq('workspace_id', uuid.parse(workspaceId))
    .eq('user_id', user.id)
    .select('user_id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '소유자는 공간을 나갈 수 없어요.' }
  redirect('/')
}

/** 공간 삭제: 안건·댓글·회의·초대가 모두 함께 지워진다. 실수 방지를 위해 공간 이름을 한 번 더 입력받는다. */
export async function deleteWorkspace(workspaceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser()
  const id = uuid.parse(workspaceId)
  const supabase = await createClient()
  const { data: ws } = await supabase.from('workspaces').select('name').eq('id', id).maybeSingle()
  if (!ws) return { error: '공간을 찾을 수 없어요.' }
  if (String(formData.get('confirm') ?? '').trim() !== ws.name) return { error: '공간 이름이 맞지 않아요.' }
  const { data, error } = await supabase.from('workspaces').delete().eq('id', id).select('id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '공간 소유자만 지울 수 있어요.' }
  redirect('/')
}

export async function renameWorkspace(workspaceId: string, _: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser()
  const parsed = z.string().trim().min(1, '이름을 입력해 주세요').max(40, '40자 이내로 써 주세요').safeParse(formData.get('name'))
  if (!parsed.success) return { error: firstIssue(parsed.error) }
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('workspaces')
    .update({ name: parsed.data })
    .eq('id', uuid.parse(workspaceId))
    .select('id')
  if (error) return { error: friendlyError(error) }
  if (!data?.length) return { error: '공간 소유자만 이름을 바꿀 수 있어요.' }
  refresh()
  return { ok: true, message: '이름을 바꿨어요' }
}
