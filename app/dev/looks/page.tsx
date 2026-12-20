import { notFound } from 'next/navigation'
import { LookLineup } from './LookLineup'

/** 개발 전용: 캐릭터 차림을 종류별로 한 줄에 세워 본다. 배포에서는 항상 404. */
export default function DevLooksPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <LookLineup />
    </main>
  )
}
