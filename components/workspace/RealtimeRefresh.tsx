'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

/** 공간 안의 지정 테이블이 바뀌면 화면을 새로 그린다 (다른 멤버의 글/댓글 실시간 반영) */
export function RealtimeRefresh({ workspaceId, tables }: { workspaceId: string; tables: string[] }) {
  const router = useRouter()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const key = tables.join(',')

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel(`ws-${workspaceId}-${key}`)
    for (const table of key.split(',')) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `workspace_id=eq.${workspaceId}` },
        () => {
          // 여러 변경이 몰려와도 한 번만 새로고침
          if (timer.current) clearTimeout(timer.current)
          timer.current = setTimeout(() => router.refresh(), 250)
        },
      )
    }
    channel.subscribe()
    return () => {
      if (timer.current) clearTimeout(timer.current)
      supabase.removeChannel(channel)
    }
  }, [workspaceId, key, router])

  return null
}
