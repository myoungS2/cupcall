import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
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
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { BOARD, COLS, DOOR, PLANTS, ROWS, RUG, SEATS, SOFA, TABLE, TILE, WINDOW, type Dir } from '@/lib/space/map'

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

  // 벽시계
  const clock = mesh(new CylinderGeometry(0.38, 0.38, 0.08, 24), mat('#ffffff'), scene, 11, 2.35, Z0 + 0.06)
  clock.rotation.x = Math.PI / 2
  box(scene, 0.04, 0.24, 0.02, 11, 2.35, Z0 + 0.11, '#1f2a1c', 0, 'none')
  box(scene, 0.18, 0.04, 0.02, 11.08, 2.33, Z0 + 0.11, '#1f2a1c', 0, 'none')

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

  // ── 캐릭터 ──
  const bodyGeo = new CapsuleGeometry(0.27, 0.3, 6, 14)
  const headGeo = new SphereGeometry(0.33, 20, 16)
  const hairGeo = new SphereGeometry(0.355, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)
  const eyeGeo = new SphereGeometry(0.04, 8, 6)
  const legGeo = new CapsuleGeometry(0.085, 0.18, 4, 8)
  const armGeo = new CapsuleGeometry(0.07, 0.2, 4, 8)
  geos.push(bodyGeo, headGeo, hairGeo, eyeGeo, legGeo, armGeo, cupGeo, rimGeo, leaf)

  type Avatar = { root: Group; legs: [Mesh, Mesh]; arms: [Mesh, Mesh]; angle: number }
  const avatars = new Map<string, Avatar>()
  const part = (geo: BufferGeometry, color: string, parent: Group, x: number, y: number, z: number) => {
    const m = new Mesh(geo, mat(color))
    m.position.set(x, y, z)
    m.castShadow = true
    parent.add(m)
    return m
  }
  const addPerson = (id: string, look: { shirt: string; hair: string }) => {
    if (avatars.has(id)) return
    const root = new Group()
    const legs: [Mesh, Mesh] = [part(legGeo, '#3a4636', root, -0.13, 0.17, 0), part(legGeo, '#3a4636', root, 0.13, 0.17, 0)]
    part(bodyGeo, look.shirt, root, 0, 0.66, 0)
    const arms: [Mesh, Mesh] = [part(armGeo, look.shirt, root, -0.32, 0.66, 0), part(armGeo, look.shirt, root, 0.32, 0.66, 0)]
    part(headGeo, '#f6d2b0', root, 0, 1.24, 0)
    const hair = part(hairGeo, look.hair, root, 0, 1.25, -0.02)
    hair.rotation.x = -0.25
    part(eyeGeo, '#1f2a1c', root, -0.12, 1.24, 0.31)
    part(eyeGeo, '#1f2a1c', root, 0.12, 1.24, 0.31)
    scene.add(root)
    avatars.set(id, { root, legs, arms, angle: 0 })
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
