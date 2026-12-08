'use client'

import { useActionState, useState } from 'react'
import { Markdown } from '@/components/minutes/Markdown'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { saveMinutesText } from './actions'
import type { ActionState } from '@/lib/actions'

/** 저장된 회의록: 보기·복사·내려받기, 방장은 고치기 */
export function MinutesView({
  meetingId,
  title,
  body,
  source,
  canEdit,
  fileName,
}: {
  meetingId: string
  title: string
  body: string
  source: 'api' | 'manual'
  canEdit: boolean
  fileName: string
}) {
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData): Promise<ActionState> => {
    const r = await saveMinutesText(meetingId, source, false, prev, fd)
    if (r?.ok) setEditing(false)
    return r
  }, null)
  const full = `# ${title} 회의록\n\n${body}\n`

  function download() {
    const url = URL.createObjectURL(new Blob([full], { type: 'text/markdown;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button
          className="px-btn text-xs"
          onClick={async () => {
            await navigator.clipboard.writeText(full)
            setCopied(true)
          }}
        >
          {copied ? '✓ 복사됨' : '마크다운 복사'}
        </button>
        <button className="px-btn text-xs" onClick={download}>
          .md 내려받기
        </button>
        {canEdit && !editing && (
          <button className="px-btn px-btn-ghost text-xs" onClick={() => setEditing(true)}>
            ✏️ 고치기
          </button>
        )}
      </div>
      {state?.ok && !editing && <p className="mb-3 text-sm text-cup-deep">✓ {state.message}</p>}
      {editing ? (
        <form action={action} className="space-y-2">
          <textarea name="body_md" defaultValue={body} rows={22} className="px-input resize-y font-mono text-xs leading-5" aria-label="회의록 고치기" />
          <p className="text-xs text-ink-soft">결정 사항에 [T1] 처럼 안건 번호를 붙이면 그 안건이 &lsquo;결정됨&rsquo;으로 바뀌어요.</p>
          <FormError message={state?.error} />
          <div className="flex gap-2">
            <SubmitButton pendingText="저장하는 중…">저장</SubmitButton>
            <button type="button" className="px-btn px-btn-ghost" onClick={() => setEditing(false)}>
              취소
            </button>
          </div>
        </form>
      ) : (
        <Markdown source={body} />
      )}
    </div>
  )
}
