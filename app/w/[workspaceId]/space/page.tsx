import { CupPhone } from '@/components/ui/CupPhone'

export const metadata = { title: '가상 회의실' }

export default function SpacePage() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="font-display text-3xl">가상 회의실</h1>
      <div className="px-card mt-6 overflow-hidden">
        <CupPhone className="block w-full bg-mist p-6" />
        <div className="p-6 text-sm leading-6">
          <p className="text-xs font-semibold text-thread">곧 열려요 · 4단계</p>
          <p className="mt-2">
            내 캐릭터로 걸어 다니다가 회의실에 들어가면 영상 회의가 연결되는 2D 공간이 여기에 생겨요. 지금은 안건 게시판과 회의 일정부터 쓸 수 있어요.
          </p>
        </div>
      </div>
    </div>
  )
}
