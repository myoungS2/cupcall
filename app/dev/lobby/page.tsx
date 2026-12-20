import { randomUUID } from 'node:crypto'
import { notFound } from 'next/navigation'
import { LobbyProvider } from '@/components/space/Lobby'

/** 개발 전용: 가상 회의실 밖의 다른 화면에 있는 팀원. 회의실 현황 알림과 부르기 알림을 본다. 배포에서는 항상 404. */
export default function DevLobbyPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <LobbyProvider workspaceId="00000000-0000-4000-8000-000000000000" me={{ id: randomUUID(), nickname: '다른화면' }}>
        <h1 className="font-display text-3xl">안건 게시판 (시험용 다른 화면)</h1>
        <p className="mt-2 text-sm text-ink-soft">오른쪽 아래에 가상 회의실 현황이나 부르기 알림이 떠요.</p>
      </LobbyProvider>
    </main>
  )
}
