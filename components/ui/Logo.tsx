import Link from 'next/link'
import { APP_NAME } from '@/lib/app'
import { Cup } from './CupPhone'

/** 바닥끼리 구불구불한 빨간 실로 이어진 종이컵 두 개 (실전화). 파비콘 app/icon.svg 는 같은 컵에 고리 실. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 32" width="60" height="30" className={className} aria-hidden>
      <path d="M22.2 21.9 C23 29 26 29 27.5 25.5 C29 22 31 22 32 25.5 C33 29 35 29 36.5 25.5 C38 22 40.5 23 41.8 21.9" fill="none" stroke="#e63b2e" strokeWidth="2.2" strokeLinecap="round" />
      <Cup x={15} y={15} rotate={-46} scale={0.37} />
      <Cup x={49} y={15} rotate={46} scale={0.37} />
    </svg>
  )
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-1.5">
      <LogoMark />
      <span className="font-display text-xl leading-none group-hover:text-thread">{APP_NAME}</span>
    </Link>
  )
}
