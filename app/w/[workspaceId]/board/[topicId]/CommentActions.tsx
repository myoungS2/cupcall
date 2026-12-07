'use client'

import { useTransition } from 'react'
import { deleteComment, setCommentResolved } from '../../actions'

export function CommentActions({
  commentId,
  isQuestion,
  resolved,
  canResolve,
  canDelete,
}: {
  commentId: string
  isQuestion: boolean
  resolved: boolean
  canResolve: boolean
  canDelete: boolean
}) {
  const [pending, start] = useTransition()
  return (
    <span className="ml-auto flex gap-1">
      {isQuestion && canResolve && (
        <button
          disabled={pending}
          className="px-1.5 py-0.5 text-xs font-semibold underline-offset-2 hover:underline"
          onClick={() => start(() => setCommentResolved(commentId, !resolved))}
        >
          {resolved ? '다시 열기' : '해결됨으로'}
        </button>
      )}
      {canDelete && (
        <button
          disabled={pending}
          className="px-1.5 py-0.5 text-xs text-ink-soft hover:text-thread"
          onClick={() => {
            if (confirm('이 글을 지울까요?')) start(() => deleteComment(commentId))
          }}
        >
          삭제
        </button>
      )}
    </span>
  )
}
