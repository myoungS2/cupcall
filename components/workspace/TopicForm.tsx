'use client'

import { useActionState } from 'react'
import type { ActionState } from '@/lib/actions'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'

export function TopicForm({
  action,
  categories,
  initial,
  submitLabel,
  onDone,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>
  categories: string[]
  initial?: { title: string; body: string; category: string }
  submitLabel: string
  onDone?: () => void
}) {
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd)
    if (result?.ok) onDone?.()
    return result
  }, null)

  return (
    <form action={formAction} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <div>
          <label htmlFor="title" className="px-label">
            제목
          </label>
          <input id="title" name="title" required maxLength={120} defaultValue={initial?.title} className="px-input" placeholder="예: 정산 N빵 기본값을 뭘로 할까?" />
        </div>
        <div>
          <label htmlFor="category" className="px-label">
            카테고리
          </label>
          <input
            id="category"
            name="category"
            required
            maxLength={30}
            list="category-options"
            defaultValue={initial?.category ?? categories[0] ?? '일반'}
            className="px-input"
          />
          <datalist id="category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      </div>
      <div>
        <label htmlFor="body" className="px-label">
          내용
        </label>
        <textarea
          id="body"
          name="body"
          rows={8}
          defaultValue={initial?.body}
          className="px-input resize-y leading-6"
          placeholder={'배경, 선택지, 내 의견 등을 적어 주세요.\n\n- 선택지 A: ...\n- 선택지 B: ...'}
        />
      </div>
      <FormError message={state?.error} />
      <SubmitButton pendingText="저장 중…">{submitLabel}</SubmitButton>
    </form>
  )
}
