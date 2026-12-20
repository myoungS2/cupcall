'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { LocalVideoTrack } from 'livekit-client'
import { useLocalParticipant } from '@livekit/components-react'
import { ProcessorWrapper, supportsBackgroundProcessors } from '@livekit/track-processors'
import {
  CameraEffectsTransformer,
  drawDecoPreview,
  type BackgroundSetting,
  type DecoId,
  type EffectOptions,
} from './cameraEffects'

type Choice = { kind: 'none' } | { kind: 'blur' } | { kind: 'preset'; id: PresetId } | { kind: 'custom' }
type PresetId = 'office' | 'library' | 'lounge' | 'studio' | 'resort' | 'space'

const CHOICE_KEY = 'cupcall.bg'
const CUSTOM_KEY = 'cupcall.bg.custom'
const PROCESSOR_NAME = 'cupcall-effects'

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'office', label: '사무실' },
  { id: 'library', label: '서재' },
  { id: 'lounge', label: '라운지' },
  { id: 'studio', label: '스튜디오' },
  { id: 'resort', label: '휴양지' },
  { id: 'space', label: '우주' },
]

const DECO_KEY = 'cupcall.deco'
const DECOS: { id: DecoId; label: string }[] = [
  { id: 'cat', label: '고양이' },
  { id: 'bunny', label: '토끼' },
  { id: 'bear', label: '곰돌이' },
  { id: 'crown', label: '왕관' },
  { id: 'glasses', label: '안경' },
  { id: 'blush', label: '볼터치' },
]

const W = 1280
const H = 720

/** 늘 같은 그림이 나오도록 씨앗 있는 난수 */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

/** 카메라 배경답게 초점이 나간 것처럼 흐리게 한다 (가장자리가 비지 않게 조금 크게 그림) */
function soften(src: HTMLCanvasElement, px: number): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = W
  out.height = H
  const g = out.getContext('2d')!
  g.filter = `blur(${px}px)`
  g.drawImage(src, -px * 2, -px * 2, W + px * 4, H + px * 4)
  return out
}

function vignette(g: CanvasRenderingContext2D, strength: number) {
  const v = g.createRadialGradient(W / 2, H * 0.45, H * 0.35, W / 2, H * 0.45, W * 0.75)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(1, `rgba(0,0,0,${strength})`)
  g.fillStyle = v
  g.fillRect(0, 0, W, H)
}

function linear(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, stops: string[]) {
  const l = g.createLinearGradient(x0, y0, x1, y1)
  stops.forEach((c, i) => l.addColorStop(i / (stops.length - 1), c))
  return l
}

/** 밝은 사무실: 큰 창, 수납장, 화분 */
function drawOffice(g: CanvasRenderingContext2D) {
  g.fillStyle = linear(g, 0, 0, 0, H, ['#eeebe6', '#e2ddd5'])
  g.fillRect(0, 0, W, H)
  // 창
  g.fillStyle = linear(g, 0, 70, 0, 540, ['#ffffff', '#eef4f8', '#dfe9ef'])
  g.fillRect(660, 70, 560, 470)
  g.fillStyle = 'rgba(170,186,198,0.55)'
  g.fillRect(700, 330, 90, 210)
  g.fillRect(800, 280, 120, 260)
  g.fillRect(1080, 360, 140, 180)
  g.fillStyle = '#cfc9bf'
  for (const x of [652, 840, 1030, 1212]) g.fillRect(x, 64, 16, 484)
  g.fillRect(652, 300, 576, 12)
  g.fillRect(652, 60, 576, 16)
  g.fillRect(652, 536, 576, 16)
  // 창에서 드는 빛
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.beginPath()
  g.moveTo(660, 552)
  g.lineTo(1220, 552)
  g.lineTo(1000, H)
  g.lineTo(380, H)
  g.closePath()
  g.fill()
  // 바닥
  g.fillStyle = linear(g, 0, 560, 0, H, ['#c9b9a2', '#b19f86'])
  g.fillRect(0, 560, W, H - 560)
  // 벽 액자
  g.fillStyle = '#f7f4ef'
  g.fillRect(170, 150, 250, 180)
  g.fillStyle = '#c7b49a'
  g.fillRect(190, 170, 210, 140)
  g.fillStyle = '#9fae95'
  g.beginPath()
  g.arc(260, 250, 50, 0, Math.PI * 2)
  g.fill()
  // 수납장
  g.fillStyle = '#8d7760'
  g.fillRect(90, 440, 470, 150)
  g.fillStyle = '#a28b72'
  g.fillRect(84, 432, 482, 14)
  g.fillStyle = 'rgba(0,0,0,0.12)'
  g.fillRect(323, 452, 4, 136)
  // 화분
  g.fillStyle = '#e8e2d8'
  g.fillRect(150, 370, 70, 64)
  const leaf = (x: number, y: number, rx: number, ry: number, rot: number, c: string) => {
    g.fillStyle = c
    g.beginPath()
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
    g.fill()
  }
  leaf(160, 320, 22, 60, -0.5, '#5d7a4c')
  leaf(205, 310, 22, 66, 0.4, '#4e6a40')
  leaf(185, 290, 20, 70, 0.05, '#6a8a57')
  leaf(140, 350, 18, 44, -1.0, '#55703f')
  leaf(230, 345, 18, 44, 1.0, '#5d7a4c')
  // 탁상 조명
  g.fillStyle = '#3d3a36'
  g.fillRect(470, 360, 6, 74)
  g.fillStyle = '#f3e7cf'
  g.beginPath()
  g.moveTo(440, 360)
  g.lineTo(506, 360)
  g.lineTo(492, 320)
  g.lineTo(454, 320)
  g.closePath()
  g.fill()
  vignette(g, 0.12)
}

