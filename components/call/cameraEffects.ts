import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'
import {
  BackgroundTransformer,
  type UpdatableBackgroundOptions,
  type VideoTrackTransformer,
  type VideoTransformerInitOptions,
} from '@livekit/track-processors'

/**
 * 카메라 효과 한 묶음: 배경(흐리게·이미지)과 얼굴을 따라가는 장식.
 * LiveKit 트랙에는 처리기를 하나만 붙일 수 있어서, 배경 처리기를 안에 품고
 * 그 결과 위에 장식을 그린다. 장식이 영상 자체에 그려지므로 상대방에게도 보인다.
 */

export type BackgroundSetting = { mode: 'none' } | { mode: 'blur'; radius: number } | { mode: 'image'; path: string }
export type DecoId = 'cat' | 'bunny' | 'bear' | 'crown' | 'glasses' | 'blush'
export type EffectOptions = { background: BackgroundSetting; deco: DecoId | null }

// @livekit/track-processors 가 쓰는 버전과 맞춘다 (package.json 에서 같은 버전으로 고정)
const VISION_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'

type Pt = { x: number; y: number }
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

// 얼굴 랜드마크 번호 (MediaPipe Face Mesh)
const L = {
  top: 10, // 이마 위
  chin: 152,
  sideA: 234,
  sideB: 454,
  eyeA: [33, 133],
  eyeB: [362, 263],
  cheekA: 50,
  cheekB: 280,
}

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** 얼굴 점들을 받아 장식을 그린다. 얼굴 폭을 1로 두고, 얼굴 기울기를 따라 돌린 좌표계에서 그린다 */
export function drawDeco(g: Ctx2D, id: DecoId, P: (i: number) => Pt) {
  const top = P(L.top)
  const chin = P(L.chin)
  const s = Math.hypot(P(L.sideB).x - P(L.sideA).x, P(L.sideB).y - P(L.sideA).y)
  if (!s) return
  // 이마→턱 방향이 '아래'가 되도록 돌린다 (거울 모드여도 뒤집히지 않음)
  const angle = Math.atan2(chin.y - top.y, chin.x - top.x) - Math.PI / 2
  const local = (at: Pt, draw: () => void) => {
    g.save()
    g.translate(at.x, at.y)
    g.rotate(angle)
    g.scale(s, s)
    g.lineJoin = 'round'
    g.lineCap = 'round'
    draw()
    g.restore()
  }
  const both = (draw: (side: 1 | -1) => void) => {
    draw(-1)
    draw(1)
  }
  const fill = (c: string) => {
    g.fillStyle = c
    g.fill()
  }

  if (id === 'cat') {
    local(top, () =>
      both((k) => {
        g.beginPath()
        g.moveTo(k * 0.12, -0.2)
        g.quadraticCurveTo(k * 0.3, -0.5, k * 0.4, -0.6)
        g.quadraticCurveTo(k * 0.48, -0.3, k * 0.47, -0.04)
        g.closePath()
        g.lineWidth = 0.05
        g.strokeStyle = '#f2b071'
        g.stroke()
        fill('#f6c28b')
        g.beginPath()
        g.moveTo(k * 0.2, -0.2)
        g.quadraticCurveTo(k * 0.32, -0.42, k * 0.39, -0.5)
        g.quadraticCurveTo(k * 0.43, -0.3, k * 0.42, -0.1)
        g.closePath()
        fill('#ffc2cf')
      }),
    )
  } else if (id === 'bunny') {
    local(top, () =>
      both((k) => {
        g.save()
        g.translate(k * 0.2, -0.6)
        g.rotate(k * 0.18)
        g.beginPath()
        g.ellipse(0, 0, 0.11, 0.36, 0, 0, Math.PI * 2)
        g.lineWidth = 0.02
        g.strokeStyle = '#eadede'
        g.stroke()
        fill('#ffffff')
        g.beginPath()
        g.ellipse(0, 0.03, 0.055, 0.27, 0, 0, Math.PI * 2)
        fill('#ffc6d3')
        g.restore()
      }),
    )
  } else if (id === 'bear') {
    local(top, () =>
      both((k) => {
        g.beginPath()
        g.arc(k * 0.4, -0.28, 0.17, 0, Math.PI * 2)
        fill('#8a5a3b')
        g.beginPath()
        g.arc(k * 0.4, -0.28, 0.09, 0, Math.PI * 2)
        fill('#d9a77a')
      }),
    )
  } else if (id === 'crown') {
    local(top, () => {
      const pts: [number, number][] = [
        [-0.3, -0.12],
        [-0.35, -0.46],
        [-0.17, -0.3],
        [0, -0.54],
        [0.17, -0.3],
        [0.35, -0.46],
        [0.3, -0.12],
      ]
      g.beginPath()
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.closePath()
      const gold = g.createLinearGradient(0, -0.54, 0, -0.12)
      gold.addColorStop(0, '#ffe58a')
      gold.addColorStop(1, '#f2b631')
      g.lineWidth = 0.03
      g.strokeStyle = '#d99a1e'
      g.stroke()
      g.fillStyle = gold
      g.fill()
      for (const [x, y, c] of [
        [-0.35, -0.46, '#ff6b8b'],
        [0, -0.54, '#5ec8f2'],
        [0.35, -0.46, '#ff6b8b'],
      ] as const) {
        g.beginPath()
        g.arc(x, y, 0.035, 0, Math.PI * 2)
        fill(c)
      }
      g.beginPath()
      g.arc(0, -0.22, 0.045, 0, Math.PI * 2)
      fill('#ff6b8b')
    })
  } else if (id === 'glasses') {
    const ea = mid(P(L.eyeA[0]), P(L.eyeA[1]))
    const eb = mid(P(L.eyeB[0]), P(L.eyeB[1]))
    const half = Math.hypot(eb.x - ea.x, eb.y - ea.y) / 2 / s
    const r = Math.min(0.16, half * 0.78)
    local(mid(ea, eb), () => {
      g.lineWidth = 0.028
      g.strokeStyle = '#e8577a'
      both((k) => {
        g.beginPath()
        g.arc(k * half, 0, r, 0, Math.PI * 2)
        g.fillStyle = 'rgba(255,190,210,0.18)'
        g.fill()
        g.stroke()
        g.beginPath()
        g.moveTo(k * (half + r), -0.01)
        g.lineTo(k * 0.5, -0.03)
        g.stroke()
      })
      g.beginPath()
      g.moveTo(-(half - r), -0.01)
      g.quadraticCurveTo(0, -0.06, half - r, -0.01)
      g.stroke()
    })
  } else if (id === 'blush') {
    for (const c of [P(L.cheekA), P(L.cheekB)]) {
      local(c, () => {
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, 0.12)
        grad.addColorStop(0, 'rgba(255,110,140,0.5)')
        grad.addColorStop(1, 'rgba(255,110,140,0)')
        g.fillStyle = grad
        g.beginPath()
        g.ellipse(0, 0, 0.12, 0.08, 0, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = 'rgba(255,90,120,0.7)'
        g.lineWidth = 0.012
        for (const x of [-0.045, 0, 0.045]) {
          g.beginPath()
          g.moveTo(x + 0.015, -0.025)
          g.lineTo(x - 0.015, 0.025)
          g.stroke()
        }
      })
    }
  }
}

