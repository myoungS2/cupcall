'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { SEATS, SPAWN, TABLE, TILE, collides, findPath, setUnlockedSpots, zoneAt, type Dir, type ZoneKind } from '@/lib/space/map'
import { toLook, type Look } from '@/lib/space/look'
import { LookPicker } from './LookPicker'
import { TeamProgress } from './TeamProgress'
import { CallButton, useLobby } from './Lobby'
import { PushToggle } from '@/components/push/PushToggle'
import { STATUSES, toStatus, withStatus, type StatusId } from '@/lib/space/status'
import { unlockedAt, type UnlockId } from '@/lib/space/unlocks'
import { createSpaceScene, type SpaceScene } from './scene'

export type LobbyMeeting = { id: string; title: string; status: 'live' | 'scheduled'; when: string | null }

type Person = {
  id: string
  nickname: string
  x: number
  y: number
  tx: number // 다른 사람: 따라갈 목표 위치
  ty: number
  dir: Dir
  moving: boolean
  look: Look
  lookKey: string
  status: StatusId
  /** 귓속말 상대 (실전화 실로 이어진다) */
  whisperTo: string | null
}
type PosMsg = { id: string; x: number; y: number; dir: Dir; moving: boolean }
type ChatMsg = { id: string; nickname: string; text: string }
/** whisper: 귓속말이면 상대 이름 (내가 보냈으면 받는 사람, 받았으면 보낸 사람) */
type ChatLine = ChatMsg & { key: number; mine: boolean; whisper?: string }
const CHAT_MAX = 120
type PresenceMeta = { nickname: string; x: number; y: number; dir: Dir; look?: unknown; status?: unknown; whisperTo?: unknown }
/** 귓속말은 받는 사람만 듣는 채널로 보낸다. 다른 사람에게는 두 사람을 잇는 실만 보인다 */
const whisperTopic = (workspaceId: string, userId: string) => `whisper-${workspaceId}-${userId}`
const THREAD = '#e63b2e'
const CUP = '#9ad82b'

const SPEED = 78 // 1초에 움직이는 픽셀
const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  ㅈ: [0, -1],
  ㄴ: [0, 1],
  ㅁ: [-1, 0],
  ㅇ: [1, 0],
}

