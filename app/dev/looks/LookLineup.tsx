'use client'

import { useEffect, useRef } from 'react'
import { createSpaceScene } from '@/components/space/scene'
import { TILE } from '@/lib/space/map'
import type { Look } from '@/lib/space/look'

const LINEUP: Look[] = [
  { outfit: 'shirt', color: '#3f8fd6', hair: 'short', hairColor: '#2a211c', skin: '#f9dcc0', glasses: false, badge: true },
  { outfit: 'suit', color: '#2f3e5c', hair: 'short', hairColor: '#5a3b26', skin: '#f1c59d', glasses: true, badge: true },
  { outfit: 'cardigan', color: '#f2a33a', hair: 'bob', hairColor: '#2a211c', skin: '#f9dcc0', glasses: false, badge: true },
  { outfit: 'hoodie', color: '#e63b2e', hair: 'bun', hairColor: '#8a5a34', skin: '#d9a273', glasses: false, badge: false },
  { outfit: 'shirt', color: '#f4f1ea', hair: 'long', hairColor: '#c98a3c', skin: '#f9dcc0', glasses: true, badge: true },
  { outfit: 'suit', color: '#4a4f5a', hair: 'long', hairColor: '#2a211c', skin: '#a9744f', glasses: false, badge: true },
  { outfit: 'cardigan', color: '#2bb3a3', hair: 'short', hairColor: '#8a8f98', skin: '#f1c59d', glasses: true, badge: false },
  { outfit: 'hoodie', color: '#6c5ce7', hair: 'bob', hairColor: '#b5483f', skin: '#f9dcc0', glasses: false, badge: true },
]

export function LookLineup() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const scene = createSpaceScene(canvas)
    scene.setSize(canvas.clientWidth, canvas.clientHeight)
    // ?all 이면 해금 물건을 모두 켠 방 전체를 본다
    const all = new URLSearchParams(location.search).has('all')
    if (all) scene.setUnlocked(['coffee', 'projector', 'bookshelf', 'garland', 'cat', 'trophy'])
    else scene.zoomBy(2.4)
    const follow = all ? { x: 11 * TILE, y: 7 * TILE } : { x: 11.1 * TILE, y: 10 * TILE }
    const people = LINEUP.map((look, i) => {
      const id = `p${i}`
      scene.addPerson(id, look)
      return { id, x: (5.5 + i * 1.6) * TILE, y: 11.2 * TILE }
    })
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      for (const p of people) scene.updatePerson(p.id, { x: p.x, y: p.y, dir: 'down', moving: false, seated: false }, now, dt)
      scene.render(now, follow.x, follow.y)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      scene.dispose()
    }
  }, [])
  return <canvas ref={ref} className="px-card block aspect-[2/1] w-full" />
}
