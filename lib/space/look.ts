/** 가상 회의실 캐릭터 차림. profiles.avatar 에 그대로 저장한다. */

export const OUTFITS = [
  { id: 'shirt', label: '셔츠·넥타이' },
  { id: 'suit', label: '정장' },
  { id: 'cardigan', label: '카디건' },
  { id: 'hoodie', label: '후드티' },
] as const
export const HAIRS = [
  { id: 'short', label: '짧은 머리' },
  { id: 'bob', label: '단발' },
  { id: 'long', label: '긴 머리' },
  { id: 'bun', label: '똥머리' },
] as const
export const COLORS = ['#2f3e5c', '#4a4f5a', '#3f8fd6', '#e63b2e', '#6c5ce7', '#f2a33a', '#2bb3a3', '#e2619f', '#4f8a00', '#f4f1ea'] as const
export const HAIR_COLORS = ['#2a211c', '#5a3b26', '#8a5a34', '#c98a3c', '#8a8f98', '#b5483f'] as const
export const SKINS = ['#f9dcc0', '#f1c59d', '#d9a273', '#a9744f'] as const

export type Outfit = (typeof OUTFITS)[number]['id']
export type Hair = (typeof HAIRS)[number]['id']
export type Look = {
  outfit: Outfit
  color: string
  hair: Hair
  hairColor: string
  skin: string
  glasses: boolean
  badge: boolean
}

const pick = <T,>(list: readonly T[], value: unknown, fallback: T) => (list.includes(value as T) ? (value as T) : fallback)

/** 저장된 값(없거나 일부만 있어도 됨)을 온전한 차림으로. 빈 곳은 사용자 id 로 정해서 같은 사람은 늘 같은 모습이다. */
export function toLook(raw: unknown, id: string): Look {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h >>>= 0
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    outfit: pick(OUTFITS.map((o) => o.id), r.outfit, OUTFITS[h % OUTFITS.length].id),
    color: pick(COLORS, r.color, COLORS[(h >>> 4) % COLORS.length]),
    hair: pick(HAIRS.map((o) => o.id), r.hair, HAIRS[(h >>> 8) % HAIRS.length].id),
    hairColor: pick(HAIR_COLORS, r.hairColor, HAIR_COLORS[(h >>> 12) % HAIR_COLORS.length]),
    skin: pick(SKINS, r.skin, SKINS[(h >>> 16) % SKINS.length]),
    glasses: typeof r.glasses === 'boolean' ? r.glasses : (h >>> 20) % 3 === 0,
    badge: typeof r.badge === 'boolean' ? r.badge : true,
  }
}