/** 내려다보는 작은 3D 로비. 걸어 다니다가 회의 테이블 의자에 앉으면 회의에 들어갈 수 있다. */
export function SpaceRoom({
  workspaceId,
  me,
  meeting,
  saveLook,
  points = 0,
}: {
  workspaceId: string
  me: { id: string; nickname: string; avatar?: unknown }
  meeting: LobbyMeeting | null
  /** 차림을 프로필에 저장하는 서버 액션 (없으면 이 화면에서만 바뀐다) */
  saveLook?: (look: Look) => Promise<{ error?: string } | void>
  /** 팀 포인트. 쌓일수록 회의실에 물건이 생긴다 */
  points?: number
}) {
  const router = useRouter()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const tagRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<SpaceScene | null>(null)
  const [unsupported, setUnsupported] = useState(false)
  const [look, setLook] = useState<Look>(() => toLook(me.avatar, me.id))
  const lookRef = useRef(look)
  const applyLookRef = useRef<((look: Look) => void) | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [saveNote, setSaveNote] = useState('')
  const [chat, setChat] = useState<ChatLine[]>([])
  const [draft, setDraft] = useState('')
  const sendChatRef = useRef<((text: string) => void) | null>(null)
  const sendWhisperRef = useRef<((to: string, text: string) => void) | null>(null)
  const [people, setPeople] = useState<{ id: string; nickname: string }[]>([])
  const [whisperTo, setWhisperTo] = useState<string | null>(null)
  const whisperRef = useRef<string | null>(null)
  const applyWhisperRef = useRef<((to: string | null) => void) | null>(null)
  // 상대가 나가면 귓속말을 끝낸다
  const target = whisperTo && people.some((p) => p.id === whisperTo) ? whisperTo : null
  useEffect(() => {
    whisperRef.current = target
    applyWhisperRef.current?.(target)
  }, [target])
  const threadsRef = useRef<SVGSVGElement>(null)
  const chatBoxRef = useRef<HTMLDivElement>(null)
  const lobby = useLobby()
  const [localStatus, setLocalStatus] = useState<StatusId>('none')
  const status = lobby?.status ?? localStatus
  const setStatus = lobby?.setStatus ?? setLocalStatus
  const statusRef = useRef(status)
  const applyStatusRef = useRef<((s: StatusId) => void) | null>(null)
  useEffect(() => {
    statusRef.current = status
    applyStatusRef.current?.(status)
  }, [status])
  const setInSpace = lobby?.setInSpace
  useEffect(() => {
    setInSpace?.(true)
    return () => setInSpace?.(false)
  }, [setInSpace])
  useEffect(() => {
    const box = chatBoxRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [chat])
  const [zone, setZone] = useState<ZoneKind | null>(null)
  const [here, setHere] = useState<string[]>([me.nickname])
  const [online, setOnline] = useState(false)

  const sign: 'live' | 'scheduled' | 'none' = meeting?.status ?? 'none'
  const signRef = useRef(sign)
  useEffect(() => {
    signRef.current = sign
  }, [sign])

  const unlocked = unlockedAt(points)
  const unlockedKey = unlocked.join(',')
  const unlockedRef = useRef(unlocked)
  useEffect(() => {
    const ids = unlockedKey ? (unlockedKey.split(',') as UnlockId[]) : []
    unlockedRef.current = ids
    setUnlockedSpots(ids)
    sceneRef.current?.setUnlocked(ids)
  }, [unlockedKey])

  const roomHref = meeting ? `/w/${workspaceId}/meetings/${meeting.id}/room` : null
  const actionHref = zone === 'seat' ? (roomHref ?? `/w/${workspaceId}/meetings/new`) : zone === 'board' ? `/w/${workspaceId}/board` : null
  const actionRef = useRef(actionHref)
  useEffect(() => {
    actionRef.current = actionHref
  }, [actionHref])

  useEffect(() => {
    const canvas = canvasRef.current
    const labels = labelsRef.current
    const wrap = wrapRef.current
    const threads = threadsRef.current
    if (!canvas || !labels || !wrap || !threads) return
    let scene: SpaceScene
    try {
      scene = createSpaceScene(canvas)
    } catch {
      // WebGL 을 못 쓰는 브라우저: 안내만 띄운다
      queueMicrotask(() => setUnsupported(true))
      return
    }
    sceneRef.current = scene
    scene.setSign(signRef.current)
    scene.setUnlocked(unlockedRef.current)
    const resize = new ResizeObserver(() => scene.setSize(wrap.clientWidth, wrap.clientHeight))
    resize.observe(wrap)
    scene.setSize(wrap.clientWidth, wrap.clientHeight)

    // 같이 들어와도 겹치지 않게 문 앞 발판 근처에 흩어져서 선다
    const spawn = { ...SPAWN }
    for (let i = 0; i < 8; i++) {
      const x = SPAWN.x + Math.round((Math.random() - 0.5) * 64)
      if (!collides(x, SPAWN.y)) {
        spawn.x = x
        break
      }
    }
    const self: Person = { id: me.id, nickname: me.nickname, ...spawn, tx: spawn.x, ty: spawn.y, dir: 'up', moving: false, look: lookRef.current, lookKey: '', status: statusRef.current, whisperTo: whisperRef.current }
    scene.addPerson(self.id, self.look)
    const others = new Map<string, Person>()
    const labelEls = new Map<string, HTMLSpanElement>()
    // 말풍선: 말한 사람 머리 위에 잠깐 떠 있다
    const bubbles = new Map<string, { el: HTMLSpanElement; timer: ReturnType<typeof setTimeout> }>()
    const say = (id: string, text: string, whisper = false) => {
      bubbles.get(id)?.el.remove()
      const b = bubbles.get(id)
      if (b) clearTimeout(b.timer)
      const el = document.createElement('span')
      el.textContent = whisper ? `🤫 ${text}` : text
      el.className = `absolute max-w-48 -translate-x-1/2 -translate-y-full rounded-2xl border-2 px-2 py-1 text-xs leading-4 break-words text-ink shadow-px-sm ${whisper ? 'border-dashed border-thread bg-[#fff1f0]' : 'border-ink bg-white'}`
      labels.appendChild(el)
      bubbles.set(id, { el, timer: setTimeout(() => (el.remove(), bubbles.delete(id)), 6000) })
    }
    let lineKey = 0
    const addLine = (m: ChatMsg, mine: boolean, whisper?: string) => setChat((c) => [...c.slice(-29), { ...m, key: ++lineKey, mine, whisper }])
    const held = new Set<string>()
    const names = () => [self, ...others.values()].map((p) => withStatus(p.nickname, p.status))
    let path: { x: number; y: number }[] = []
    let currentZone: ZoneKind | null = null

    // ── 실시간: 같은 공간 사람들과 위치 주고받기 ──
    const supabase = createClient()
    const channel = supabase.channel(`space-${workspaceId}`, { config: { broadcast: { self: false }, presence: { key: me.id } } })
    let joined = false
    const meta = (): PresenceMeta => ({ nickname: me.nickname, x: Math.round(self.x), y: Math.round(self.y), dir: self.dir, look: self.look, status: self.status, whisperTo: self.whisperTo })
    // 내게 오는 귓속말만 듣는 채널. 보낼 때는 상대 채널에 REST 로 한 번 보낸다(구독하지 않음)
    const inbox = supabase.channel(whisperTopic(workspaceId, me.id), { config: { broadcast: { self: false } } })
    const outboxes = new Map<string, ReturnType<typeof supabase.channel>>()
    applyWhisperRef.current = (to) => {
      if (self.whisperTo === to) return
      self.whisperTo = to
      if (joined) channel.track(meta())
    }
    sendWhisperRef.current = (to, raw) => {
      const text = raw.trim().slice(0, CHAT_MAX)
      const other = others.get(to)
      if (!text || !other) return
      let out = outboxes.get(to)
      if (!out) {
        out = supabase.channel(whisperTopic(workspaceId, to))
        outboxes.set(to, out)
      }
      const msg: ChatMsg = { id: me.id, nickname: me.nickname, text }
      say(me.id, text, true)
      addLine(msg, true, other.nickname)
      out.httpSend('whisper', msg).catch(() => addLine({ id: me.id, nickname: '안내', text: `${other.nickname}님에게 귓속말을 전하지 못했어요.` }, false))
    }
    inbox
      .on('broadcast', { event: 'whisper' }, ({ payload }) => {
        const m = payload as ChatMsg
        const from = m && others.get(m.id)
        // 같은 방에 있는 사람이 보낸 것만 받는다
        if (!from || typeof m.text !== 'string') return
        const text = m.text.slice(0, CHAT_MAX)
        say(m.id, text, true)
        addLine({ id: m.id, nickname: from.nickname, text }, false, from.nickname)
      })
      .subscribe()
    // 꾸미기에서 차림을 바꾸면 내 캐릭터와 다른 사람 화면에 바로 반영한다
    applyLookRef.current = (next) => {
      self.look = next
      scene.setLook(self.id, next)
      if (joined) channel.track(meta())
    }
    applyStatusRef.current = (next) => {
      if (self.status === next) return
      self.status = next
      if (joined) channel.track(meta())
      setHere(names())
    }
    sendChatRef.current = (raw) => {
      const text = raw.trim().slice(0, CHAT_MAX)
      if (!text) return
      const msg: ChatMsg = { id: me.id, nickname: me.nickname, text }
      if (joined) channel.send({ type: 'broadcast', event: 'chat', payload: msg })
      say(me.id, text)
      addLine(msg, true)
    }
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<PresenceMeta>()
        const ids = new Set(Object.keys(state))
        for (const id of ids) {
          if (id === me.id) continue
          const m = state[id][0]
          const lookKey = JSON.stringify(m.look ?? null)
          const known = others.get(id)
          const wt = typeof m.whisperTo === 'string' ? m.whisperTo : null
          if (known) {
            known.status = toStatus(m.status)
            known.whisperTo = wt
            if (known.lookKey !== lookKey) {
              known.look = toLook(m.look, id)
              known.lookKey = lookKey
              scene.setLook(id, known.look)
            }
            continue
          }
          const o: Person = { id, nickname: m.nickname, x: m.x, y: m.y, tx: m.x, ty: m.y, dir: m.dir, moving: false, look: toLook(m.look, id), lookKey, status: toStatus(m.status), whisperTo: wt }
          others.set(id, o)
          scene.addPerson(id, o.look)
        }
        for (const id of [...others.keys()]) {
          if (ids.has(id)) continue
          others.delete(id)
          scene.removePerson(id)
          labelEls.get(id)?.remove()
          labelEls.delete(id)
        }
        setHere(names())
        setPeople([...others.values()].map((o) => ({ id: o.id, nickname: o.nickname })))
      })
      .on('broadcast', { event: 'pos' }, ({ payload }) => {
        const p = payload as PosMsg
        const o = others.get(p.id)
        if (!o || p.id === me.id) return
        o.tx = p.x
        o.ty = p.y
        o.dir = p.dir
        o.moving = p.moving
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const m = payload as ChatMsg
        if (!m || typeof m.text !== 'string' || m.id === me.id) return
        const text = m.text.slice(0, CHAT_MAX)
        const nickname = others.get(m.id)?.nickname ?? String(m.nickname ?? '').slice(0, 30)
        if (others.has(m.id)) say(m.id, text)
        addLine({ id: m.id, nickname, text }, false)
      })
      .subscribe((status) => {
        joined = status === 'SUBSCRIBED'
        setOnline(joined)
        if (joined) channel.track(meta())
      })

    // 연결이 잠깐 끊겼다 다시 이어지면 '나 여기 있어요'(presence)를 다시 알려야 남에게 보인다.
    // 혹시 놓쳐도 15초마다, 그리고 탭으로 돌아올 때 다시 알린다.
    const keepAlive = setInterval(() => {
      if (joined) channel.track(meta())
    }, 15_000)
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (joined) channel.track(meta())
      else supabase.realtime.connect()
    }
    document.addEventListener('visibilitychange', onVisible)

    let lastSent = ''
    let wasMoving = false
    const sendTimer = setInterval(() => {
      if (!joined) return
      const msg: PosMsg = { id: me.id, x: Math.round(self.x), y: Math.round(self.y), dir: self.dir, moving: self.moving }
      const key = JSON.stringify(msg)
      if (key !== lastSent) {
        lastSent = key
        channel.send({ type: 'broadcast', event: 'pos', payload: msg })
      }
      // 멈췄을 때 자리 정보를 갱신해 둬야 나중에 들어온 사람이 내 위치를 안다
      if (wasMoving && !self.moving) channel.track(meta())
      wasMoving = self.moving
    }, 100)

    // ── 입력 ──
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))
    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key
      if (KEYS[k]) {
        held.add(k)
        path = []
        e.preventDefault()
      } else if ((e.key === 'Enter' || e.key === ' ') && actionRef.current && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) {
        e.preventDefault()
        router.push(actionRef.current)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => held.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)
    const onBlur = () => held.clear()

    // 짧게 누르면 그곳으로 걸어가고, 끌면 방을 돌려 본다
    let press: { x: number; y: number; dragged: boolean } | null = null
    const onPointerDown = (e: PointerEvent) => {
      press = { x: e.clientX, y: e.clientY, dragged: false }
      canvas.setPointerCapture(e.pointerId)
    }
    const onPointerMove = (e: PointerEvent) => {
      if (!press) return
      const dx = e.clientX - press.x
      if (!press.dragged && Math.hypot(dx, e.clientY - press.y) < 6) return
      press.dragged = true
      scene.rotate(-dx * 0.006)
      press.x = e.clientX
      press.y = e.clientY
    }
    const onPointerUp = (e: PointerEvent) => {
      const p = press
      press = null
      if (!p || p.dragged) return
      const r = canvas.getBoundingClientRect()
      const u = (e.clientX - r.left) / r.width
      const v = (e.clientY - r.top) / r.height
      // 의자는 바닥보다 높아서, 의자 그림을 누르면 그 의자로 간다
      const reach = 20 * scene.view.zoom
      let seat: (typeof SEATS)[number] | null = null
      let best = reach
      for (const s of SEATS) {
        const at = scene.project(s.x + 0.5, 0.5, s.y + 0.6)
        const d = Math.hypot((at.u - u) * r.width, (at.v - v) * r.height)
        if (d < best) {
          best = d
          seat = s
        }
      }
      const at = seat ? { x: seat.x * TILE + 8, y: seat.y * TILE + 8 } : scene.pick(u, v)
      if (at) path = findPath(self.x, self.y, at.x, at.y)
    }
    const onPointerCancel = () => {
      press = null
    }
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      scene.zoomBy(Math.exp(-e.deltaY * 0.0015))
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    canvas.addEventListener('pointerdown', onPointerDown)
    canvas.addEventListener('pointermove', onPointerMove)
    canvas.addEventListener('pointerup', onPointerUp)
    canvas.addEventListener('pointercancel', onPointerCancel)
    canvas.addEventListener('wheel', onWheel, { passive: false })

    // ── 매 프레임 ──
    const face = (dx: number, dy: number): Dir => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
    const placeLabel = (p: Person, mine: boolean) => {
      let el = labelEls.get(p.id)
      if (!el) {
        el = document.createElement('span')
        el.textContent = p.nickname
        el.className = `absolute -translate-x-1/2 -translate-y-full rounded-full px-1.5 py-px text-[11px] leading-4 font-bold whitespace-nowrap shadow-px-sm ${mine ? 'bg-ink text-white' : 'bg-white/95 text-ink'}`
        labels.appendChild(el)
        labelEls.set(p.id, el)
      }
      const text = withStatus(p.nickname, p.status)
      if (el.textContent !== text) el.textContent = text
      const at = scene.project(p.x / TILE, 1.75, p.y / TILE)
      el.style.left = `${at.u * 100}%`
      el.style.top = `${at.v * 100}%`
      const bubble = bubbles.get(p.id)?.el
      if (bubble) {
        bubble.style.left = `${at.u * 100}%`
        bubble.style.top = `calc(${at.v * 100}% - 22px)`
      }
    }

    // 실전화: 귓속말 중인 두 사람 손 사이에 빨간 실과 종이컵. 방 안 모두에게 보인다(내용은 안 보임)
    const SVG = 'http://www.w3.org/2000/svg'
    const strings = new Map<string, { path: SVGPathElement; cups: SVGPathElement[] }>()
    const cupPath = (x: number, y: number, flip: number) => {
      const w = 7
      return `M${x - w * flip},${y - 6} L${x + w * flip},${y - 6} L${x + 4.5 * flip},${y + 6} L${x - 4.5 * flip},${y + 6} Z`
    }
    const drawThreads = (people: Person[]) => {
      const byId = new Map(people.map((p) => [p.id, p]))
      const seen = new Set<string>()
      for (const p of people) {
        const q = p.whisperTo ? byId.get(p.whisperTo) : undefined
        if (!q) continue
        const key = [p.id, q.id].sort().join(':')
        if (seen.has(key)) continue
        seen.add(key)
        let s = strings.get(key)
        if (!s) {
          const path = document.createElementNS(SVG, 'path')
          path.setAttribute('fill', 'none')
          path.setAttribute('stroke', THREAD)
          path.setAttribute('stroke-width', '2.5')
          path.setAttribute('stroke-linecap', 'round')
          const cups = [0, 1].map(() => {
            const c = document.createElementNS(SVG, 'path')
            c.setAttribute('fill', CUP)
            c.setAttribute('stroke', '#2b2b2b')
            c.setAttribute('stroke-width', '1.5')
            c.setAttribute('stroke-linejoin', 'round')
            return c
          })
          threads.append(path, ...cups)
          s = { path, cups }
          strings.set(key, s)
        }
        const w = wrap.clientWidth
        const h = wrap.clientHeight
        const a = scene.project(p.x / TILE, 1.2, p.y / TILE)
        const b = scene.project(q.x / TILE, 1.2, q.y / TILE)
        const ax = a.u * w
        const ay = a.v * h
        const bx = b.u * w
        const by = b.v * h
        // 살짝 처진 실. 가까우면 더 처진다
        const dist = Math.hypot(bx - ax, by - ay)
        const sag = Math.max(8, 40 - dist * 0.08) + Math.sin(performance.now() / 500) * 2
        s.path.setAttribute('d', `M${ax},${ay} Q${(ax + bx) / 2},${(ay + by) / 2 + sag} ${bx},${by}`)
        s.cups[0].setAttribute('d', cupPath(ax, ay, 1))
        s.cups[1].setAttribute('d', cupPath(bx, by, 1))
      }
      for (const [key, s] of strings) {
        if (seen.has(key)) continue
        s.path.remove()
        s.cups.forEach((c) => c.remove())
        strings.delete(key)
      }
    }

    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      // 내 캐릭터. 방을 돌려 봐도 화면 기준 방향대로 움직인다.
      let ix = 0
      let iy = 0
      for (const k of held) {
        ix += KEYS[k][0]
        iy += KEYS[k][1]
      }
      const stepLen = SPEED * dt
      if (ix || iy) {
        const az = scene.view.az
        const dx = ix * Math.cos(az) + iy * Math.sin(az)
        const dy = -ix * Math.sin(az) + iy * Math.cos(az)
        const len = Math.hypot(dx, dy)
        const mx = (dx / len) * stepLen
        const my = (dy / len) * stepLen
        if (!collides(self.x + mx, self.y)) self.x += mx
        if (!collides(self.x, self.y + my)) self.y += my
        self.dir = face(dx, dy)
        self.moving = true
      } else if (path.length) {
        const t = path[0]
        const ddx = t.x - self.x
        const ddy = t.y - self.y
        const dist = Math.hypot(ddx, ddy)
        if (dist <= stepLen) {
          self.x = t.x
          self.y = t.y
          path.shift()
        } else {
          self.x += (ddx / dist) * stepLen
          self.y += (ddy / dist) * stepLen
          self.dir = face(ddx, ddy)
        }
        self.moving = path.length > 0
      } else self.moving = false

      const z = self.moving ? null : zoneAt(self.x, self.y)
      if (z) self.dir = z.face
      if ((z?.kind ?? null) !== currentZone) {
        currentZone = z?.kind ?? null
        setZone(currentZone)
      }

      // 다른 사람들: 받은 위치로 부드럽게 따라간다
      for (const o of others.values()) {
        const ox = o.tx - o.x
        const oy = o.ty - o.y
        const d = Math.hypot(ox, oy)
        if (d > 48) {
          o.x = o.tx
          o.y = o.ty
        } else if (d > 0.5) {
          const s = Math.min(d, SPEED * 1.3 * dt)
          o.x += (ox / d) * s
          o.y += (oy / d) * s
        }
      }

      const people = [self, ...others.values()]
      for (const p of people) scene.updatePerson(p.id, { ...p, seated: !p.moving && zoneAt(p.x, p.y)?.kind === 'seat' }, now, dt)
      scene.setSign(signRef.current)
      scene.render(now, self.x, self.y)
      drawThreads(people)
      for (const p of people) placeLabel(p, p === self)
      const tag = tagRef.current
      if (tag) {
        const at = scene.project(TABLE.x + TABLE.w / 2, 1.9, TABLE.y + TABLE.h / 2)
        tag.style.left = `${at.u * 100}%`
        tag.style.top = `${at.v * 100}%`
      }

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      clearInterval(sendTimer)
      clearInterval(keepAlive)
      document.removeEventListener('visibilitychange', onVisible)
      resize.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)
      canvas.removeEventListener('wheel', onWheel)
      supabase.removeChannel(channel)
      supabase.removeChannel(inbox)
      for (const out of outboxes.values()) supabase.removeChannel(out)
      labels.replaceChildren()
      threads.replaceChildren()
      sceneRef.current = null
      applyLookRef.current = null
      sendChatRef.current = null
      sendWhisperRef.current = null
      applyWhisperRef.current = null
      applyStatusRef.current = null
      for (const b of bubbles.values()) clearTimeout(b.timer)
      scene.dispose()
    }
  }, [workspaceId, me.id, me.nickname, router])

  function changeLook(next: Look) {
    setLook(next)
    lookRef.current = next
    applyLookRef.current?.(next)
    if (!saveLook) return
    if (saveTimer.current) clearTimeout(saveTimer.current)
    setSaveNote('')
    saveTimer.current = setTimeout(async () => {
      const r = await saveLook(next)
      setSaveNote(r?.error ?? '저장했어요')
    }, 600)
  }

  return (
    <div>
      <div ref={wrapRef} className="px-card relative aspect-[4/3] overflow-hidden bg-mist sm:aspect-[16/10]">
        <canvas
          ref={canvasRef}
          className="block size-full cursor-pointer touch-none"
          aria-label="가상 회의실. 방향키나 클릭으로 캐릭터를 움직이고, 끌어서 방을 돌려 봐요."
        />
        <svg ref={threadsRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
        <div ref={labelsRef} className="pointer-events-none absolute inset-0" aria-hidden />
        {unsupported && (
          <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-ink-soft">이 브라우저에서는 3D 화면을 그릴 수 없어요. 회의 탭에서 바로 회의에 들어갈 수 있어요.</p>
        )}

        {/* 테이블 위 회의 알림 */}
        <div ref={tagRef} className="pointer-events-none absolute -translate-x-1/2 -translate-y-full">
          {meeting && zone !== 'seat' && (
            <span className={`px-tag shadow-px-sm ${meeting.status === 'live' ? 'bg-thread text-white' : 'bg-cup text-ink'}`}>
              {meeting.status === 'live' ? '● 회의 중' : '예정'} · {meeting.title}
            </span>
          )}
        </div>

        {/* 확대·축소 */}
        <div className="absolute top-3 right-3 flex flex-col gap-1">
          <button className="px-btn size-8 p-0" aria-label="확대" onClick={() => sceneRef.current?.zoomBy(1.25)}>
            ＋
          </button>
          <button className="px-btn size-8 p-0" aria-label="축소" onClick={() => sceneRef.current?.zoomBy(0.8)}>
            －
          </button>
        </div>

        {/* 자리에 따라 뜨는 안내 */}
        {zone && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center px-3">
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-white/95 px-3 py-2 text-sm shadow-px">
              {zone === 'seat' ? (
                meeting ? (
                  <>
                    <span>
                      <b>{meeting.title}</b>
                      {meeting.when && <span className="text-ink-soft"> · {meeting.when}</span>}
                    </span>
                    <Link href={roomHref!} className="px-btn px-btn-thread">
                      {meeting.status === 'live' ? '▶ 진행 중인 회의 들어가기' : '▶ 회의 입장'}
                    </Link>
                  </>
                ) : (
                  <>
                    <span>예정된 회의가 없어요.</span>
                    <Link href={`/w/${workspaceId}/meetings/new`} className="px-btn px-btn-primary">
                      + 회의 잡기
                    </Link>
                  </>
                )
              ) : (
                <>
                  <span>안건 게시판 앞이에요.</span>
                  <Link href={`/w/${workspaceId}/board`} className="px-btn px-btn-primary">
                    📌 안건 보러 가기
                  </Link>
                </>
              )}
              <span className="hidden text-xs text-ink-soft sm:inline">Enter</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-soft">
        <span>방향키·WASD 또는 가고 싶은 곳을 눌러 움직여요. 끌면 방을 돌려 보고, 휠로 확대해요. 의자에 앉으면 회의에 들어갈 수 있어요.</span>
        <span className="ml-auto">
          <span className={`mr-1 inline-block size-2 rounded-full ${online ? 'bg-cup-deep' : 'bg-line'}`} aria-hidden />
          {online ? `지금 여기 ${here.length}명 · ${here.join(', ')}` : '연결이 끊겼어요 · 다시 잇는 중…'}
        </span>
        {lobby && <CallButton call={lobby.call} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="내 상태">
        <span className="mr-1 text-xs font-bold text-ink-soft">내 상태</span>
        {STATUSES.map((st) => (
          <button
            key={st.id}
            aria-pressed={status === st.id}
            onClick={() => setStatus(st.id)}
            title={st.id === 'focus' ? '집중 중에는 부르기 알림을 받지 않아요' : undefined}
            className={`rounded-full border px-2.5 py-1 text-xs font-bold ${status === st.id ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft'}`}
          >
            {st.emoji} {st.label}
          </button>
        ))}
      </div>
      <div className="mt-2">
        <PushToggle compact />
      </div>
      <section className="px-card mt-3 p-3" aria-label="로비 채팅">
        <div ref={chatBoxRef} className="max-h-36 space-y-1 overflow-y-auto text-sm" aria-live="polite">
          {chat.length === 0 ? (
            <p className="text-xs text-ink-soft">
              여기서 한 말은 같이 있는 사람 머리 위에 말풍선으로 떠요. 저장되지 않고, 지금 방에 있는 사람만 봐요. 귓속말 상대를 고르면 두 사람이 실전화로 이어지고, 그 사람만 내용을 봐요.
            </p>
          ) : (
            chat.map((l) =>
              l.whisper ? (
                <p key={l.key} className="rounded-lg bg-[#fff1f0] px-1.5 text-thread">
                  <b>🤫 {l.mine ? `${l.whisper}님에게` : `${l.whisper}님의 귓속말`}</b> <span className="break-words text-ink">{l.text}</span>
                </p>
              ) : (
                <p key={l.key}>
                  <b className={l.mine ? 'text-thread' : ''}>{l.nickname}</b> <span className="break-words">{l.text}</span>
                </p>
              ),
            )
          )}
        </div>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (target) sendWhisperRef.current?.(target, draft)
            else sendChatRef.current?.(draft)
            setDraft('')
          }}
        >
          <select
            className={`px-input w-auto max-w-32 shrink-0 ${target ? 'border-thread text-thread' : ''}`}
            value={target ?? ''}
            onChange={(e) => setWhisperTo(e.target.value || null)}
            aria-label="말할 상대"
          >
            <option value="">모두에게</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                🤫 {p.nickname}
              </option>
            ))}
          </select>
          <input
            className="px-input flex-1"
            value={draft}
            maxLength={CHAT_MAX}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={target ? `${people.find((p) => p.id === target)?.nickname}님에게만 귓속말…` : '한마디 하기…'}
            aria-label="채팅 입력"
          />
          <button className="px-btn px-btn-primary" disabled={!draft.trim()}>
            보내기
          </button>
        </form>
      </section>
      <TeamProgress workspaceId={workspaceId} points={points} />
      <LookPicker look={look} onChange={changeLook} note={saveNote} />
    </div>
  )
}
