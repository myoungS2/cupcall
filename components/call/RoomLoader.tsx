'use client'

import dynamic from 'next/dynamic'
import type { MeetingRoomProps } from './MeetingRoom'

// 영상 라이브러리는 브라우저 전용이라 서버 렌더링에서 뺀다
const MeetingRoom = dynamic(() => import('./MeetingRoom').then((m) => m.MeetingRoom), {
  ssr: false,
  loading: () => <div className="px-card mx-auto max-w-md p-8 text-center text-sm text-ink-soft">회의실 준비 중…</div>,
})

export function RoomLoader(props: MeetingRoomProps) {
  return <MeetingRoom {...props} />
}
