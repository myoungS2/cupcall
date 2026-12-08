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
import { AgendaPanel } from './AgendaPanel'
import { BackgroundMenu } from './BackgroundMenu'
import { MeetingFilesPanel } from './MeetingFilesPanel'
import { useMeetingFiles } from './useMeetingFiles'
import type { MeetingRoomProps } from './MeetingRoom'

const canShareScreen = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia)

type Panel = 'agenda' | 'files' | null

export function RoomView({ workspaceId, meetingId, title, isHost, topics, userId, isOwner, meetingFiles }: MeetingRoomProps) {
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
  const [panel, setPanel] = useState<Panel>(() => (window.matchMedia('(min-width: 768px)').matches ? 'agenda' : null))
  const [unread, setUnread] = useState(0)
  const { files, add, remove } = useMeetingFiles(meetingId, meetingFiles, userId, () => {
    if (panel !== 'files') setUnread((n) => n + 1)
  })
  const openPanel = (p: Panel) => {
    setPanel((cur) => (cur === p ? null : p))
    if (p === 'files') setUnread(0)
  }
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

        {panel && (
          <aside className="absolute inset-x-2 bottom-20 top-14 z-10 flex flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-xl md:static md:mr-2 md:w-[22rem] md:shrink-0 lg:w-[26rem]">
            <div className="flex items-center gap-1 border-b border-line px-3 py-2" role="tablist">
              {(
                [
                  ['agenda', `안건 ${topics.length}`],
                  ['files', `파일 ${files.length}`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={panel === key}
                  onClick={() => openPanel(key)}
                  className={`rounded-full px-3 py-1 font-display text-base ${panel === key ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-mist'}`}
                >
                  {label}
                </button>
              ))}
              <button className="ml-auto rounded-full px-2 py-1 text-xs text-ink-soft hover:bg-mist hover:text-ink" onClick={() => setPanel(null)}>
                닫기
              </button>
            </div>
            {panel === 'agenda' ? (
              <AgendaPanel workspaceId={workspaceId} topics={topics} userId={userId} isOwner={isOwner} />
            ) : (
              <MeetingFilesPanel
                workspaceId={workspaceId}
                meetingId={meetingId}
                files={files}
                userId={userId}
                isOwner={isOwner}
                onAdded={add}
                onRemoved={remove}
              />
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
        <button className="lk-button" aria-pressed={panel === 'agenda'} onClick={() => openPanel('agenda')}>
          안건
        </button>
        <button className="lk-button relative" aria-pressed={panel === 'files'} onClick={() => openPanel('files')}>
          파일
          {unread > 0 && (
            <span
              aria-label={`새 파일 ${unread}개`}
              style={{ position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: '#e63b2e', color: '#fff', fontSize: 11, lineHeight: '18px', fontWeight: 700 }}
            >
              {unread}
            </span>
          )}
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
