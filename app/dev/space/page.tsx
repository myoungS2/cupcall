import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { SpaceRoom } from "@/components/space/SpaceRoom";
import { LobbyProvider } from "@/components/space/Lobby";

/**
 * 개발 전용: 로그인 없이 시험용 캐릭터로 가상 회의실을 본다.
 * /dev/space?name=<닉네임>&meeting=live|scheduled&points=<팀 포인트>
 * 탭을 여러 개 열면 서로의 캐릭터가 보인다. 배포(production)에서는 항상 404.
 */
export default async function DevSpacePage({
  searchParams,
}: PageProps<"/dev/space">) {
  if (process.env.NODE_ENV !== "development") notFound();
  const { name, meeting, points } = await searchParams;
  const ws = "00000000-0000-4000-8000-000000000000";
  const me = {
    id: randomUUID(),
    nickname: typeof name === "string" ? name.slice(0, 12) : "손님",
  };
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8">
      <LobbyProvider workspaceId={ws} me={me}>
        <SpaceRoom
          workspaceId={ws}
          me={me}
          meeting={
            meeting === "live" || meeting === "scheduled"
              ? {
                  id: "00000000-0000-4000-8000-000000000001",
                  title: "12월 3주차 회의",
                  status: meeting,
                  when: "12월 14일 (월) 오후 9:00",
                }
              : null
          }
          points={typeof points === "string" ? Number(points) || 0 : 0}
        />
      </LobbyProvider>
    </main>
  );
}
