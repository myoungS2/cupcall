import Link from 'next/link'
import { getMembers, getWorkspaceContext } from '@/lib/workspace'
import { getMyProfile } from '@/lib/supabase/server'
import type { Topic } from '@/lib/types'
import { NewMeetingForm } from './NewMeetingForm'

export const metadata = { title: '회의 잡기' }

export default async function NewMeetingPage({ params, searchParams }: PageProps<'/w/[workspaceId]/meetings/new'>) {
  const { workspaceId } = await params
  const sp = await searchParams
  const { supabase } = await getWorkspaceContext(workspaceId)
  const [{ data }, me, members] = await Promise.all([
    supabase
      .from('topics')
      .select('id, title, category, status')
      .eq('workspace_id', workspaceId)
      .in('status', ['open', 'discussing', 'on_hold'])
      .order('updated_at', { ascending: false })
      .limit(100),
    getMyProfile(),
    getMembers(workspaceId),
  ])
  const preselected = typeof sp.topic === 'string' ? [sp.topic] : []

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/w/${workspaceId}/meetings`} className="text-sm text-ink-soft hover:text-ink">
        ← 회의
      </Link>
      <h1 className="mt-2 font-display text-3xl">회의 잡기</h1>
      <NewMeetingForm
        workspaceId={workspaceId}
        myTz={me?.timezone ?? 'Asia/Seoul'}
        people={members.map((m) => m.profile)}
        topics={(data ?? []) as Pick<Topic, 'id' | 'title' | 'category' | 'status'>[]}
        preselected={preselected}
      />
    </div>
  )
}
