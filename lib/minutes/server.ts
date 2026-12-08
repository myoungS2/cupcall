import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatInTz } from '@/lib/time'
import { buildMinutesInput } from './prompt'
import { parseMinutes } from './parse'

export type MinutesRow = {
  meeting_id: string
  body_md: string
  decisions: { topic_id: string | null; text: string }[]
  action_items: { text: string; owner: string | null; due: string | null; done: boolean }[]
  source: 'api' | 'manual'
  updated_at: string
  editor: { nickname: string } | null
}

type Seg = { id: string; text: string; spoken_at: string; speaker_id: string; speaker: { nickname: string } | null }

/** 회의 정보·안건·발화를 모아 정리용 입력을 만든다 */
export async function loadMinutesContext(supabase: SupabaseClient, meetingId: string, tz: string) {
  const [{ data: meeting }, { data: agenda }, { data: segs }] = await Promise.all([
    supabase.from('meetings').select('id, workspace_id, title, host_id, status, record_minutes, scheduled_at, started_at, ended_at').eq('id', meetingId).maybeSingle(),
    supabase
      .from('meeting_topics')
      .select('position, topic:topics(id, title, body, topic_comments(kind, body, resolved))')
      .eq('meeting_id', meetingId)
      .order('position'),
    supabase.from('transcript_segments').select('id, text, spoken_at, speaker_id, speaker:profiles(nickname)').eq('meeting_id', meetingId).order('spoken_at').limit(5000),
  ])
  if (!meeting) return null
  type T = { id: string; title: string; body: string; topic_comments: { kind: string; body: string; resolved: boolean }[] }
  const topics = ((agenda ?? []) as unknown as { topic: T | null }[]).map((a) => a.topic).filter((t): t is T => t !== null)
  const segments = (segs ?? []) as unknown as Seg[]
  const participants = [...new Set(segments.map((s) => s.speaker?.nickname ?? '참석자'))]
  const when = meeting.started_at ?? meeting.scheduled_at
  const input = buildMinutesInput({
    title: meeting.title,
    date: when ? formatInTz(when, tz) : '알 수 없음',
    participants,
    topics: topics.map((t) => ({
      title: t.title,
      body: t.body,
      questions: t.topic_comments.filter((c) => c.kind === 'question').map((c) => c.body),
    })),
    segments: segments.map((s) => ({
      speaker: s.speaker?.nickname ?? '참석자',
      at: formatInTz(s.spoken_at, tz, { month: undefined, day: undefined, weekday: undefined }),
      text: s.text,
    })),
  })
  return { meeting, topics, segments, input }
}

/**
 * 회의록을 저장하고, 안건에 연결된 결정 사항이 있으면 그 안건을 "결정됨"으로 바꾼다.
 * 권한(방장·소유자)은 DB 정책이 확인한다.
 */
export async function saveMinutes(supabase: SupabaseClient, meetingId: string, bodyMd: string, source: 'api' | 'manual') {
  const { data: agenda } = await supabase.from('meeting_topics').select('topic_id, position').eq('meeting_id', meetingId).order('position')
  const topicIds = (agenda ?? []).map((a) => a.topic_id as string)
  const { decisions, actionItems } = parseMinutes(bodyMd)
  const linked = decisions.map((d) => ({
    topic_id: d.topicIndex !== null && d.topicIndex >= 0 && d.topicIndex < topicIds.length ? topicIds[d.topicIndex] : null,
    text: d.text,
  }))
  const { data, error } = await supabase
    .from('minutes')
    .upsert({ meeting_id: meetingId, workspace_id: '00000000-0000-0000-0000-000000000000', body_md: bodyMd, decisions: linked, action_items: actionItems, source })
    .select('meeting_id')
  if (error || !data?.length) return { error: '회의록을 저장하지 못했어요. 방장이나 공간 소유자만 저장할 수 있어요.' }

  const decided = [...new Set(linked.map((d) => d.topic_id).filter((id): id is string => !!id))]
  if (decided.length) await supabase.from('topics').update({ status: 'decided' }).in('id', decided)
  return { ok: true as const, decided: decided.length }
}
