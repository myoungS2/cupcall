'use client'

import { useActionState, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { FilePickButton } from '@/components/files/FilePickButton'
import { formatSize, MAX_FILE_BYTES } from '@/lib/attachments'
import { uploadMany } from '@/lib/upload'
import type { ActionState } from '@/lib/actions'
import { addComment } from '../../actions'

export function CommentForm({ topicId, workspaceId }: { topicId: string; workspaceId: string }) {
  const router = useRouter()
  const [kind, setKind] = useState<'comment' | 'question'>('comment')
  const [files, setFiles] = useState<File[]>([])
  const formRef = useRef<HTMLFormElement>(null)
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData): Promise<ActionState> => {
    const big = files.find((f) => f.size > MAX_FILE_BYTES)
    if (big) return { error: `"${big.name}" 은(는) 50MB 를 넘어요.` }
    const r = await addComment(topicId, prev, fd)
    if (!r?.ok) return r
    formRef.current?.reset()
    if (r.id && files.length) {
      const up = await uploadMany(workspaceId, { comment_id: r.id }, files)
      setFiles([])
      router.refresh()
      if (up.errors.length) return { error: `댓글은 올렸지만 일부 파일을 못 올렸어요. ${up.errors.join(' ')}` }
    }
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
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${f.size > MAX_FILE_BYTES ? 'border-thread text-thread' : 'border-line bg-mist'}`}>
              📎 <span className="max-w-[12rem] truncate">{f.name}</span>
              <span className="text-ink-soft">{formatSize(f.size)}</span>
              <button type="button" aria-label={`${f.name} 빼기`} className="ml-0.5 text-ink-soft hover:text-ink" onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <FormError message={state?.error} />
      <div className="flex items-center gap-2">
        <FilePickButton onFiles={(fs) => setFiles((prev) => [...prev, ...fs])} />
        <span className="hidden text-xs text-ink-soft sm:inline">⌘/Ctrl + Enter 로 보내기</span>
        <span className="ml-auto">
          <SubmitButton pendingText={files.length ? '올리는 중…' : '보내는 중…'}>{kind === 'question' ? '질문 올리기' : '댓글 달기'}</SubmitButton>
        </span>
      </div>
    </form>
  )
}
