'use client'

import { useActionState, useRef, useState } from 'react'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import type { ActionState } from '@/lib/actions'
import { addComment } from '../../actions'

export function CommentForm({ topicId }: { topicId: string }) {
  const [kind, setKind] = useState<'comment' | 'question'>('comment')
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await addComment(topicId, prev, fd)
    if (r?.ok) formRef.current?.reset()
    return r
  }, null)

  return (
    <form ref={formRef} action={action} className="px-card mt-6 space-y-3 p-4">
      <input type="hidden" name="kind" value={kind} />
      <div className="flex gap-1" role="radiogroup" aria-label="글 종류">
        {(
          [
            ['comment', '댓글'],
            ['question', '질문 (회의 때 답할 것)'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={`rounded-xl border px-3 py-1 text-xs font-bold ${
              kind === k ? (k === 'question' ? 'border-line bg-leaf' : 'border-line bg-ink text-paper') : 'border-line text-ink-soft'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        name="body"
        required
        maxLength={4000}
        rows={3}
        className="px-input resize-y leading-6"
        placeholder={kind === 'question' ? '회의 전에 물어보고 싶은 것' : '의견을 남겨 주세요'}
        aria-label="내용"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit()
        }}
      />
      <FormError message={state?.error} />
      <div className="flex items-center justify-between">
        <span className="hidden text-xs text-ink-soft sm:inline">⌘/Ctrl + Enter 로 보내기</span>
        <SubmitButton pendingText="보내는 중…">{kind === 'question' ? '질문 올리기' : '댓글 달기'}</SubmitButton>
      </div>
    </form>
  )
}
