'use client'

import Link from 'next/link'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { toStatus, withStatus, type StatusId } from '@/lib/space/status'

/**
 * 팀 공간 어느 화면에 있든 '지금 가상 회의실에 누가 있는지'를 알고, 회의실에서 부르면 알림을 받는다.
 * 채널 하나를 이 Provider 만 연다 (가상 회의실 화면은 setInSpace 로 '들어와 있음'만 알린다).
 */
type Lobby = {
  /** 지금 가상 회의실에 있는 다른 사람들 */
  inRoom: string[]
  setInSpace: (on: boolean) => void
  /** 팀원 모두에게 '가상 회의실로 와요' 알림. 보냈으면 true */
  call: () => boolean
  status: StatusId
  setStatus: (status: StatusId) => void
}
type Presence = { nickname: string; status?: StatusId }
type CallMsg = { id: string; nickname: string }

const LobbyContext = createContext<Lobby | null>(null)
export const useLobby = () => useContext(LobbyContext)

export function LobbyProvider({ workspaceId, me, children }: { workspaceId: string; me: { id: string; nickname: string }; children: ReactNode }) {
  const pathname = usePathname()
  const spaceHref = `/w/${workspaceId}/space`
  const onSpacePage = pathname === spaceHref
  // 영상 회의 중인 화면에는 띄우지 않는다
  const [inSpace, setInSpaceState] = useState(false)
  const quiet = onSpacePage || inSpace || /\/meetings\/[^/]+\/room$/.test(pathname)
  const onSpaceRef = useRef(quiet)
  const [inRoom, setInRoom] = useState<string[]>([])
  const [caller, setCaller] = useState<string | null>(null)
  const [hidePill, setHidePill] = useState(false)
  const [status, setStatusState] = useState<StatusId>('none')
  const statusRef = useRef<StatusId>('none')
  const statusKey = `cupcall:status:${me.id}`
  useEffect(() => {
    const saved = toStatus(localStorage.getItem(statusKey))
    statusRef.current = saved
    if (saved !== 'none') queueMicrotask(() => setStatusState(saved))
  }, [statusKey])
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null)
  const joinedRef = useRef(false)
  const inSpaceRef = useRef(false)
  useEffect(() => {
    onSpaceRef.current = quiet
  }, [quiet])

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase.channel(`lobby-${workspaceId}`, { config: { broadcast: { self: false }, presence: { key: me.id } } })
    channelRef.current = channel
    let hideTimer: ReturnType<typeof setTimeout> | null = null
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<Presence>()
        setInRoom(
          Object.entries(state)
            .filter(([id]) => id !== me.id)
            .map(([, metas]) => withStatus(metas[0]?.nickname ?? '누군가', toStatus(metas[0]?.status))),
        )
      })
      .on('broadcast', { event: 'call' }, ({ payload }) => {
        const m = payload as CallMsg
        // 집중 중이면 부르기 알림을 받지 않는다
        if (!m || m.id === me.id || onSpaceRef.current || statusRef.current === 'focus') return
        setCaller(String(m.nickname ?? '팀원').slice(0, 30))
        if (hideTimer) clearTimeout(hideTimer)
        hideTimer = setTimeout(() => setCaller(null), 60_000)
      })
      .subscribe((status) => {
        joinedRef.current = status === 'SUBSCRIBED'
        if (joinedRef.current && inSpaceRef.current) channel.track({ nickname: me.nickname, status: statusRef.current })
      })
    return () => {
      if (hideTimer) clearTimeout(hideTimer)
      joinedRef.current = false
      channelRef.current = null
      supabase.removeChannel(channel)
    }
  }, [workspaceId, me.id, me.nickname])

  const setInSpace = useCallback(
    (on: boolean) => {
      inSpaceRef.current = on
      setInSpaceState(on)
      const channel = channelRef.current
      if (!channel || !joinedRef.current) return
      if (on) channel.track({ nickname: me.nickname, status: statusRef.current })
      else channel.untrack()
    },
    [me.nickname],
  )
  const setStatus = useCallback(
    (next: StatusId) => {
      statusRef.current = next
      setStatusState(next)
      localStorage.setItem(statusKey, next)
      if (channelRef.current && joinedRef.current && inSpaceRef.current) channelRef.current.track({ nickname: me.nickname, status: next })
    },
    [me.nickname, statusKey],
  )
  const call = useCallback(() => {
    const channel = channelRef.current
    if (!channel || !joinedRef.current) return false
    channel.send({ type: 'broadcast', event: 'call', payload: { id: me.id, nickname: me.nickname } satisfies CallMsg })
    return true
  }, [me.id, me.nickname])

  const names = inRoom.length > 2 ? `${inRoom.slice(0, 2).join(', ')} 외 ${inRoom.length - 2}명` : inRoom.join(', ')

  return (
    <LobbyContext.Provider value={{ inRoom, setInSpace, call, status, setStatus }}>
      {children}
      {!quiet && (caller || (inRoom.length > 0 && !hidePill)) && (
        <div className="fixed right-4 bottom-4 z-40 max-w-[calc(100vw-2rem)]">
          {caller ? (
            <div role="alert" className="px-card flex items-center gap-3 bg-white p-3 text-sm shadow-px">
              <span className="text-2xl" aria-hidden>
                👋
              </span>
              <span>
                <b>{caller}</b>님이 가상 회의실로 불러요
              </span>
              <Link href={spaceHref} className="px-btn px-btn-primary" onClick={() => setCaller(null)}>
                같이 들어가기
              </Link>
              <button className="text-ink-soft" aria-label="알림 닫기" onClick={() => setCaller(null)}>
                ✕
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1 rounded-full bg-ink py-1.5 pr-2 pl-3 text-xs text-white shadow-px">
              <span className="mr-1 inline-block size-2 rounded-full bg-cup" aria-hidden />
              <Link href={spaceHref} className="font-bold">
                가상 회의실에 {names} · 들어가기 →
              </Link>
              <button className="ml-1 px-1 text-white/60" aria-label="숨기기" onClick={() => setHidePill(true)}>
                ✕
              </button>
            </div>
          )}
        </div>
      )}
    </LobbyContext.Provider>
  )
}

/** 가상 회의실에서 팀원을 부르는 버튼. 한 번 부르면 1분 쉰다. */
export function CallButton({ call }: { call: () => boolean }) {
  const [sentAt, setSentAt] = useState(0)
  const [now, setNow] = useState(0)
  useEffect(() => {
    if (!sentAt) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [sentAt])
  const left = sentAt ? Math.max(0, 60 - Math.floor((now - sentAt) / 1000)) : 0
  return (
    <button
      className="px-btn text-xs"
      disabled={left > 0}
      onClick={() => {
        if (call()) {
          const t = Date.now()
          setSentAt(t)
          setNow(t)
        }
      }}
      title="팀 공간의 다른 화면을 보고 있는 팀원에게 알림이 가요"
    >
      {left > 0 ? `👋 불렀어요 (${left}초)` : '👋 팀원 부르기'}
    </button>
  )
}
