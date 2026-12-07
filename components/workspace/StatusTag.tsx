import { TOPIC_STATUS_LABEL, type TopicStatus } from '@/lib/types'

export const STATUS_STYLE: Record<TopicStatus, string> = {
  open: 'bg-white',
  discussing: 'bg-sky text-white',
  decided: 'bg-cup text-ink',
  on_hold: 'bg-mist text-ink-soft',
}

export function StatusTag({ status }: { status: TopicStatus }) {
  return <span className={`px-tag ${STATUS_STYLE[status]}`}>{TOPIC_STATUS_LABEL[status]}</span>
}
