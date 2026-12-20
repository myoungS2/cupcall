import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OrthographicCamera,
  PCFSoftShadowMap,
  Plane,
  Raycaster,
  Scene,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Look } from '@/lib/space/look'
import { BOARD, COLS, DOOR, PLANTS, ROWS, RUG, SEATS, SOFA, TABLE, TILE, UNLOCK_SPOTS, WINDOW, type Dir } from '@/lib/space/map'
import type { UnlockId } from '@/lib/space/unlocks'

/**
 * 가상 회의실을 위에서 비스듬히 내려다보는 작은 3D 방으로 그린다.
 * 지도 1칸 = 3D 1단위. 지도의 x 는 3D x, 지도의 y 는 3D z.
 * 모델 파일 없이 상자·원기둥·공 같은 기본 도형만 조합해서 바로 뜬다.
 */

export type Sign = 'live' | 'scheduled' | 'none'
export type PersonView = { x: number; y: number; dir: Dir; moving: boolean; seated: boolean }

const AZ_MIN = 0.12
const AZ_MAX = 1.25
const ZOOM_MIN = 1
const ZOOM_MAX = 2.4
const ELEVATION = 0.66
const DIR_ANGLE: Record<Dir, number> = { down: 0, right: Math.PI / 2, up: Math.PI, left: -Math.PI / 2 }

