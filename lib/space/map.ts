/** 가상 회의실(로비) 지도. 타일 16px, 화면은 픽셀 그대로 확대해서 보여 준다. */

export const TILE = 16
export const COLS = 22
export const ROWS = 14
export const MAP_W = COLS * TILE
export const MAP_H = ROWS * TILE

export type Rect = { x: number; y: number; w: number; h: number } // 타일 단위
export type ZoneKind = 'seat' | 'board'
export type Dir = 'down' | 'up' | 'left' | 'right'

/** 회의 테이블과 의자 */
export const TABLE: Rect = { x: 8, y: 5, w: 6, h: 3 }
export const SEATS: { x: number; y: number; face: Dir }[] = [
  ...[9, 10, 11, 12].map((x) => ({ x, y: 4, face: 'down' as const })),
  ...[9, 10, 11, 12].map((x) => ({ x, y: 8, face: 'up' as const })),
  { x: 7, y: 6, face: 'right' },
  { x: 14, y: 6, face: 'left' },
]

/** 벽에 걸린 안건 게시판과 그 앞자리 */
export const BOARD: Rect = { x: 3, y: 0, w: 4, h: 2 }
export const BOARD_FRONT: Rect = { x: 3, y: 2, w: 4, h: 1 }

export const WINDOW: Rect = { x: 15, y: 0, w: 4, h: 2 }
export const RUG: Rect = { x: 6, y: 3, w: 10, h: 7 }
export const SOFA: Rect = { x: 16, y: 11, w: 4, h: 1 }
export const PLANTS = [
  { x: 1, y: 2 },
  { x: 20, y: 2 },
  { x: 1, y: 12 },
]
export const DOOR: Rect = { x: 10, y: 13, w: 2, h: 1 }

/** 들어왔을 때 서는 곳 (문 바로 안쪽) */
export const SPAWN = { x: 11 * TILE, y: 12 * TILE + 10 }

const solid: boolean[] = Array.from({ length: COLS * ROWS }, (_, i) => {
  const x = i % COLS
  const y = Math.floor(i / COLS)
  return y < 2 || y >= ROWS - 1 || x < 1 || x >= COLS - 1
})
const block = (r: Rect) => {
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) solid[y * COLS + x] = true
}
block(TABLE)
block(SOFA)
for (const p of PLANTS) block({ ...p, w: 1, h: 1 })

/** 포인트로 생기는 물건 중 바닥을 차지하는 것들의 자리 */
export const UNLOCK_SPOTS = {
  coffee: { x: 1, y: 9, w: 1, h: 2 },
  bookshelf: { x: 1, y: 4, w: 1, h: 2 },
  trophy: { x: 20, y: 8, w: 1, h: 1 },
} as const satisfies Record<string, Rect>

/** 생긴 물건이 있는 칸은 걸어서 지나갈 수 없게 한다 */
export function setUnlockedSpots(ids: readonly string[]) {
  for (const [id, r] of Object.entries(UNLOCK_SPOTS)) {
    const on = ids.includes(id)
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) solid[y * COLS + x] = on
  }
}

export const isSolidTile = (tx: number, ty: number) => tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS || solid[ty * COLS + tx]

/** 발 위치(x, y) 기준 몸통 상자가 벽·가구에 닿는지 */
export function collides(x: number, y: number) {
  const l = Math.floor((x - 5) / TILE)
  const r = Math.floor((x + 4) / TILE)
  const t = Math.floor((y - 5) / TILE)
  const b = Math.floor(y / TILE)
  return isSolidTile(l, t) || isSolidTile(r, t) || isSolidTile(l, b) || isSolidTile(r, b)
}

export const tileOf = (x: number, y: number) => ({ tx: Math.floor(x / TILE), ty: Math.floor((y - 2) / TILE) })
export const tileCenter = (tx: number, ty: number) => ({ x: tx * TILE + 8, y: ty * TILE + 11 })

export type Zone = { kind: ZoneKind; face: Dir } | null

/** 지금 서 있는 칸이 의자인지, 게시판 앞인지 */
export function zoneAt(x: number, y: number): Zone {
  const { tx, ty } = tileOf(x, y)
  const seat = SEATS.find((s) => s.x === tx && s.y === ty)
  if (seat) return { kind: 'seat', face: seat.face }
  if (tx >= BOARD_FRONT.x && tx < BOARD_FRONT.x + BOARD_FRONT.w && ty === BOARD_FRONT.y) return { kind: 'board', face: 'up' }
  return null
}

/** 클릭한 칸까지 걸어갈 길 (너비 우선 탐색). 막힌 칸을 누르면 가장 가까운 빈 칸으로 간다. */
export function findPath(fromX: number, fromY: number, toX: number, toY: number): { x: number; y: number }[] {
  const start = tileOf(fromX, fromY)
  let goal = { tx: Math.floor(toX / TILE), ty: Math.floor(toY / TILE) }
  if (isSolidTile(start.tx, start.ty)) return []
  if (isSolidTile(goal.tx, goal.ty)) {
    let best: { tx: number; ty: number } | null = null
    let bestD = Infinity
    for (let ty = 0; ty < ROWS; ty++)
      for (let tx = 0; tx < COLS; tx++) {
        if (isSolidTile(tx, ty)) continue
        const d = (tx * TILE + 8 - toX) ** 2 + (ty * TILE + 8 - toY) ** 2
        if (d < bestD) {
          bestD = d
          best = { tx, ty }
        }
      }
    if (!best) return []
    goal = best
  }
  const prev = new Int32Array(COLS * ROWS).fill(-1)
  const startI = start.ty * COLS + start.tx
  const goalI = goal.ty * COLS + goal.tx
  const queue = [startI]
  prev[startI] = startI
  for (let q = 0; q < queue.length && prev[goalI] < 0; q++) {
    const cur = queue[q]
    const cx = cur % COLS
    const cy = Math.floor(cur / COLS)
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx
      const ny = cy + dy
      if (isSolidTile(nx, ny)) continue
      const ni = ny * COLS + nx
      if (prev[ni] >= 0) continue
      prev[ni] = cur
      queue.push(ni)
    }
  }
  if (prev[goalI] < 0) return []
  const path: { x: number; y: number }[] = []
  for (let i = goalI; i !== startI; i = prev[i]) path.push(tileCenter(i % COLS, Math.floor(i / COLS)))
  return path.reverse()
}
