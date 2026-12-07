'use client'

import { useEffect, useMemo, useState } from 'react'
import type { LocalVideoTrack } from 'livekit-client'
import { useLocalParticipant } from '@livekit/components-react'
import {
  BackgroundProcessor,
  supportsBackgroundProcessors,
  type BackgroundProcessorWrapper,
  type SwitchBackgroundProcessorOptions,
} from '@livekit/track-processors'

type Choice = { kind: 'none' } | { kind: 'blur' } | { kind: 'preset'; id: PresetId } | { kind: 'custom' }
type PresetId = 'mist' | 'thread' | 'sky' | 'night'

const CHOICE_KEY = 'cupcall.bg'
const CUSTOM_KEY = 'cupcall.bg.custom'
const PROCESSOR_NAME = 'cupcall-background'

const PRESETS: { id: PresetId; label: string }[] = [
  { id: 'mist', label: '연두' },
  { id: 'thread', label: '실전화' },
  { id: 'sky', label: '하늘' },
  { id: 'night', label: '밤' },
]

/** 가상 배경 이미지를 캔버스로 그려 만든다 (따로 파일을 두지 않음) */
function drawPreset(id: PresetId): string {
  const c = document.createElement('canvas')
  c.width = 1280
  c.height = 720
  const g = c.getContext('2d')!
  const grad = (a: string, b: string) => {
    const l = g.createLinearGradient(0, 0, 1280, 720)
    l.addColorStop(0, a)
    l.addColorStop(1, b)
    g.fillStyle = l
    g.fillRect(0, 0, 1280, 720)
  }
  const blob = (x: number, y: number, r: number, color: string) => {
    g.fillStyle = color
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  if (id === 'mist') {
    grad('#f3f7ec', '#e4f5c2')
    blob(160, 140, 180, 'rgba(154,216,43,0.25)')
    blob(1150, 620, 240, 'rgba(154,216,43,0.2)')
  } else if (id === 'thread') {
    grad('#ffffff', '#f3f7ec')
    g.strokeStyle = '#e63b2e'
    g.lineWidth = 6
    g.beginPath()
    for (let x = 140; x <= 1140; x += 10) g.lineTo(x, 200 + Math.sin(x / 60) * 18)
    g.stroke()
    blob(110, 200, 60, '#9ad82b')
    blob(1170, 200, 60, '#9ad82b')
  } else if (id === 'sky') {
    grad('#dff1ff', '#b9dcf7')
    blob(250, 180, 70, 'rgba(255,255,255,0.8)')
    blob(330, 170, 90, 'rgba(255,255,255,0.8)')
    blob(980, 260, 80, 'rgba(255,255,255,0.7)')
  } else {
    grad('#1f2a1c', '#0f1a22')
    for (let i = 0; i < 90; i++) blob((i * 397) % 1280, (i * 211) % 720, (i % 3) + 1, 'rgba(255,255,255,0.7)')
    blob(1080, 140, 50, '#f4f1c9')
  }
  return c.toDataURL('image/jpeg', 0.85)
}

function loadChoice(): Choice {
  try {
    const v = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? 'null') as Choice | null
    if (v?.kind === 'custom' && !localStorage.getItem(CUSTOM_KEY)) return { kind: 'none' }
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

export function BackgroundMenu() {
  const { cameraTrack } = useLocalParticipant()
  const track = cameraTrack?.track as LocalVideoTrack | undefined
  const supported = useMemo(() => supportsBackgroundProcessors(), [])
  const presets = useMemo(() => Object.fromEntries(PRESETS.map((p) => [p.id, drawPreset(p.id)])) as Record<PresetId, string>, [])
  const [choice, setChoice] = useState<Choice>(loadChoice)
  const [custom, setCustom] = useState<string | null>(() => localStorage.getItem(CUSTOM_KEY))
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 선택이 바뀌거나 카메라 트랙이 새로 생기면 처리기를 붙이거나 바꾼다
  useEffect(() => {
    if (!track || !supported) return
    const options: SwitchBackgroundProcessorOptions =
      choice.kind === 'blur'
        ? { mode: 'background-blur', blurRadius: 12 }
        : choice.kind === 'preset'
          ? { mode: 'virtual-background', imagePath: presets[choice.id] }
          : choice.kind === 'custom' && custom
            ? { mode: 'virtual-background', imagePath: custom }
            : { mode: 'disabled' }

    const run = async () => {
      const current = track.getProcessor() as BackgroundProcessorWrapper | undefined
      if (options.mode === 'disabled') {
        if (current) await track.stopProcessor()
      } else if (current?.name === PROCESSOR_NAME) {
        await current.switchTo(options)
      } else {
        await track.setProcessor(BackgroundProcessor(options, PROCESSOR_NAME))
      }
    }
    run().then(
      () => setError(null),
      () => setError('배경 효과를 켜지 못했어요.'),
    )
  }, [track, choice, custom, supported, presets])

  function pick(next: Choice) {
    setChoice(next)
    try {
      localStorage.setItem(CHOICE_KEY, JSON.stringify(next))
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
    `flex h-14 w-20 items-center justify-center overflow-hidden rounded-xl border-2 bg-mist bg-cover bg-center text-xs font-medium ${active ? 'border-thread' : 'border-transparent hover:border-line'}`

  return (
    <div className="relative">
      <button className="lk-button" aria-pressed={choice.kind !== 'none'} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        배경
      </button>
      {open && (
        <div className="absolute bottom-full left-1/2 z-20 mb-2 w-[19rem] -translate-x-1/2 rounded-2xl bg-paper p-3 text-ink shadow-xl">
          <p className="mb-2 font-display text-base">배경</p>
          {!track && <p className="mb-2 text-xs text-ink-soft">카메라를 켜면 적용돼요.</p>}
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
                title={p.label}
                aria-label={p.label}
                className={tile(choice.kind === 'preset' && choice.id === p.id)}
                style={{ backgroundImage: `url(${presets[p.id]})` }}
                onClick={() => pick({ kind: 'preset', id: p.id })}
              />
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