/** 메뉴 칸에 보여 줄 작은 그림: 동그란 얼굴 위에 장식 */
export function drawDecoPreview(id: DecoId): string {
  const c = document.createElement('canvas')
  c.width = 120
  c.height = 84
  const g = c.getContext('2d')!
  g.fillStyle = '#f3f7ec'
  g.fillRect(0, 0, 120, 84)
  const cx = 60
  const cy = 60
  const r = 18
  g.fillStyle = '#f6d7c3'
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#3a2e2a'
  for (const x of [cx - 7, cx + 7]) {
    g.beginPath()
    g.arc(x, cy - 2, 1.8, 0, Math.PI * 2)
    g.fill()
  }
  g.strokeStyle = '#3a2e2a'
  g.lineWidth = 1.4
  g.beginPath()
  g.arc(cx, cy + 4, 4, 0.2, Math.PI - 0.2)
  g.stroke()
  const fake: Record<number, Pt> = {
    [L.top]: { x: cx, y: cy - r * 0.75 }, // 실제 얼굴의 10번 점은 머리카락 아래 이마
    [L.chin]: { x: cx, y: cy + r },
    [L.sideA]: { x: cx - r, y: cy },
    [L.sideB]: { x: cx + r, y: cy },
    [L.eyeA[0]]: { x: cx - 10, y: cy - 2 },
    [L.eyeA[1]]: { x: cx - 4, y: cy - 2 },
    [L.eyeB[0]]: { x: cx + 4, y: cy - 2 },
    [L.eyeB[1]]: { x: cx + 10, y: cy - 2 },
    [L.cheekA]: { x: cx - 10, y: cy + 5 },
    [L.cheekB]: { x: cx + 10, y: cy + 5 },
  }
  drawDeco(g, id, (i) => fake[i])
  return c.toDataURL()
}

function backgroundOptions(b: BackgroundSetting): UpdatableBackgroundOptions {
  if (b.mode === 'blur') return { blurRadius: b.radius, imagePath: undefined, backgroundDisabled: false }
  if (b.mode === 'image') return { imagePath: b.path, blurRadius: undefined, backgroundDisabled: false }
  return { imagePath: undefined, backgroundDisabled: true }
}

export class CameraEffectsTransformer implements VideoTrackTransformer<EffectOptions> {
  transformer?: TransformStream
  options: EffectOptions
  onError?: (err: unknown) => void

  private canvas?: OffscreenCanvas | HTMLCanvasElement
  private ctx: Ctx2D | null = null
  private input?: HTMLVideoElement
  private alive = false

  private bg?: BackgroundTransformer
  private bgReady = false
  private bgLoading?: Promise<void>

  private face?: FaceLandmarker
  private faceLoading?: Promise<void>
  private points: Pt[] | null = null
  private missed = 0

