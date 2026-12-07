'use client'

import { useState } from 'react'
import { Track } from 'livekit-client'
import {
  CarouselLayout,
  DisconnectButton,
  FocusLayout,
  FocusLayoutContainer,
  GridLayout,
  LayoutContextProvider,
  ParticipantTile,
  TrackToggle,
  isTrackReference,
  useParticipants,
  useRoomContext,
  useTracks,
} from '@livekit/components-react'
import { endMeeting } from '@/app/w/[workspaceId]/actions'
import { StatusTag } from '@/components/workspace/StatusTag'
import { BackgroundMenu } from './BackgroundMenu'
import type { MeetingRoomProps } from './MeetingRoom'

const canShareScreen = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia)

export function RoomView({ workspaceId, meetingId, title, isHost, topics }: MeetingRoomProps) {
  const room = useRoomContext()
  const participants = useParticipants()
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  )
  const screen = tracks.find((t) => isTrackReference(t) && t.publication.source === Track.Source.ScreenShare)
  const cams = tracks.filter((t) => t.source === Track.Source.Camera)
  const [showAgenda, setShowAgenda] = useState(false)
  const [ending, setEnding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function endForAll() {
    if (!confirm('모든 사람의 회의를 끝낼까요?')) return
    setEnding(true)
    const r = await endMeeting(meetingId)
    setEnding(false)
    if (r?.error) setError(r.error)
    else room.disconnect()
  }

  return (
    <LayoutContextProvider>
      <header className="flex items-center gap-3 px-4 py-3 text-sm">
        <span className="size-2 rounded-full bg-thread" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-display text-lg">{title}</span>
        <span className="opacity-70">{participants.length}명</span>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 px-2">
          {screen ? (
            <FocusLayoutContainer className="h-full">
              <CarouselLayout tracks={cams}>
                <ParticipantTile />
              </CarouselLayout>
              <FocusLayout trackRef={screen} />
            </FocusLayoutContainer>
          ) : (
            <GridLayout tracks={cams} className="h-full">
              <ParticipantTile />
            </GridLayout>
          )}
        </div>

        {showAgenda && (
          <aside className="absolute inset-x-2 bottom-20 top-14 z-10 overflow-y-auto rounded-2xl bg-paper p-4 text-ink shadow-xl md:static md:mr-2 md:w-72 md:shrink-0">
            <div className="flex items-center justify-between">
              <p className="font-display text-lg">오늘의 안건</p>
              <button className="text-sm text-ink-soft" onClick={() => setShowAgenda(false)}>
                닫기
              </button>
            </div>
            {topics.length === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">올린 안건이 없어요.</p>
            ) : (
              <ol className="mt-3 space-y-2">
                {topics.map((t, i) => (
                  <li key={t.id}>
                    <a
                      href={`/w/${workspaceId}/board/${t.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 rounded-xl border border-line p-2 text-sm hover:bg-mist"
                    >
                      <span className="w-4 text-center text-xs text-ink-soft">{i + 1}</span>
                      <StatusTag status={t.status} />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        )}
      </div>

      {error && <p className="px-4 text-center text-sm text-thread">{error}</p>}
      <div className="lk-control-bar flex-wrap">
        <TrackToggle source={Track.Source.Microphone}>마이크</TrackToggle>
        <TrackToggle source={Track.Source.Camera}>카메라</TrackToggle>
        {canShareScreen && (
          <TrackToggle source={Track.Source.ScreenShare} captureOptions={{ audio: true, selfBrowserSurface: 'include' }}>
            화면 공유
          </TrackToggle>
        )}
        <BackgroundMenu />
        <button className="lk-button" aria-pressed={showAgenda} onClick={() => setShowAgenda((v) => !v)}>
          안건
        </button>
        <DisconnectButton>나가기</DisconnectButton>
        {isHost && (
          <button className="lk-button lk-disconnect-button" disabled={ending} onClick={endForAll}>
            {ending ? '끝내는 중…' : '회의 끝내기'}
          </button>
        )}
      </div>
    </LayoutContextProvider>
  )
}
