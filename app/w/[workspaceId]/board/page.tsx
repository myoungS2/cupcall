import Link from 'next/link'
import { getWorkspaceContext } from '@/lib/workspace'
import { relativeTime } from '@/lib/time'
import { TOPIC_STATUS_LABEL, type Topic, type TopicStatus } from '@/lib/types'
import { StatusTag } from '@/components/workspace/StatusTag'
import { RealtimeRefresh } from '@/components/workspace/RealtimeRefresh'

export const metadata = { title: '안건 게시판' }

type Row = Topic & { topic_comments: { kind: 'comment' | 'question'; resolved: boolean }[] }

const STATUS_KEYS = Object.keys(TOPIC_STATUS_LABEL) as TopicStatus[]

export default async function BoardPage({ params, searchParams }: PageProps<'/w/[workspaceId]/board'>) {
  const { workspaceId } = await params
  const sp = await searchParams
  const category = typeof sp.category === 'string' ? sp.category : null
  const status = typeof sp.status === 'string' && STATUS_KEYS.includes(sp.status as TopicStatus) ? (sp.status as TopicStatus) : null
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 50) : ''

  const { supabase } = await getWorkspaceContext(workspaceId)
  const { data } = await supabase
    .from('topics')
    .select('*, author:profiles(nickname), topic_comments(kind, resolved)')
    .eq('workspace_id', workspaceId)
    .order('updated_at', { ascending: false })
    .limit(300)
  const all = (data ?? []) as Row[]

  const categories = [...new Set(all.map((t) => t.category))].sort((a, b) => a.localeCompare(b, 'ko'))
  const topics = all.filter(
    (t) =>
      (!category || t.category === category) &&
      (!status || t.status === status) &&
      (!q || t.title.toLowerCase().includes(q.toLowerCase()) || t.body.toLowerCase().includes(q.toLowerCase())),
  )

  const href = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams()
    const merged = { category, status, q: q || null, ...patch }
    for (const [k, v] of Object.entries(merged)) if (v) next.set(k, v)
    const s = next.toString()
    return `/w/${workspaceId}/board${s ? `?${s}` : ''}`
  }

  return (
    <div>
      <RealtimeRefresh workspaceId={workspaceId} tables={['topics', 'topic_comments']} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">안건 게시판</h1>
          <p className="mt-1 text-sm text-ink-soft">회의 전에 주제와 질문을 올려 두세요. 결정된 안건이 쌓이면 그게 결정 기록이 돼요.</p>
        </div>
        <Link href={`/w/${workspaceId}/board/new`} className="px-btn px-btn-primary">
          + 새 안건
        </Link>
      </div>

      <div className="mt-6 space-y-3">
        <form className="flex gap-2" action={`/w/${workspaceId}/board`}>
          {category && <input type="hidden" name="category" value={category} />}
          {status && <input type="hidden" name="status" value={status} />}
          <input name="q" defaultValue={q} placeholder="제목·내용 검색" className="px-input max-w-xs" aria-label="안건 검색" />
          <button className="px-btn">검색</button>
        </form>
        <FilterRow label="상태">
          <Chip href={href({ status: null })} on={!status}>
            전체
          </Chip>
          {STATUS_KEYS.map((s) => (
            <Chip key={s} href={href({ status: s })} on={status === s}>
              {TOPIC_STATUS_LABEL[s]} <span className="text-ink-soft">{all.filter((t) => t.status === s).length}</span>
            </Chip>
          ))}
        </FilterRow>
        {categories.length > 1 && (
          <FilterRow label="카테고리">
            <Chip href={href({ category: null })} on={!category}>
              전체
            </Chip>
            {categories.map((c) => (
              <Chip key={c} href={href({ category: c })} on={category === c}>
                {c}
              </Chip>
            ))}
          </FilterRow>
        )}
      </div>

      {topics.length === 0 ? (
        <div className="px-card mt-6 p-8 text-center text-sm text-ink-soft">
          {all.length === 0 ? '아직 안건이 없어요. 첫 안건을 올려 보세요!' : '조건에 맞는 안건이 없어요.'}
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {topics.map((t) => {
            const comments = t.topic_comments.filter((c) => c.kind === 'comment').length
            const openQs = t.topic_comments.filter((c) => c.kind === 'question' && !c.resolved).length
            return (
              <li key={t.id}>
                <Link
                  href={`/w/${workspaceId}/board/${t.id}`}
                  className="px-card group flex flex-col gap-2 p-4 transition-transform hover:-translate-y-0.5 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-2">
                    <StatusTag status={t.status} />
                    <span className="px-tag bg-mist">{t.category}</span>
                  </div>
                  <span className="min-w-0 flex-1 truncate font-semibold group-hover:text-thread">{t.title}</span>
                  <span className="flex shrink-0 items-center gap-3 text-xs text-ink-soft">
                    {openQs > 0 && <span className="px-tag bg-leaf text-ink">질문 {openQs}</span>}
                    <span>댓글 {comments}</span>
                    <span>{t.author?.nickname}</span>
                    <span>{relativeTime(t.updated_at)}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="px-label mb-0 w-20">{label}</span>
      {children}
    </div>
  )
}

function Chip({ href, on, children }: { href: string; on: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? 'true' : undefined}
      className={`rounded-xl border px-2.5 py-1 text-xs font-semibold ${on ? 'border-line bg-ink text-paper' : 'border-line bg-white hover:border-line'}`}
    >
      {children}
    </Link>
  )
}
