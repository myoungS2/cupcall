'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { createWebSpeech, isWebSpeechSupported } from '@/lib/stt/webSpeech'

export type Caption = { id: string; speakerId: string; text: string; at: string }

/**
 * 회의록 기록 상태를 실시간으로 받고, 기록 중이면서 내 마이크가 켜져 있을 때
 * 내 목소리를 인식해 transcript_segments 에 저장한다. 다른 사람 발화는 자막으로 받는다.
 */
export function useMinutesRecorder({
  meetingId,
  initialRecording,
  micEnabled,
}: {
  meetingId: string
  initialRecording: boolean
  micEnabled: boolean
}) {
  const [recording, setRecording] = useState(initialRecording)
  const [captions, setCaptions] = useState<Caption[]>([])
  const [interim, setInterim] = useState('')
  const [fatal, setFatal] = useState<string | null>(null)
  const [saveError, setSaveError] = useState(false)
  const [supported] = useState(isWebSpeechSupported)

  // 기록 상태(방장이 켜고 끔)와 새 발화를 실시간으로 받는다
  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`minutes-${meetingId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'meetings', filter: `id=eq.${meetingId}` }, (p) => {
        const row = p.new as { record_minutes?: boolean }
        if (typeof row.record_minutes === 'boolean') setRecording(row.record_minutes)
      })
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'transcript_segments', filter: `meeting_id=eq.${meetingId}` },
        (p) => {
          const row = p.new as { id: string; speaker_id: string; text: string; spoken_at: string }
          setCaptions((prev) => [...prev.filter((c) => c.id !== row.id), { id: row.id, speakerId: row.speaker_id, text: row.text, at: row.spoken_at }].slice(-30))
        },
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [meetingId])

  // 내 목소리 인식
  const active = recording && micEnabled && supported && !fatal
  useEffect(() => {
    if (!active) return
    const supabase = createClient()
    const engine = createWebSpeech({
      onFinal: async (text, at) => {
        const { error } = await supabase
          .from('transcript_segments')
          // workspace_id 는 DB 트리거가 회의에서 채운다(자리만 채워 보냄)
          .insert({ meeting_id: meetingId, workspace_id: '00000000-0000-0000-0000-000000000000', text: text.slice(0, 2000), spoken_at: at.toISOString() })
        setSaveError(!!error)
      },
      onInterim: setInterim,
      onFatal: setFatal,
    })
    engine?.start()
    return () => engine?.stop()
  }, [active, meetingId])

  return {
    recording,
    setRecording,
    captions,
    interim: active ? interim : '',
    listening: active,
    supported,
    fatal,
    clearFatal: () => setFatal(null),
    saveError,
  }
}