export function createSpaceScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFSoftShadowMap

  const scene = new Scene()
  const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 200)
  const view = { az: 0.5, zoom: 1, aspect: 1.6 }

  // 만든 도형·재질을 모아 뒀다가 한꺼번에 정리한다
  const geos: BufferGeometry[] = []
  const mats: Material[] = []
  const matCache = new Map<string, MeshLambertMaterial>()
  const mat = (color: string) => {
    let m = matCache.get(color)
    if (!m) {
      m = new MeshLambertMaterial({ color })
      matCache.set(color, m)
      mats.push(m)
    }
    return m
  }
  const mesh = (geo: BufferGeometry, material: Material, parent: Group | Scene, x: number, y: number, z: number, shadow: 'cast' | 'receive' | 'both' | 'none' = 'both') => {
    geos.push(geo)
    const m = new Mesh(geo, material)
    m.position.set(x, y, z)
    m.castShadow = shadow === 'cast' || shadow === 'both'
    m.receiveShadow = shadow === 'receive' || shadow === 'both'
    parent.add(m)
    return m
  }
  /** 상자. (x, z)는 가운데, y 는 바닥면 높이. */
  const box = (parent: Group | Scene, w: number, h: number, d: number, x: number, y: number, z: number, color: string, round = 0, shadow: 'cast' | 'receive' | 'both' | 'none' = 'both') =>
    mesh(round ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2, h / 2, d / 2)) : new BoxGeometry(w, h, d), mat(color), parent, x, y + h / 2, z, shadow)

  // ── 빛 ──
  scene.add(new AmbientLight('#ffffff', 0.9))
  scene.add(new HemisphereLight('#ffffff', '#dfe6d6', 0.9))
  const sun = new DirectionalLight('#fff4dd', 1.7)
  sun.position.set(17, 16, 15)
  sun.target.position.set(11, 0, 7.5)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -15
  sun.shadow.camera.right = 15
  sun.shadow.camera.top = 12
  sun.shadow.camera.bottom = -12
  sun.shadow.camera.far = 60
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.03
  scene.add(sun, sun.target)

  // ── 방 ──
  const X0 = 1
  const X1 = COLS - 1
  const Z0 = 2
  const Z1 = ROWS - 1
  const W = X1 - X0
  const D = Z1 - Z0
  const cx = (X0 + X1) / 2
  const WALL_H = 3.3

  box(scene, W + 0.3, 0.5, D + 0.3, cx - 0.15, -0.5, (Z0 + Z1) / 2 - 0.15, '#d9c59a', 0, 'receive') // 바닥 판
  box(scene, W, 0.02, D, cx, 0, (Z0 + Z1) / 2, '#ecdcb6', 0, 'receive')
  for (let z = Z0 + 1; z < Z1; z++) box(scene, W, 0.005, 0.03, cx, 0.02, z, '#dfcca0', 0, 'none') // 마루 줄

  box(scene, W + 0.3, WALL_H, 0.3, cx - 0.15, 0, Z0 - 0.15, '#dcefb8', 0, 'receive') // 뒷벽
  box(scene, 0.3, WALL_H, D, X0 - 0.15, 0, (Z0 + Z1) / 2, '#cfe6a2', 0, 'receive') // 왼쪽 벽
  box(scene, W, 0.22, 0.06, cx, 0, Z0 + 0.03, '#8fb85a', 0, 'none')
  box(scene, 0.06, 0.22, D, X0 + 0.03, 0, (Z0 + Z1) / 2, '#8fb85a', 0, 'none')

  // 러그
  const rx = RUG.x + RUG.w / 2
  const rz = RUG.y + RUG.h / 2 + 0.1
  box(scene, RUG.w, 0.04, RUG.h - 0.3, rx, 0.01, rz, '#9ad82b', 0.02, 'receive')
  box(scene, RUG.w - 0.5, 0.045, RUG.h - 0.8, rx, 0.012, rz, '#f3f7ec', 0, 'receive')

  // 문 앞 발판
  box(scene, DOOR.w - 0.3, 0.05, 0.7, DOOR.x + DOOR.w / 2, 0.01, Z1 - 0.45, '#e63b2e', 0.02, 'receive')

  // 안건 게시판
  const bx = BOARD.x + BOARD.w / 2
  box(scene, BOARD.w - 0.2, 1.7, 0.1, bx, 1.15, Z0 + 0.05, '#8a6a45', 0.03)
  box(scene, BOARD.w - 0.45, 1.45, 0.04, bx, 1.275, Z0 + 0.11, '#dcbd8c', 0, 'receive')
  const notes: [number, number, string][] = [
    [-1.35, 2.2, '#ffffff'],
    [-0.65, 2.05, '#ffe98a'],
    [0.05, 2.25, '#c8f07a'],
    [0.75, 2.1, '#ffffff'],
    [1.35, 2.25, '#ffc9c2'],
    [-1.0, 1.55, '#c8e6ff'],
    [-0.2, 1.5, '#ffffff'],
    [0.6, 1.5, '#ffe98a'],
  ]
  for (const [nx, ny, color] of notes) {
    box(scene, 0.42, 0.42, 0.02, bx + nx, ny - 0.21, Z0 + 0.14, color, 0, 'none')
    mesh(new SphereGeometry(0.045, 8, 6), mat('#e63b2e'), scene, bx + nx, ny + 0.15, Z0 + 0.17, 'none')
  }

  // 창문
  const wx = WINDOW.x + WINDOW.w / 2
  box(scene, WINDOW.w - 0.2, 1.8, 0.1, wx, 1.1, Z0 + 0.05, '#ffffff', 0.03)
  const sky = new MeshBasicMaterial({ color: '#bfe3f5' })
  mats.push(sky)
  mesh(new BoxGeometry(WINDOW.w - 0.5, 1.5, 0.02), sky, scene, wx, 2, Z0 + 0.11, 'none')
  box(scene, 0.08, 1.5, 0.05, wx, 1.25, Z0 + 0.12, '#ffffff', 0, 'none')
  box(scene, WINDOW.w - 0.5, 0.08, 0.05, wx, 1.96, Z0 + 0.12, '#ffffff', 0, 'none')
  box(scene, 0.9, 0.22, 0.02, wx - 0.9, 2.25, Z0 + 0.125, '#ffffff', 0.1, 'none')
  box(scene, 0.7, 0.18, 0.02, wx + 0.95, 1.55, Z0 + 0.125, '#ffffff', 0.08, 'none')

  // 벽시계 (빔프로젝터 화면이 생기면 옆으로 비켜 준다)
  const clock = new Group()
  const face = mesh(new CylinderGeometry(0.38, 0.38, 0.08, 24), mat('#ffffff'), clock, 0, 2.35, Z0 + 0.06)
  face.rotation.x = Math.PI / 2
  box(clock, 0.04, 0.24, 0.02, 0, 2.35, Z0 + 0.11, '#1f2a1c', 0, 'none')
  box(clock, 0.18, 0.04, 0.02, 0.08, 2.33, Z0 + 0.11, '#1f2a1c', 0, 'none')
  clock.position.x = 11
  scene.add(clock)

  // 왼쪽 벽 액자 (컵콜 색)
  box(scene, 0.06, 1.1, 1.5, X0 + 0.04, 1.5, 7.2, '#ffffff', 0.02)
  box(scene, 0.02, 0.8, 1.2, X0 + 0.08, 1.65, 7.2, '#e4f5c2', 0, 'none')
  mesh(new SphereGeometry(0.2, 12, 10), mat('#e63b2e'), scene, X0 + 0.1, 2.05, 7.2, 'none').scale.set(0.2, 1, 1)

  // 회의 테이블
  const tx = TABLE.x + TABLE.w / 2
  const tz = TABLE.y + TABLE.h / 2
  box(scene, TABLE.w - 0.2, 0.14, TABLE.h - 0.3, tx, 0.78, tz, '#c99a62', 0.06)
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) box(scene, 0.22, 0.78, 0.22, tx + dx * (TABLE.w / 2 - 0.5), 0, tz + dz * (TABLE.h / 2 - 0.5), '#9b6f3f', 0.04)

  // 테이블 위 실전화
  const cupGeo = new CylinderGeometry(0.2, 0.14, 0.34, 20)
  const rimGeo = new CylinderGeometry(0.2, 0.2, 0.03, 20)
  for (const s of [-1, 1]) {
    const cup = new Group()
    mesh(cupGeo, mat('#9ad82b'), cup, 0, 0, 0)
    mesh(rimGeo, mat('#5c9a06'), cup, 0, 0.17, 0, 'none')
    cup.position.set(tx + s * 0.95, 1.07, tz + 0.1)
    cup.rotation.z = s * 1.15
    scene.add(cup)
  }
  const thread = new CatmullRomCurve3([-0.72, -0.4, -0.15, 0.1, 0.4, 0.72].map((px, i) => new Vector3(tx + px, i === 0 || i === 5 ? 1.02 : 0.94, tz + 0.1 + (i % 2 ? 0.16 : -0.14) * (i === 0 || i === 5 ? 0 : 1))))
  mesh(new TubeGeometry(thread, 40, 0.022, 6), mat('#e63b2e'), scene, 0, 0, 0, 'cast')

  // 회의 상태 알림등
  const lampMat = new MeshBasicMaterial({ color: '#4f8a00' })
  mats.push(lampMat)
  box(scene, 0.16, 0.1, 0.16, tx + 2.3, 0.92, tz - 0.85, '#ffffff', 0.03)
  const lamp = mesh(new SphereGeometry(0.13, 16, 12), lampMat, scene, tx + 2.3, 1.12, tz - 0.85, 'none')
  let sign: Sign = 'none'

  // 의자
  for (const s of SEATS) {
    const chair = new Group()
    box(chair, 0.5, 0.36, 0.5, 0, 0, 0, '#b5483f', 0.05)
    box(chair, 0.72, 0.12, 0.72, 0, 0.36, 0, '#ee7a6f', 0.05)
    box(chair, 0.72, 0.62, 0.12, 0, 0.42, -0.34, '#b5483f', 0.05)
    chair.position.set(s.x + 0.5, 0, s.y + 0.6)
    chair.rotation.y = DIR_ANGLE[s.face]
    scene.add(chair)
  }

  // 화분
  const leaf = new IcosahedronGeometry(0.42, 1)
  for (const p of PLANTS) {
    const px = p.x + 0.5
    const pz = p.y + 0.5
    mesh(new CylinderGeometry(0.3, 0.22, 0.5, 14), mat('#c97b4a'), scene, px, 0.25, pz)
    mesh(leaf, mat('#5c9a06'), scene, px, 0.95, pz)
    mesh(leaf, mat('#9ad82b'), scene, px + 0.12, 1.35, pz + 0.05).scale.setScalar(0.72)
    mesh(leaf, mat('#7fc41c'), scene, px - 0.2, 1.1, pz + 0.18).scale.setScalar(0.55)
  }

  // 소파 (등받이 없는 긴 의자)
  const sx = SOFA.x + SOFA.w / 2
  const sz = SOFA.y + 0.5
  box(scene, SOFA.w - 0.1, 0.3, 0.9, sx, 0, sz, '#5a4bd0', 0.08)
  box(scene, SOFA.w / 2 - 0.15, 0.2, 0.8, sx - SOFA.w / 4 + 0.02, 0.28, sz, '#7d6ff0', 0.08)
  box(scene, SOFA.w / 2 - 0.15, 0.2, 0.8, sx + SOFA.w / 4 - 0.02, 0.28, sz, '#7d6ff0', 0.08)
  for (const s of [-1, 1]) box(scene, 0.28, 0.62, 0.9, sx + s * (SOFA.w / 2 - 0.14), 0, sz, '#5a4bd0', 0.1)

  // ── 포인트로 생기는 물건 (처음엔 숨겨 두고 setUnlocked 로 보인다) ──
  const extras = new Map<UnlockId, Group>()
  const extra = (id: UnlockId) => {
    const g = new Group()
    g.visible = false
    scene.add(g)
    extras.set(id, g)
    return g
  }
  const GOLD = '#e8b923'

  // 커피 머신: 왼쪽 벽에 붙은 작은 조리대
  {
    const g = extra('coffee')
    const c = UNLOCK_SPOTS.coffee
    const z = c.y + c.h / 2
    box(g, 0.8, 0.86, c.h - 0.1, X0 + 0.42, 0, z, '#f4f1ea', 0.05)
    box(g, 0.84, 0.06, c.h - 0.04, X0 + 0.42, 0.86, z, '#8a6a45', 0.02)
    box(g, 0.48, 0.62, 0.5, X0 + 0.36, 0.92, z - 0.35, '#2f3e5c', 0.06)
    box(g, 0.2, 0.08, 0.16, X0 + 0.66, 1.26, z - 0.35, '#1f2a1c', 0.02)
    mesh(new CylinderGeometry(0.07, 0.06, 0.13, 12), mat('#ffffff'), g, X0 + 0.66, 0.99, z - 0.35)
    for (const [dz, color] of [[0.25, '#e63b2e'], [0.5, '#9ad82b'], [0.75, '#ffffff']] as const)
      mesh(new CylinderGeometry(0.075, 0.065, 0.15, 12), mat(color), g, X0 + 0.48, 0.99, z + dz)
  }

  // 빔프로젝터: 뒷벽 스크린 + 테이블 위 프로젝터 + 빛줄기
  {
    const g = extra('projector')
    const tx = TABLE.x + TABLE.w / 2
    box(g, 3.9, 0.12, 0.16, tx, 2.92, Z0 + 0.1, '#4a4f5a', 0.04)
    box(g, 3.7, 1.75, 0.03, tx, 1.18, Z0 + 0.08, '#ffffff', 0, 'none')
    // 스크린 속 발표 자료
    box(g, 3.3, 0.2, 0.01, tx, 2.56, Z0 + 0.1, '#9ad82b', 0, 'none')
    for (const [dx, h, color] of [[-1.1, 0.5, '#3f8fd6'], [-0.6, 0.8, '#3f8fd6'], [-0.1, 0.65, '#3f8fd6'], [0.4, 1.0, '#e63b2e']] as const)
      box(g, 0.32, h, 0.01, tx + dx, 1.38, Z0 + 0.1, color, 0, 'none')
    box(g, 0.7, 0.07, 0.01, tx + 1.2, 2.2, Z0 + 0.1, '#c9cdd3', 0, 'none')
    box(g, 0.55, 0.07, 0.01, tx + 1.12, 2.0, Z0 + 0.1, '#c9cdd3', 0, 'none')
    box(g, 0.62, 0.07, 0.01, tx + 1.16, 1.8, Z0 + 0.1, '#c9cdd3', 0, 'none')
    const pz = TABLE.y + TABLE.h - 0.55
    box(g, 0.56, 0.22, 0.48, tx, 0.92, pz, '#4a4f5a', 0.06)
    const lens = mesh(new CylinderGeometry(0.09, 0.09, 0.08, 14), mat('#1f2a1c'), g, tx, 1.03, pz - 0.27)
    lens.rotation.x = Math.PI / 2
    const from = new Vector3(tx, 1.03, pz - 0.3)
    const to = new Vector3(tx, 2.05, Z0 + 0.12)
    const dir = to.clone().sub(from)
    const beamMat = new MeshBasicMaterial({ color: '#fff6c2', transparent: true, opacity: 0.16, depthWrite: false })
    mats.push(beamMat)
    const beam = mesh(new CylinderGeometry(1.15, 0.07, dir.length(), 4, 1, true), beamMat, g, (from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2, 'none')
    beam.rotation.set(Math.atan2(dir.z, dir.y), Math.PI / 4, 0, 'XYZ')
    beam.scale.set(1.55, 1, 0.75)
  }

  // 책장: 왼쪽 벽, 회의록 바인더가 꽂혀 있다
  {
    const g = extra('bookshelf')
    const b = UNLOCK_SPOTS.bookshelf
    const z = b.y + b.h / 2
    // 앞이 트인 칸막이 책장: 뒤판·옆판·지붕
    box(g, 0.08, 2.1, b.h - 0.1, X0 + 0.06, 0, z, '#8a6a45', 0.02)
    for (const s of [-1, 1]) box(g, 0.55, 2.1, 0.08, X0 + 0.3, 0, z + s * (b.h / 2 - 0.09), '#8a6a45', 0.02)
    box(g, 0.6, 0.08, b.h - 0.06, X0 + 0.3, 2.1, z, '#8a6a45', 0.02)
    const colors = ['#e63b2e', '#3f8fd6', '#9ad82b', '#f2a33a', '#ffffff', '#6c5ce7', '#2bb3a3']
    for (const [row, y] of [0.12, 0.8, 1.48].entries()) {
      box(g, 0.5, 0.05, b.h - 0.2, X0 + 0.34, y - 0.05, z, '#6f5233', 0, 'none')
      for (let i = 0; i < 9; i++) {
        if ((i + row) % 5 === 4) continue
        box(g, 0.36, 0.44 + ((i * 7 + row) % 3) * 0.06, 0.15, X0 + 0.38, y, z - 0.75 + i * 0.18, colors[(i + row * 3) % colors.length], 0, 'none')
      }
    }
  }

  // 전구 장식: 뒷벽 위쪽에 늘어진 줄
  const bulbs: Mesh[] = []
  {
    const g = extra('garland')
    const pts: Vector3[] = []
    const n = 40
    for (let i = 0; i <= n; i++) {
      const x = X0 + 0.3 + (i / n) * (W - 0.6)
      pts.push(new Vector3(x, 3.1 - 0.22 * Math.abs(Math.sin((i / n) * Math.PI * 5)), Z0 + 0.12))
    }
    mesh(new TubeGeometry(new CatmullRomCurve3(pts), 160, 0.012, 4), mat('#3a4636'), g, 0, 0, 0, 'none')
    const bulbGeo = new SphereGeometry(0.075, 10, 8)
    geos.push(bulbGeo)
    const colors = ['#ffd84a', '#e63b2e', '#9ad82b', '#3f8fd6', '#e2619f']
    for (let i = 2; i < n; i += 2) {
      const m = new MeshBasicMaterial({ color: colors[(i / 2) % colors.length] })
      mats.push(m)
      const bulb = new Mesh(bulbGeo, m)
      bulb.position.copy(pts[i]).add(new Vector3(0, -0.08, 0.02))
      g.add(bulb)
      bulbs.push(bulb)
    }
  }

  // 사무실 고양이: 소파 위에서 꾸벅꾸벅
  let catBody: Mesh | null = null
  {
    const g = extra('cat')
    const cx2 = SOFA.x + SOFA.w - 0.9
    const cz = SOFA.y + 0.5
    const fur = '#f2a33a'
    catBody = mesh(new SphereGeometry(0.3, 16, 12), mat(fur), g, cx2, 0.66, cz)
    catBody.scale.set(1.25, 0.72, 0.9)
    mesh(new SphereGeometry(0.17, 14, 10), mat(fur), g, cx2 - 0.3, 0.78, cz + 0.12)
    for (const s of [-1, 1]) {
      const ear = mesh(new ConeGeometry(0.06, 0.12, 4), mat('#d9822a'), g, cx2 - 0.3 + s * 0.08, 0.95, cz + 0.12)
      ear.rotation.z = -s * 0.3
      mesh(new SphereGeometry(0.018, 6, 4), mat('#1f2a1c'), g, cx2 - 0.3 + s * 0.06, 0.8, cz + 0.27)
    }
    const tail = new CatmullRomCurve3([new Vector3(cx2 + 0.3, 0.6, cz), new Vector3(cx2 + 0.42, 0.56, cz + 0.2), new Vector3(cx2 + 0.2, 0.53, cz + 0.32)])
    mesh(new TubeGeometry(tail, 12, 0.045, 6), mat('#d9822a'), g, 0, 0, 0)
  }

  // 황금 실전화 트로피
  {
    const g = extra('trophy')
    const t = UNLOCK_SPOTS.trophy
    const x = t.x + 0.5
    const z = t.y + 0.5
    box(g, 0.7, 0.9, 0.7, x, 0, z, '#f4f1ea', 0.05)
    box(g, 0.5, 0.12, 0.5, x, 0.9, z, '#4a4f5a', 0.03)
    for (const s of [-1, 1]) {
      const cup = new Group()
      mesh(new CylinderGeometry(0.15, 0.1, 0.26, 18), mat(GOLD), cup, 0, 0, 0)
      cup.position.set(x + s * 0.18, 1.2, z)
      cup.rotation.z = s * 0.5
      g.add(cup)
    }
    const thread = new CatmullRomCurve3([new Vector3(x - 0.12, 1.14, z), new Vector3(x - 0.04, 1.08, z + 0.06), new Vector3(x + 0.04, 1.12, z - 0.06), new Vector3(x + 0.12, 1.14, z)])
    mesh(new TubeGeometry(thread, 16, 0.015, 5), mat(GOLD), g, 0, 0, 0, 'none')
    box(g, 0.36, 0.14, 0.02, x, 0.5, z + 0.36, GOLD, 0, 'none')
  }

  const setUnlocked = (ids: readonly UnlockId[]) => {
    for (const [id, g] of extras) g.visible = ids.includes(id)
    clock.position.x = ids.includes('projector') ? 14.3 : 11
  }

  // ── 캐릭터: 동글동글한 몸에 직장인 옷과 소품을 입힌다 (앞이 +z) ──
  const bodyGeo = new CapsuleGeometry(0.27, 0.3, 6, 14)
  const headGeo = new SphereGeometry(0.33, 20, 16)
  const eyeGeo = new SphereGeometry(0.04, 8, 6)
  const legGeo = new CapsuleGeometry(0.085, 0.18, 4, 8)
  const armGeo = new CapsuleGeometry(0.07, 0.2, 4, 8)
  const hairTopGeo = new SphereGeometry(0.355, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)
  // 얼굴 쪽만 열어 둔 옆·뒷머리 (단발은 턱까지, 긴 머리는 어깨 아래까지)
  const hairSideGeo = (to: number) => new SphereGeometry(0.36, 20, 8, Math.PI * 0.94, Math.PI * 1.12, Math.PI * 0.3, Math.PI * to)
  const hairBobGeo = hairSideGeo(0.42)
  const hairLongGeo = hairSideGeo(0.5)
  const hairBackGeo = new RoundedBoxGeometry(0.5, 0.5, 0.16, 3, 0.07)
  const bunGeo = new SphereGeometry(0.15, 14, 10)
  const flat = (w: number, h: number, d = 0.02) => new BoxGeometry(w, h, d)
  const tieGeo = flat(0.075, 0.25)
  const knotGeo = flat(0.09, 0.06, 0.03)
  const collarGeo = flat(0.13, 0.06, 0.03)
  const stripGeo = flat(0.13, 0.36)
  const innerGeo = flat(0.1, 0.42)
  const buttonGeo = new SphereGeometry(0.022, 8, 6)
  const hoodGeo = new SphereGeometry(0.2, 14, 10)
  const pocketGeo = flat(0.26, 0.11, 0.03)
  const stringGeo = flat(0.02, 0.13)
  const cardGeo = flat(0.12, 0.15, 0.02)
  const cardTopGeo = flat(0.12, 0.035, 0.024)
  const lensGeo = new TorusGeometry(0.075, 0.014, 6, 18)
  const bridgeGeo = flat(0.1, 0.02, 0.02)
  geos.push(bodyGeo, headGeo, eyeGeo, legGeo, armGeo, hairTopGeo, hairBobGeo, hairLongGeo, hairBackGeo, bunGeo, tieGeo, knotGeo, collarGeo, stripGeo, innerGeo)
  geos.push(buttonGeo, hoodGeo, pocketGeo, stringGeo, cardGeo, cardTopGeo, lensGeo, bridgeGeo, cupGeo, rimGeo, leaf)

  type Avatar = { root: Group; legs: [Mesh, Mesh]; arms: [Mesh, Mesh]; angle: number }
  const avatars = new Map<string, Avatar>()
  const part = (geo: BufferGeometry, color: string, parent: Group, x: number, y: number, z: number, rz = 0) => {
    const m = new Mesh(geo, mat(color))
    m.position.set(x, y, z)
    m.rotation.z = rz
    m.castShadow = true
    parent.add(m)
    return m
  }
  const WHITE = '#fbfaf6'
  const build = (look: Look): Avatar => {
    const root = new Group()
    const pants = look.outfit === 'suit' ? look.color : '#2b3040'
    const legs: [Mesh, Mesh] = [part(legGeo, pants, root, -0.13, 0.17, 0), part(legGeo, pants, root, 0.13, 0.17, 0)]
    part(bodyGeo, look.color, root, 0, 0.66, 0)
    const arms: [Mesh, Mesh] = [part(armGeo, look.color, root, -0.32, 0.66, 0), part(armGeo, look.color, root, 0.32, 0.66, 0)]
    const tie = look.color === '#e63b2e' ? '#2f3e5c' : '#e63b2e'
    const F = 0.268 // 몸 앞면

    if (look.outfit === 'shirt' || look.outfit === 'suit') {
      if (look.outfit === 'suit') part(stripGeo, WHITE, root, 0, 0.75, F - 0.004)
      const collar = look.outfit === 'suit' || look.color !== '#f4f1ea' ? WHITE : '#dcd8cc'
      part(collarGeo, collar, root, -0.07, 0.92, F - 0.03, -0.45)
      part(collarGeo, collar, root, 0.07, 0.92, F - 0.03, 0.45)
      part(knotGeo, tie, root, 0, 0.885, F + 0.004)
      part(tieGeo, tie, root, 0, 0.74, F + 0.008)
    } else if (look.outfit === 'cardigan') {
      part(innerGeo, WHITE, root, 0, 0.7, F - 0.004)
      for (const y of [0.82, 0.7, 0.58]) part(buttonGeo, '#3a2f28', root, 0.075, y, F + 0.004)
    } else {
      const hood = part(hoodGeo, look.color, root, 0, 0.99, -0.17)
      hood.scale.set(1.35, 0.7, 0.9)
      part(pocketGeo, `#${new Color(look.color).multiplyScalar(0.8).getHexString()}`, root, 0, 0.52, F - 0.012)
      part(stringGeo, WHITE, root, -0.06, 0.84, F + 0.004)
      part(stringGeo, WHITE, root, 0.06, 0.84, F + 0.004)
    }

    if (look.badge) {
      // 왼쪽 가슴에 단 사원증 (목줄은 넥타이와 겹쳐 지저분해서 클립형으로)
      const badge = part(cardGeo, WHITE, root, -0.15, 0.7, F - 0.03)
      badge.rotation.y = -0.5
      const top = part(cardTopGeo, '#9ad82b', root, -0.15, 0.755, F - 0.026)
      top.rotation.y = -0.5
    }

    part(headGeo, look.skin, root, 0, 1.24, 0)
    part(hairTopGeo, look.hairColor, root, 0, 1.25, -0.02).rotation.x = -0.25
    if (look.hair === 'bob') part(hairBobGeo, look.hairColor, root, 0, 1.25, -0.01)
    if (look.hair === 'long') {
      part(hairLongGeo, look.hairColor, root, 0, 1.25, -0.01)
      part(hairBackGeo, look.hairColor, root, 0, 0.98, -0.25)
    }
    if (look.hair === 'bun') part(bunGeo, look.hairColor, root, 0, 1.62, -0.1)
    part(eyeGeo, '#1f2a1c', root, -0.12, 1.24, 0.31)
    part(eyeGeo, '#1f2a1c', root, 0.12, 1.24, 0.31)
    if (look.glasses) {
      part(lensGeo, '#1f2a1c', root, -0.12, 1.24, 0.325)
      part(lensGeo, '#1f2a1c', root, 0.12, 1.24, 0.325)
      part(bridgeGeo, '#1f2a1c', root, 0, 1.25, 0.33)
    }
    scene.add(root)
    return { root, legs, arms, angle: 0 }
  }
  const addPerson = (id: string, look: Look) => {
    if (!avatars.has(id)) avatars.set(id, build(look))
  }
  /** 차림을 바꾼다 (보던 방향은 그대로) */
  const setLook = (id: string, look: Look) => {
    const old = avatars.get(id)
    if (!old) return
    scene.remove(old.root)
    const next = build(look)
    next.angle = old.angle
    next.root.position.copy(old.root.position)
    next.root.rotation.y = old.angle
    avatars.set(id, next)
  }
  const removePerson = (id: string) => {
    const a = avatars.get(id)
    if (!a) return
    scene.remove(a.root)
    avatars.delete(id)
  }
  const updatePerson = (id: string, p: PersonView, time: number, dt: number) => {
    const a = avatars.get(id)
    if (!a) return
    const swing = p.moving ? Math.sin(time / 90) : 0
    a.root.position.set(p.x / TILE, (p.seated ? 0.2 : 0) + (p.moving ? Math.abs(swing) * 0.05 : 0), p.y / TILE - (p.seated ? 0.1 : 0))
    // 가까운 쪽으로 부드럽게 돌아선다
    let diff = DIR_ANGLE[p.dir] - a.angle
    diff = Math.atan2(Math.sin(diff), Math.cos(diff))
    a.angle += diff * Math.min(1, dt * 14)
    a.root.rotation.y = a.angle
    a.legs[0].visible = a.legs[1].visible = !p.seated
    a.legs[0].rotation.x = swing * 0.7
    a.legs[1].rotation.x = -swing * 0.7
    a.arms[0].rotation.x = -swing * 0.6
    a.arms[1].rotation.x = swing * 0.6
  }

  // ── 카메라 ──
  const center = new Vector3(11, 0.6, 7.6)
  const focus = center.clone()
  const target = new Vector3()
  const placeCamera = (followX: number, followZ: number) => {
    // 확대할수록 내 캐릭터를 따라간다
    const t = Math.min(1, (view.zoom - 1) / 0.7)
    target.set(center.x + (followX - center.x) * t, center.y, center.z + (followZ - center.z) * t)
    focus.lerp(target, 0.12)
    const ce = Math.cos(ELEVATION)
    camera.position.set(focus.x + 40 * Math.sin(view.az) * ce, focus.y + 40 * Math.sin(ELEVATION), focus.z + 40 * Math.cos(view.az) * ce)
    camera.lookAt(focus)
    const halfH = Math.max(8.2, 12.8 / view.aspect) / view.zoom
    camera.top = halfH
    camera.bottom = -halfH
    camera.left = -halfH * view.aspect
    camera.right = halfH * view.aspect
    camera.updateProjectionMatrix()
  }

  const raycaster = new Raycaster()
  const floor = new Plane(new Vector3(0, 1, 0), 0)
  const ndc = new Vector2()
  const hit = new Vector3()
  const proj = new Vector3()

  return {
    view,
    addPerson,
    setLook,
    setUnlocked,
    removePerson,
    updatePerson,
    setSign(next: Sign) {
      sign = next
    },
    setSize(width: number, height: number) {
      renderer.setSize(width, height, false)
      view.aspect = width / Math.max(1, height)
    },
    rotate(delta: number) {
      view.az = Math.min(AZ_MAX, Math.max(AZ_MIN, view.az + delta))
    },
    zoomBy(factor: number) {
      view.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.zoom * factor))
    },
    /** 화면의 한 점(0~1)이 가리키는 바닥 위치를 지도 좌표로 */
    pick(u: number, v: number) {
      ndc.set(u * 2 - 1, 1 - v * 2)
      raycaster.setFromCamera(ndc, camera)
      return raycaster.ray.intersectPlane(floor, hit) ? { x: hit.x * TILE, y: hit.z * TILE } : null
    },
    /** 3D 위치가 화면 어디에 보이는지 (0~1) */
    project(x: number, y: number, z: number) {
      proj.set(x, y, z).project(camera)
      return { u: (proj.x + 1) / 2, v: (1 - proj.y) / 2 }
    },
    render(time: number, followX: number, followY: number) {
      lamp.visible = sign !== 'none'
      if (sign !== 'none') lampMat.color.set(sign === 'scheduled' ? '#4f8a00' : time % 1000 < 500 ? '#e63b2e' : '#ffb3ac')
      if (extras.get('garland')?.visible) bulbs.forEach((b, i) => b.scale.setScalar(Math.floor(time / 600 + i) % 3 === 0 ? 0.75 : 1))
      if (catBody && extras.get('cat')?.visible) catBody.scale.y = 0.72 + Math.sin(time / 700) * 0.03
      placeCamera(followX / TILE, followY / TILE)
      renderer.render(scene, camera)
    },
    dispose() {
      for (const g of geos) g.dispose()
      for (const m of mats) m.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
    },
  }
}

export type SpaceScene = ReturnType<typeof createSpaceScene>
