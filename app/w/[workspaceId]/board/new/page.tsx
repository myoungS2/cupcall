import Link from 'next/link'
import { getWorkspaceContext } from '@/lib/workspace'
import { TopicForm } from '@/components/workspace/TopicForm'
import { createTopic } from '../../actions'

export const metadata = { title: '새 안건' }

export default async function NewTopicPage({ params }: PageProps<'/w/[workspaceId]/board/new'>) {
  const { workspaceId } = await params
  const { supabase } = await getWorkspaceContext(workspaceId)
  const { data } = await supabase.from('topics').select('category').eq('workspace_id', workspaceId).limit(500)
  const categories = [...new Set((data ?? []).map((r) => r.category as string))]

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/w/${workspaceId}/board`} className="text-sm text-ink-soft hover:text-ink">
        ← 게시판
      </Link>
      <h1 className="mt-2 font-display text-3xl">새 안건</h1>
      <div className="px-card mt-6 p-6">
        <TopicForm action={createTopic.bind(null, workspaceId)} categories={categories} submitLabel="올리기" />
      </div>
    </div>
  )
}
