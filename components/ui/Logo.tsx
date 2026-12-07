import Link from 'next/link'
import { APP_NAME } from '@/lib/app'

/** 컵 하나와 빨간 실 */
export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
        <path d="M17 22 C24 30 30 20 25 14 C22 10 18 13 20 16" fill="none" stroke="#e63b2e" strokeWidth="1.6" strokeLinecap="round" />
        <g transform="translate(11 13) rotate(-30)">
          <path d="M-8 -7 L8 -7 L5 9 Q0 10.5 -5 9 Z" fill="#9ad82b" />
          <ellipse cx="0" cy="-7" rx="8" ry="2.8" fill="#5c9a06" />
        </g>
      </svg>
      <span className="font-display text-xl leading-none group-hover:text-thread">{APP_NAME}</span>
    </Link>
  )
}
