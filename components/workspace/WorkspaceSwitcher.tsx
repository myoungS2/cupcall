'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

type Space = { id: string; name: string }

export function WorkspaceSwitcher({ current, spaces }: { current: Space; spaces: Space[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  return (
    <div ref={ref} className="relative ml-1 inline-block max-w-full">
      <button
        type="button"
        className="px-btn max-w-full bg-leaf/60 py-1.5"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="truncate">{current.name}</span>
        <span aria-hidden className="text-[10px]">▼</span>
      </button>
      {open && (
        <div role="menu" className="px-card absolute left-0 top-full z-30 mt-2 w-60 py-1">
          {spaces.map((s) => (
            <Link
              key={s.id}
              role="menuitem"
              href={`/w/${s.id}/board`}
              onClick={() => setOpen(false)}
              className={`block truncate px-3 py-2 text-sm hover:bg-leaf/40 ${s.id === current.id ? 'font-bold' : ''}`}
            >
              {s.id === current.id ? '▸ ' : ''}
              {s.name}
            </Link>
          ))}
          <div className="my-1 border-t border-dashed border-line" />
          <Link role="menuitem" href="/" onClick={() => setOpen(false)} className="block px-3 py-2 text-sm text-ink-soft hover:bg-leaf/40">
            모든 공간 보기
          </Link>
        </div>
      )}
    </div>
  )
}