  constructor(options: EffectOptions, onError?: (err: unknown) => void) {
    this.options = options
    this.onError = onError
  }

  async init({ outputCanvas, inputElement }: VideoTransformerInitOptions) {
    this.canvas = outputCanvas
    this.ctx = null
    this.input = inputElement
    this.alive = true
    this.transformer = new TransformStream({
      transform: (frame, controller) => this.transform(frame, controller),
    })
    await this.prepare()
  }

  async restart(opts: VideoTransformerInitOptions) {
    await this.destroy()
    await this.init(opts)
  }

  async update(options: EffectOptions) {
    this.options = options
    if (!options.deco) this.points = null
    await this.prepare()
  }

  async destroy() {
    this.alive = false
    const bg = this.bg
    this.bg = undefined
    this.bgReady = false
    this.bgLoading = undefined
    await bg?.destroy()
    this.face?.close()
    this.face = undefined
    this.points = null
    this.ctx = null
  }

  /** 지금 고른 효과에 필요한 것만 불러온다 (얼굴 인식 모델은 장식을 처음 고를 때 받음) */
  private async prepare() {
    if (!this.alive) return
    try {
      await Promise.all([
        this.options.background.mode !== 'none' ? this.ensureBackground() : undefined,
        this.options.deco ? this.ensureFace() : undefined,
      ])
      if (this.bg && this.bgReady && this.options.background.mode !== 'none') {
        await this.bg.update(backgroundOptions(this.options.background))
      }
    } catch (err) {
      this.onError?.(err)
    }
  }

  private ensureBackground() {
    if (this.bg || !this.input) return this.bgLoading
    const bg = new BackgroundTransformer(backgroundOptions(this.options.background))
    this.bg = bg
    this.bgLoading = bg.init({ outputCanvas: new OffscreenCanvas(1, 1), inputElement: this.input }).then(
      () => {
        if (this.bg === bg) this.bgReady = true
      },
      (err) => {
        if (this.bg === bg) this.bg = undefined
        throw err
      },
    )
    return this.bgLoading
  }

  private ensureFace() {
    if (this.face) return
    this.faceLoading ??= (async () => {
      const files = await FilesetResolver.forVisionTasks(VISION_WASM)
      const make = (delegate: 'GPU' | 'CPU') =>
        FaceLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate },
          runningMode: 'VIDEO',
          numFaces: 1,
        })
      const face = await make('GPU').catch(() => make('CPU'))
      if (!this.alive) return face.close()
      this.face = face
    })().finally(() => {
      this.faceLoading = undefined
    })
    return this.faceLoading
  }

  /** 얼굴 점을 찾고, 떨림이 덜하도록 앞 프레임과 섞는다 */
  private track(frame: VideoFrame, w: number, h: number) {
    const lm = this.face!.detectForVideo(frame, performance.now()).faceLandmarks[0]
    if (!lm) {
      // 잠깐 놓친 건 넘어가고, 계속 없으면 장식을 내린다
      if (++this.missed > 6) this.points = null
      return
    }
    this.missed = 0
    const prev = this.points
    this.points = lm.map((p, i) => {
      const x = p.x * w
      const y = p.y * h
      const q = prev?.[i]
      return q ? { x: q.x + (x - q.x) * 0.55, y: q.y + (y - q.y) * 0.55 } : { x, y }
    })
  }

  async transform(frame: VideoFrame, controller: TransformStreamDefaultController<VideoFrame>) {
    if (!(frame instanceof VideoFrame) || frame.codedWidth === 0 || frame.codedHeight === 0) {
      frame?.close?.()
      return
    }
    const w = frame.displayWidth
    const h = frame.displayHeight
    const timestamp = frame.timestamp
    const deco = this.options.deco
    const bg = this.options.background.mode !== 'none' && this.bgReady ? this.bg : undefined
    const decorate = !!deco && !!this.face

    if (!bg && !decorate) {
      controller.enqueue(frame)
      return
    }

    if (decorate) {
      try {
        this.track(frame, w, h)
      } catch {
        this.points = null
      }
    }

    // 배경 처리기는 원본 프레임을 닫고 새 프레임을 내놓는다
    let source: VideoFrame | undefined = frame
    if (bg) {
      const out: VideoFrame[] = []
      await bg.transform(frame, { enqueue: (f: VideoFrame) => out.push(f) } as unknown as TransformStreamDefaultController<VideoFrame>)
      source = out.pop()
      out.forEach((f) => f.close())
      if (!source) return
    }

    const pts = this.points
    const canvas = this.canvas
    if (!deco || !pts || !canvas) {
      controller.enqueue(source)
      return
    }
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    this.ctx ??= canvas.getContext('2d') as Ctx2D | null
    if (!this.ctx) {
      controller.enqueue(source)
      return
    }
    this.ctx.drawImage(source, 0, 0, w, h)
    source.close()
    drawDeco(this.ctx, deco, (i) => pts[i])
    controller.enqueue(new VideoFrame(canvas, { timestamp }))
  }
}
