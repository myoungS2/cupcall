'use client'

import { useState, useTransition } from 'react'
import { TOPIC_STATUS_LABEL, type Topic, type TopicStatus } from '@/lib/types'
import { relativeTime } from '@/lib/time'
import { STATUS_STYLE } from '@/components/workspace/StatusTag'
import { TopicForm } from '@/components/workspace/TopicForm'
import { FormError } from '@/components/ui/FormError'
import { deleteTopic, setTopicStatus, updateTopic } from '../../actions'

export function TopicHeader({
  topic,
  workspaceId,
  categories,
  canEdit,
  canDelete,
}: {
  topic: Topic
  workspaceId: string
  categories: string[]
  canEdit: boolean
  canDelete: boolean
}) {
  const [editing, setEditing] = useState(false)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  if (editing) {
    return (
      <div className="px-card mt-4 p-6">
        <TopicForm
          action={updateTopic.bind(null, topic.id)}
          categories={categories}
          initial={topic}
          submitLabel="저장"
          onDone={() => setEditing(false)}
        />
        <button className="px-btn px-btn-ghost mt-2" onClick={() => setEditing(false)}>
          취소
        </button>
      </div>
    )
  }

  return (
    <article className="px-card mt-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="px-tag bg-mist">{topic.category}</span>
        <span className="text-xs text-ink-soft">
          {topic.author?.nickname} · {relativeTime(topic.created_at)}
        </span>
      </div>
      <h1 className="mt-3 font-display text-3xl leading-tight">{topic.title}</h1>
      {topic.body && <p className="mt-4 whitespace-pre-wrap break-words leading-7">{topic.body}</p>}

      <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-dashed border-line pt-4">
        <span className="px-label mb-0">상태</span>
        {(Object.keys(TOPIC_STATUS_LABEL) as TopicStatus[]).map((s) => (
          <button
            key={s}
            disabled={pending}
            aria-pressed={topic.status === s}
            onClick={() => start(() => setTopicStatus(topic.id, s))}
            className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${
              topic.status === s ? `border-line ${STATUS_STYLE[s]} shadow-px-sm` : 'border-line bg-white text-ink-soft hover:border-line'
            }`}
          >
            {TOPIC_STATUS_LABEL[s]}
          </button>
        ))}
        <span className="flex-1" />
        {canEdit && (
          <button className="px-btn px-btn-ghost text-xs" onClick={() => setEditing(true)}>
            수정
          </button>
        )}
        {canDelete && (
          <button
            className="px-btn px-btn-ghost text-xs text-thread"
            disabled={pending}
            onClick={() => {
              if (!confirm('이 안건과 모든 댓글을 지울까요? 되돌릴 수 없어요.')) return
              start(async () => {
                const r = await deleteTopic(workspaceId, topic.id)
                if (r?.error) setError(r.error)
              })
            }}
          >
            삭제
          </button>
        )}
      </div>
      <div className="mt-3">
        <FormError message={error} />
      </div>
    </article>
  )
}
