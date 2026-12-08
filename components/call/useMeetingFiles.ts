'use client'

import { useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { ATTACHMENT_COLUMNS, type Attachment } from '@/lib/attachments'

/**
 * 회의 중 주고받는 파일 목록. 다른 사람이 올리거나 지우면 실시간으로 반영한다.
 * onArrive 는 남이 새 파일을 올렸을 때 불린다(안 읽은 표시용).
 */
export function useMeetingFiles(meetingId: string, initial: Attachment[], userId: string, onArrive: () => void) {
  const [files, setFiles] = useState(initial)
  const arrive = useRef(onArrive)
  useEffect(() => {
    arrive.current = onArrive
  })

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel(`meeting-files-${meetingId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'attachments', filter: `meeting_id=eq.${meetingId}` }, async (payload) => {
        const id = (payload.new as { id: string }).id
        // 올린 사람 닉네임까지 받으려고 한 번 더 읽는다
        const { data } = await supabase.from('attachments').select(ATTACHMENT_COLUMNS).eq('id', id).maybeSingle()
        if (!data) return
        const a = data as unknown as Attachment
        setFiles((prev) => (prev.some((p) => p.id === a.id) ? prev : [...prev, a]))
        if (a.uploader_id !== userId) arrive.current()
      })
      // 지우기 이벤트는 필터가 적용되지 않아 id 로만 걸러낸다
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'attachments' }, (payload) => {
        const id = (payload.old as { id?: string }).id
        if (id) setFiles((prev) => prev.filter((p) => p.id !== id))
      })
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [meetingId, userId])

  const add = (list: Attachment[]) => setFiles((prev) => [...prev, ...list.filter((a) => !prev.some((p) => p.id === a.id))])
  const remove = (id: string) => setFiles((prev) => prev.filter((p) => p.id !== id))
  return { files, add, remove }
}
