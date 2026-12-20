'use client'

import { useEffect, useState } from 'react'
import { deletePushSubscription, savePushSubscription, sendTestPush } from '@/app/push-actions'

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''

type State = 'checking' | 'unsupported' | 'ios-install' | 'off' | 'on' | 'blocked'

function keyBytes(base64url: string) {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

/** 이 기기에서 컵콜 푸시 알림(팀원이 부를 때 등)을 받을지 켜고 끈다 */
export function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>('checking')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    let alive = true
    const set = (s: State) => alive && setState(s)
    ;(async () => {
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
      const standalone = window.matchMedia('(display-mode: standalone)').matches
      if (!PUBLIC_KEY || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        return set(ios && !standalone ? 'ios-install' : 'unsupported')
      }
      if (Notification.permission === 'denied') return set('blocked')
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      set(sub ? 'on' : 'off')
    })().catch(() => set('unsupported'))
    return () => {
      alive = false
    }
  }, [])

  async function turnOn() {
    setBusy(true)
    setNote('')
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setState(permission === 'denied' ? 'blocked' : 'off')
        return
      }
      await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      const reg = await navigator.serviceWorker.ready
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY) }))
      const r = await savePushSubscription(JSON.parse(JSON.stringify(sub)))
      if ('error' in r && r.error) {
        setNote(r.error)
        return
      }
      setState('on')
    } catch {
      setNote('알림을 켜지 못했어요. 잠시 후 다시 해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker.getRegistration('/')
      const sub = await reg?.pushManager.getSubscription()
      if (sub) {
        await deletePushSubscription(sub.endpoint)
        await sub.unsubscribe()
      }
      setState('off')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'checking') return null
  const text: Partial<Record<State, string>> = {
    unsupported: '이 브라우저에서는 푸시 알림을 받을 수 없어요.',
    'ios-install': '아이폰은 공유 버튼 → "홈 화면에 추가"로 컵콜을 설치한 뒤, 설치한 앱에서 알림을 켤 수 있어요.',
    blocked: '알림이 차단돼 있어요. 브라우저(또는 휴대폰) 설정에서 이 사이트 알림을 허용해 주세요.',
  }
  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? 'text-xs' : 'text-sm'}`}>
      {state === 'on' ? (
        <>
          <span>🔔 이 기기로 알림을 받고 있어요</span>
          {!compact && (
            <button
              className="px-btn text-xs"
              disabled={busy}
              onClick={async () => {
                setNote('')
                const r = await sendTestPush()
                setNote('error' in r && r.error ? r.error : '시험 알림을 보냈어요.')
              }}
            >
              시험 알림 보내기
            </button>
          )}
          <button className="px-btn text-xs" disabled={busy} onClick={turnOff}>
            끄기
          </button>
        </>
      ) : state === 'off' ? (
        <>
          <button className="px-btn px-btn-primary text-xs" disabled={busy} onClick={turnOn}>
            🔔 이 기기로 알림 받기
          </button>
          <span className="text-ink-soft">컵콜을 닫아 둬도 팀원이 부르면 알려 드려요.</span>
        </>
      ) : (
        <span className="text-ink-soft">{text[state]}</span>
      )}
      {note && <span className="text-ink-soft">{note}</span>}
    </div>
  )
}
