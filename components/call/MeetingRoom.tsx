'use client'

import '@livekit/components-styles'
import { useState } from 'react'
import Link from 'next/link'
import { DisconnectReason } from 'livekit-client'
import {
  ConnectionStateToast,
  LiveKitRoom,
  PreJoin,
  RoomAudioRenderer,
  StartAudio,
  type LocalUserChoices,
} from '@livekit/components-react'
import { startMeeting } from '@/app/w/[workspaceId]/actions'
import type { AgendaTopic } from './AgendaPanel'
import { RoomView } from './RoomView'
import type { Attachment } from '@/lib/attachments'

export type MeetingRoomProps = {
  workspaceId: string
  meetingId: string
  title: string
  nickname: string
  isHost: boolean
  topics: AgendaTopic[]
  backHref: string
  userId: string
  isOwner: boolean
  meetingFiles: Attachment[]
  recordMinutes: boolean
}

type Connection = { token: string; url: string; choices: LocalUserChoices }

export function MeetingRoom(props: MeetingRoomProps) {
  const { meetingId, isHost, nickname, title, backHref } = props
  const [conn, setConn] = useState<Connection | null>(null)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [left, setLeft] = useState<'left' | 'ended' | null>(null)

  async function join(choices: LocalUserChoices) {
    setJoining(true)
    setError(null)
    const res = await fetch('/api/livekit/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meetingId }),
    }).catch(() => null)
    const body = res ? await res.json().catch(() => ({})) : {}
    setJoining(false)
    if (!res?.ok) {
      setError(body.error ?? '입장하지 못했어요. 잠시 뒤 다시 시도해 주세요.')
      return
    }
    if (isHost) void startMeeting(meetingId)
    setLeft(null)
    setConn({ token: body.token, url: body.url, choices })
  }

  if (conn) {
    const { choices } = conn
    return (
      <LiveKitRoom
        serverUrl={conn.url}
        token={conn.token}
        connect
        audio={choices.audioEnabled ? { deviceId: choices.audioDeviceId || undefined } : false}
        video={choices.videoEnabled ? { deviceId: choices.videoDeviceId || undefined } : false}
        options={{ adaptiveStream: true, dynacast: true }}
        onDisconnected={(reason) => {
          setConn(null)
          setLeft(reason === DisconnectReason.ROOM_DELETED ? 'ended' : 'left')
        }}
        onError={(e) => setError(e.message)}
        data-lk-theme="default"
        className="cupcall-room"
        // Tailwind 유틸리티보다 LiveKit CSS 가 우선이라 위치는 인라인으로 지정
        style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', flexDirection: 'column', height: '100dvh' }}
      >
        <RoomView {...props} />
        <RoomAudioRenderer />
        <StartAudio label="소리 켜기" />
        <ConnectionStateToast />
      </LiveKitRoom>
    )
  }

  if (left) {
    return (
      <div className="px-card mx-auto max-w-md p-8 text-center">
        <p className="font-display text-2xl">{left === 'ended' ? '회의가 끝났어요' : '회의에서 나왔어요'}</p>
        <p className="mt-2 text-sm text-ink-soft">{title}</p>
        <div className="mt-6 flex justify-center gap-2">
          {left === 'left' && (
            <button className="px-btn px-btn-primary" onClick={() => setLeft(null)}>
              다시 들어가기
            </button>
          )}
          {left === 'ended' && (
            <Link href={`${backHref}/minutes`} className="px-btn px-btn-primary">
              📝 회의록 보기
            </Link>
          )}
          <Link href={backHref} className="px-btn">
            회의 페이지로
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link href={backHref} className="text-sm text-ink-soft hover:text-ink">
        ← 회의 페이지
      </Link>
      <h1 className="mt-3 font-display text-3xl">{title}</h1>
      <p className="mt-1 text-sm text-ink-soft">들어가기 전에 마이크와 카메라를 확인하세요.</p>
      <div data-lk-theme="default" className="cupcall-prejoin mt-5 overflow-hidden rounded-3xl p-4">
        <PreJoin
          defaults={{ username: nickname, videoEnabled: true, audioEnabled: true }}
          onSubmit={join}
          onError={() => setError('카메라나 마이크를 쓸 수 없어요. 브라우저 권한을 확인해 주세요.')}
          joinLabel={joining ? '들어가는 중…' : '회의 들어가기'}
          micLabel="마이크"
          camLabel="카메라"
          userLabel="이름"
        />
      </div>
      {error && <p className="mt-3 text-sm text-thread">{error}</p>}
    </div>
  )
}