/** 따뜻한 서재: 책장 가득한 책 */
function drawLibrary(g: CanvasRenderingContext2D) {
  const rnd = seeded(7)
  g.fillStyle = '#3a2d24'
  g.fillRect(0, 0, W, H)
  const books = ['#7d4b3a', '#46604f', '#2f4a5e', '#a68a5b', '#6b3f4a', '#cbbd9e', '#4d4a45', '#8c6d4f', '#b8a07a', '#5b6f7c']
  const rows = [40, 210, 380, 550]
  const cols = [[30, 420], [440, 840], [860, 1250]]
  for (const [x0, x1] of cols) {
    g.fillStyle = '#2b2119'
    g.fillRect(x0, 20, x1 - x0, 700)
    for (const top of rows) {
      let x = x0 + 8
      while (x < x1 - 30) {
        const w = 14 + Math.floor(rnd() * 18)
        const h = 100 + Math.floor(rnd() * 42)
        if (rnd() < 0.08) {
          x += 30
          continue
        }
        g.fillStyle = books[Math.floor(rnd() * books.length)]
        g.fillRect(x, top + 150 - h, w, h)
        g.fillStyle = 'rgba(255,240,210,0.18)'
        g.fillRect(x, top + 150 - h + 16, w, 4)
        x += w + 2
      }
      g.fillStyle = '#5c4636'
      g.fillRect(x0 - 6, top + 150, x1 - x0 + 12, 16)
    }
    g.fillStyle = '#5c4636'
    g.fillRect(x0 - 10, 10, 14, 710)
    g.fillRect(x1 - 4, 10, 14, 710)
  }
  const light = g.createRadialGradient(380, 120, 40, 380, 120, 900)
  light.addColorStop(0, 'rgba(255,214,160,0.35)')
  light.addColorStop(1, 'rgba(255,214,160,0)')
  g.fillStyle = light
  g.fillRect(0, 0, W, H)
  vignette(g, 0.45)
}

