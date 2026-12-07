export type Role = 'owner' | 'member'
export type TopicStatus = 'open' | 'discussing' | 'decided' | 'on_hold'
export type MeetingStatus = 'scheduled' | 'live' | 'ended' | 'cancelled'

export type Profile = {
  id: string
  nickname: string
  timezone: string
  avatar: Record<string, unknown>
}

export type Workspace = {
  id: string
  name: string
  owner_id: string
  map_template: string
  created_at: string
}

export type Member = {
  user_id: string
  role: Role
  joined_at: string
  profile: Pick<Profile, 'id' | 'nickname' | 'timezone'>
}

export type Invite = {
  id: string
  token: string
  expires_at: string
  remaining_uses: number | null
  created_at: string
}

export type Topic = {
  id: string
  workspace_id: string
  title: string
  body: string
  category: string
  status: TopicStatus
  author_id: string
  created_at: string
  updated_at: string
  author: Pick<Profile, 'nickname'> | null
}

export type TopicComment = {
  id: string
  topic_id: string
  author_id: string
  kind: 'comment' | 'question'
  body: string
  resolved: boolean
  created_at: string
  author: Pick<Profile, 'nickname'> | null
}

export type Meeting = {
  id: string
  workspace_id: string
  title: string
  host_id: string
  scheduled_at: string | null
  duration_minutes: number
  status: MeetingStatus
  record_minutes: boolean
  created_at: string
  host: Pick<Profile, 'nickname'> | null
}

export const TOPIC_STATUS_LABEL: Record<TopicStatus, string> = {
  open: '대기',
  discussing: '논의중',
  decided: '결정됨',
  on_hold: '보류',
}

export const MEETING_STATUS_LABEL: Record<MeetingStatus, string> = {
  scheduled: '예정',
  live: '진행중',
  ended: '종료',
  cancelled: '취소',
}
