import 'server-only'
import { cache } from 'react'
import { notFound } from 'next/navigation'
import { createClient, requireUser } from '@/lib/supabase/server'
import type { Member, Role, Workspace } from '@/lib/types'

/** 공간 + 내 역할. 멤버가 아니면 RLS 때문에 조회되지 않으므로 404. */
export const getWorkspaceContext = cache(async (workspaceId: string) => {
  const user = await requireUser(`/w/${workspaceId}`)
  if (!/^[0-9a-f-]{36}$/i.test(workspaceId)) notFound()
  const supabase = await createClient()
  const [{ data: ws }, { data: me }] = await Promise.all([
    supabase.from('workspaces').select('*').eq('id', workspaceId).maybeSingle(),
    supabase.from('workspace_members').select('role').eq('workspace_id', workspaceId).eq('user_id', user.id).maybeSingle(),
  ])
  if (!ws || !me) notFound()
  return { user, workspace: ws as Workspace, role: me.role as Role, supabase }
})

export const getMembers = cache(async (workspaceId: string) => {
  const supabase = await createClient()
  const { data } = await supabase
    .from('workspace_members')
    .select('user_id, role, joined_at, profile:profiles(id, nickname, timezone)')
    .eq('workspace_id', workspaceId)
    .order('joined_at')
  return (data ?? []) as unknown as Member[]
})
