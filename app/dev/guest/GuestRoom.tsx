'use client'

import '@livekit/components-styles'
import { LiveKitRoom, VideoConference } from '@livekit/components-react'

export function GuestRoom({ token, url }: { token: string; url: string }) {
  return (
    <LiveKitRoom serverUrl={url} token={token} connect video={false} audio={false} data-lk-theme="default" style={{ height: '100dvh' }}>
      <VideoConference />
    </LiveKitRoom>
  )
}