/** 저녁 라운지: 따뜻한 조명 보케 */
function drawLounge(g: CanvasRenderingContext2D) {
  const rnd = seeded(21)
  g.fillStyle = linear(g, 0, 0, 0, H, ['#3a2f2a', '#2a2220', '#1f1a18'])
  g.fillRect(0, 0, W, H)
  const glow = g.createRadialGradient(900, 260, 20, 900, 260, 700)
  glow.addColorStop(0, 'rgba(255,190,120,0.30)')
  glow.addColorStop(1, 'rgba(255,190,120,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W
    const y = 60 + rnd() * 420
    const r = 14 + rnd() * 46
    const warm = rnd() < 0.75
    const a = 0.18 + rnd() * 0.35
    g.fillStyle = warm ? `rgba(255,${180 + Math.floor(rnd() * 50)},${110 + Math.floor(rnd() * 50)},${a})` : `rgba(255,245,225,${a})`
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  // 소파 등받이와 테이블 실루엣
  g.fillStyle = '#4a3226'
  g.fillRect(0, 520, 560, 200)
  g.fillStyle = '#5a3d2e'
  g.fillRect(0, 500, 540, 40)
  g.fillStyle = '#2a201b'
  g.fillRect(760, 560, 360, 18)
  g.fillRect(800, 578, 12, 142)
  g.fillRect(1068, 578, 12, 142)
  vignette(g, 0.35)
}

/** 사진 스튜디오 같은 차분한 회색 배경지 */
function drawStudio(g: CanvasRenderingContext2D) {
  const r = g.createRadialGradient(W / 2, H * 0.4, 40, W / 2, H * 0.4, W * 0.7)
  r.addColorStop(0, '#d9d7d3')
  r.addColorStop(0.55, '#b4b1ac')
  r.addColorStop(1, '#7c7974')
  g.fillStyle = r
  g.fillRect(0, 0, W, H)
}

/** 바닷가 휴양지: 하늘, 바다, 모래, 야자수 */
function drawResort(g: CanvasRenderingContext2D) {
  g.fillStyle = linear(g, 0, 0, 0, 360, ['#6cc3ef', '#a9def5', '#e3f5fb'])
  g.fillRect(0, 0, W, 360)
  const sun = g.createRadialGradient(930, 170, 10, 930, 170, 420)
  sun.addColorStop(0, 'rgba(255,250,225,0.95)')
  sun.addColorStop(0.15, 'rgba(255,245,210,0.6)')
  sun.addColorStop(1, 'rgba(255,245,210,0)')
  g.fillStyle = sun
  g.fillRect(0, 0, W, 460)
  g.fillStyle = 'rgba(255,255,255,0.75)'
  for (const [x, y, rx, ry] of [
    [240, 120, 140, 34],
    [340, 100, 110, 30],
    [600, 170, 120, 26],
  ]) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = linear(g, 0, 340, 0, 480, ['#1f9fb8', '#41c0c8', '#8fdcd3'])
  g.fillRect(0, 340, W, 140)
  g.fillStyle = 'rgba(255,255,255,0.35)'
  g.fillRect(760, 350, 340, 6)
  g.fillRect(820, 372, 240, 4)
  g.fillStyle = linear(g, 0, 470, 0, H, ['#f6e7c6', '#ecd5a6'])
  g.beginPath()
  g.moveTo(0, 480)
  g.quadraticCurveTo(640, 455, W, 485)
  g.lineTo(W, H)
  g.lineTo(0, H)
  g.closePath()
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.8)'
  g.lineWidth = 6
  g.beginPath()
  g.moveTo(0, 478)
  g.quadraticCurveTo(640, 452, W, 482)
  g.stroke()
  const palm = (x: number, base: number, lean: number, size: number) => {
    const topX = x + lean
    const topY = base - 520 * size
    g.strokeStyle = '#8a6a4a'
    g.lineWidth = 26 * size
    g.beginPath()
    g.moveTo(x, base)
    g.quadraticCurveTo(x + lean * 0.2, base - 300 * size, topX, topY)
    g.stroke()
    const fronds = [-2.9, -2.4, -1.9, -1.2, -0.7, -0.2, 0.3]
    fronds.forEach((a, i) => {
      const len = (230 + (i % 2) * 40) * size
      const ex = topX + Math.cos(a) * len
      const ey = topY + Math.sin(a) * len * 0.55 + 90 * size
      g.fillStyle = i % 2 ? '#2f7d4a' : '#3c9358'
      g.beginPath()
      g.moveTo(topX, topY)
      g.quadraticCurveTo((topX + ex) / 2, topY - 70 * size, ex, ey)
      g.quadraticCurveTo((topX + ex) / 2, topY + 10 * size, topX, topY)
      g.fill()
    })
  }
  palm(150, H + 20, 120, 1)
  palm(1180, H + 40, -90, 0.8)
}

