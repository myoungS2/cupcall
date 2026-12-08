'use client'

import Link from 'next/link'
import { useSelectedLayoutSegment } from 'next/navigation'

const TABS = [
  { seg: 'board', label: '안건 게시판', dot: 'bg-thread' },
  { seg: 'meetings', label: '회의', dot: 'bg-cup' },
  { seg: 'space', label: '가상 회의실', dot: 'bg-grape' },
  { seg: 'members', label: '멤버', dot: 'bg-sky' },
  { seg: 'settings', label: '설정', dot: 'bg-ink-soft' },
]

export function WorkspaceNav({ workspaceId }: { workspaceId: string }) {
  const active = useSelectedLayoutSegment()
  return (
    <nav aria-label="공간 메뉴" className="border-b border-line bg-white">
      <ul className="mx-auto flex w-full max-w-6xl gap-1 overflow-x-auto px-4">
        {TABS.map((t) => {
          const on = active === t.seg
          return (
            <li key={t.seg}>
              <Link
                href={`/w/${workspaceId}/${t.seg}`}
                aria-current={on ? 'page' : undefined}
                className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold ${
                  on ? 'border-thread text-ink' : 'border-transparent text-ink-soft hover:text-ink'
                }`}
              >
                <span aria-hidden className={`size-2 rounded-full ${t.dot}`} />
                {t.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
