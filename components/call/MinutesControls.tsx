'use client'

import { useState } from 'react'
import { setRecordMinutes } from '@/app/w/[workspaceId]/actions'
import type { Caption } from './useMinutesRecorder'

/** 머리말의 "기록 중" 표시 */
export function RecordingPill({ recording, listening }: { recording: boolean; listening: boolean }) {
  if (!recording) return null
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold"
      style={{ background: 'rgba(230,59,46,.18)', color: '#ff8a80' }}
      title={listening ? '내 발화도 기록되고 있어요' : '이 기기에서는 내 발화가 기록되지 않고 있어요'}
    >
      <span className="size-2 animate-pulse rounded-full" style={{ background: '#e63b2e' }} aria-hidden />
      기록 중
    </span>
  )
}

/** 방장용 기록 켜기/끄기 버튼 */
export function RecordToggle({
  meetingId,
  recording,
  onChange,
}: {
  meetingId: string
  recording: boolean
  onChange: (on: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  async function toggle() {
    const next = !recording
    if (!next && !confirm('회의록 기록을 멈출까요? 지금까지 기록된 내용은 남아요.')) return
    setBusy(true)
    const r = await setRecordMinutes(meetingId, next)
    setBusy(false)
    if (r?.error) alert(r.error)
    else onChange(next)
  }
  return (
    <button className="lk-button" aria-pressed={recording} disabled={busy} onClick={toggle} title="회의록 기록 켜기/끄기">
      {recording ? '⏹ 기록 멈춤' : '⏺ 회의록 기록'}
    </button>
  )
}

/** 영상 아래쪽에 띄우는 자막과 안내 */
export function CaptionsOverlay({
  captions,
  interim,
  nameOf,
  myId,
  notice,
}: {
  captions: Caption[]
  interim: string
  nameOf: (id: string) => string
  myId: string
  notice: string | null
}) {
  const recent = captions.slice(-3)
  if (!recent.length && !interim && !notice) return null
  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-2 z-[5] mx-auto flex max-w-2xl flex-col items-center gap-1 px-4"
      aria-live="polite"
    >
      {recent.map((c) => (
        <p key={c.id} className="rounded-xl px-3 py-1 text-sm leading-5" style={{ background: 'rgba(0,0,0,.6)', color: '#fff' }}>
          <b style={{ color: c.speakerId === myId ? '#c8f07a' : '#ffd27a' }}>{c.speakerId === myId ? '나' : nameOf(c.speakerId)}</b> {c.text}
        </p>
      ))}
      {interim && (
        <p className="rounded-xl px-3 py-1 text-sm leading-5" style={{ background: 'rgba(0,0,0,.45)', color: 'rgba(255,255,255,.75)' }}>
          <b style={{ color: '#c8f07a' }}>나</b> {interim}…
        </p>
      )}
      {notice && (
        <p className="rounded-xl px-3 py-1 text-xs" style={{ background: 'rgba(230,59,46,.85)', color: '#fff' }}>
          {notice}
        </p>
      )}
    </div>
  )
}