/** 우주: 성운, 별, 고리 있는 행성 */
function drawSpace(g: CanvasRenderingContext2D) {
  const rnd = seeded(5)
  g.fillStyle = linear(g, 0, 0, W, H, ['#060a1c', '#0f0b2b', '#170d2e'])
  g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  for (const [x, y, r, c] of [
    [380, 300, 420, 'rgba(120,70,200,0.35)'],
    [560, 420, 320, 'rgba(230,80,160,0.22)'],
    [250, 200, 260, 'rgba(60,140,230,0.25)'],
    [820, 560, 380, 'rgba(70,60,190,0.22)'],
  ] as const) {
    const n = g.createRadialGradient(x, y, 0, x, y, r)
    n.addColorStop(0, c)
    n.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = n
    g.fillRect(0, 0, W, H)
  }
  for (let i = 0; i < 320; i++) {
    const x = rnd() * W
    const y = rnd() * H
    const big = rnd() < 0.06
    const r = big ? 1.6 + rnd() * 1.4 : 0.4 + rnd() * 1
    g.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.6})`
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    if (big) {
      const glow = g.createRadialGradient(x, y, 0, x, y, r * 7)
      glow.addColorStop(0, 'rgba(190,210,255,0.35)')
      glow.addColorStop(1, 'rgba(190,210,255,0)')
      g.fillStyle = glow
      g.fillRect(x - r * 7, y - r * 7, r * 14, r * 14)
    }
  }
  g.globalCompositeOperation = 'source-over'
  // 행성
  const px = 1010
  const py = 220
  const pr = 120
  const ring = (front: boolean) => {
    g.save()
    g.translate(px, py)
    g.rotate(-0.35)
    g.strokeStyle = 'rgba(240,210,180,0.7)'
    g.lineWidth = 10
    g.beginPath()
    g.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2)
    g.stroke()
    g.restore()
  }
  ring(false)
  const body = g.createRadialGradient(px - 45, py - 50, 10, px, py, pr)
  body.addColorStop(0, '#ffd7a8')
  body.addColorStop(0.5, '#e6957a')
  body.addColorStop(1, '#6a3b6e')
  g.fillStyle = body
  g.beginPath()
  g.arc(px, py, pr, 0, Math.PI * 2)
  g.fill()
  ring(true)
  g.fillStyle = linear(g, 160, 560, 220, 620, ['#cfd6e6', '#7c86a3'])
  g.beginPath()
  g.arc(190, 590, 38, 0, Math.PI * 2)
  g.fill()
}

/** 가상 배경 이미지를 캔버스로 그려 만든다 (따로 파일을 두지 않음) */
function drawPreset(id: PresetId): string {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const draw = {
    office: drawOffice,
    library: drawLibrary,
    lounge: drawLounge,
    studio: drawStudio,
    resort: drawResort,
    space: drawSpace,
  }[id]
  draw(g)
  const blur = { office: 9, library: 7, lounge: 12, studio: 0, resort: 6, space: 2 }[id]
  return (blur ? soften(c, blur) : c).toDataURL('image/jpeg', 0.88)
}

function loadChoice(): Choice {
  try {
    const v = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? 'null') as Choice | null
    if (v?.kind === 'custom' && !localStorage.getItem(CUSTOM_KEY)) return { kind: 'none' }
    // 예전 배경(연두·실전화·하늘·밤)을 골라 둔 경우
    if (v?.kind === 'preset' && !PRESETS.some((p) => p.id === v.id)) return { kind: 'none' }
    return v ?? { kind: 'none' }
  } catch {
    return { kind: 'none' }
  }
}

/** 올린 사진을 1280px 이하 JPEG 로 줄인다 (기기에 저장할 수 있게) */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / bitmap.width)
  const c = document.createElement('canvas')
  c.width = Math.round(bitmap.width * scale)
  c.height = Math.round(bitmap.height * scale)
  c.getContext('2d')!.drawImage(bitmap, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.85)
}

function loadDeco(): DecoId | null {
  const v = localStorage.getItem(DECO_KEY)
  return DECOS.some((d) => d.id === v) ? (v as DecoId) : null
}

export function BackgroundMenu() {
  const { cameraTrack } = useLocalParticipant()
  const track = cameraTrack?.track as LocalVideoTrack | undefined
  const supported = useMemo(() => supportsBackgroundProcessors(), [])
  const presets = useMemo(() => Object.fromEntries(PRESETS.map((p) => [p.id, drawPreset(p.id)])) as Record<PresetId, string>, [])
  const decoPreviews = useMemo(() => Object.fromEntries(DECOS.map((d) => [d.id, drawDecoPreview(d.id)])) as Record<DecoId, string>, [])
  const [choice, setChoice] = useState<Choice>(loadChoice)
  const [deco, setDeco] = useState<DecoId | null>(loadDeco)
  const [custom, setCustom] = useState<string | null>(() => localStorage.getItem(CUSTOM_KEY))
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const effects = useRef<{ track: LocalVideoTrack; transformer: CameraEffectsTransformer } | null>(null)

  // 선택이 바뀌거나 카메라 트랙이 새로 생기면 처리기를 붙이거나 바꾼다
  useEffect(() => {
    if (!track || !supported) return
    const background: BackgroundSetting =
      choice.kind === 'blur'
        ? { mode: 'blur', radius: 12 }
        : choice.kind === 'preset'
          ? { mode: 'image', path: presets[choice.id] }
          : choice.kind === 'custom' && custom
            ? { mode: 'image', path: custom }
            : { mode: 'none' }
    const options: EffectOptions = { background, deco }
    const fail = () => setError('효과를 켜지 못했어요. 잠시 뒤 다시 골라 주세요.')

    const run = async () => {
      const current = effects.current?.track === track && track.getProcessor()?.name === PROCESSOR_NAME ? effects.current : null
      if (background.mode === 'none' && !deco) {
        if (track.getProcessor()) await track.stopProcessor()
        effects.current = null
      } else if (current) {
        await current.transformer.update(options)
      } else {
        const transformer = new CameraEffectsTransformer(options, fail)
        effects.current = { track, transformer }
        await track.setProcessor(new ProcessorWrapper<EffectOptions, CameraEffectsTransformer>(transformer, PROCESSOR_NAME))
      }
    }
    run().then(() => setError(null), fail)
  }, [track, choice, deco, custom, supported, presets])

  function pick(next: Choice) {
    setChoice(next)
    try {
      localStorage.setItem(CHOICE_KEY, JSON.stringify(next))
    } catch {}
  }

  function pickDeco(next: DecoId | null) {
    setDeco(next)
    try {
      if (next) localStorage.setItem(DECO_KEY, next)
      else localStorage.removeItem(DECO_KEY)
    } catch {}
  }

  async function upload(file: File | undefined) {
    if (!file) return
    const url = await shrinkImage(file).catch(() => null)
    if (!url) return setError('사진을 읽지 못했어요.')
    setCustom(url)
    try {
      localStorage.setItem(CUSTOM_KEY, url)
    } catch {
      // 너무 크면 이번 회의에서만 쓴다
    }
    pick({ kind: 'custom' })
  }

  if (!supported) return null

  const tile = (active: boolean) =>
    `relative flex h-14 w-20 items-center justify-center overflow-hidden rounded-xl border-2 bg-mist bg-cover bg-center text-xs font-medium ${active ? 'border-thread' : 'border-transparent hover:border-line'}`
  const caption = (text: string) => (
    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/50 to-transparent pb-0.5 pt-2 text-[10px] text-white">{text}</span>
  )

  return (
    <div className="relative">
      <button className="lk-button" aria-pressed={choice.kind !== 'none' || !!deco} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        꾸미기
      </button>
      {open && (
        <div className="absolute bottom-full left-1/2 z-20 mb-2 max-h-[70vh] w-[19rem] -translate-x-1/2 overflow-y-auto rounded-2xl bg-paper p-3 text-ink shadow-xl">
          {!track && <p className="mb-2 text-xs text-ink-soft">카메라를 켜면 적용돼요.</p>}
          <p className="mb-2 font-display text-base">얼굴 장식</p>
          <div className="grid grid-cols-3 gap-2">
            <button className={tile(!deco)} onClick={() => pickDeco(null)}>
              없음
            </button>
            {DECOS.map((d) => (
              <button
                key={d.id}
                aria-label={d.label}
                className={tile(deco === d.id)}
                style={{ backgroundImage: `url(${decoPreviews[d.id]})` }}
                onClick={() => pickDeco(d.id)}
              >
                {caption(d.label)}
              </button>
            ))}
          </div>
          <p className="mb-2 mt-4 font-display text-base">배경</p>
          <div className="grid grid-cols-3 gap-2">
            <button className={tile(choice.kind === 'none')} onClick={() => pick({ kind: 'none' })}>
              없음
            </button>
            <button className={tile(choice.kind === 'blur')} onClick={() => pick({ kind: 'blur' })}>
              흐리게
            </button>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                aria-label={p.label}
                className={tile(choice.kind === 'preset' && choice.id === p.id)}
                style={{ backgroundImage: `url(${presets[p.id]})` }}
                onClick={() => pick({ kind: 'preset', id: p.id })}
              >
                {caption(p.label)}
              </button>
            ))}
            {custom && (
              <button
                aria-label="내 사진"
                className={tile(choice.kind === 'custom')}
                style={{ backgroundImage: `url(${custom})` }}
                onClick={() => pick({ kind: 'custom' })}
              />
            )}
            <label className={`${tile(false)} cursor-pointer`}>
              + 사진
              <input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            </label>
          </div>
          {error && <p className="mt-2 text-xs text-thread">{error}</p>}
        </div>
      )}
    </div>
  )
}
