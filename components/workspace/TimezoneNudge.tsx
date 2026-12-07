'use client'

import { useState, useSyncExternalStore, useTransition } from 'react'
import { setMyTimezone } from '@/app/w/[workspaceId]/actions'

const DISMISS_KEY = 'tz-nudge-dismissed'

/** 프로필 시간대와 기기 시간대가 다르면 한 줄로 알려 준다 (해외 멤버용) */
export function TimezoneNudge({ profileTz }: { profileTz: string }) {
  const deviceTz = useSyncExternalStore(
    () => () => {},
    () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    () => null,
  )
  const dismissedFor = useSyncExternalStore(
    () => () => {},
    () => localStorage.getItem(DISMISS_KEY),
    () => null,
  )
  const [hidden, setHidden] = useState(false)
  const [pending, start] = useTransition()

  if (!deviceTz || deviceTz === profileTz || hidden || dismissedFor === `${profileTz}>${deviceTz}`) return null

  return (
    <div className="border-b border-line bg-leaf/50">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
        <span>
          내 시간대는 <b>{profileTz}</b> 로 되어 있는데, 이 기기는 <b>{deviceTz}</b> 예요.
        </span>
        <button
          className="px-btn py-1 text-xs"
          disabled={pending}
          onClick={() => start(async () => { await setMyTimezone(deviceTz) })}
        >
          {deviceTz} 로 바꾸기
        </button>
        <button
          className="text-xs text-ink-soft underline"
          onClick={() => {
            localStorage.setItem(DISMISS_KEY, `${profileTz}>${deviceTz}`)
            setHidden(true)
          }}
        >
          그대로 둘게요
        </button>
      </div>
    </div>
  )
}
