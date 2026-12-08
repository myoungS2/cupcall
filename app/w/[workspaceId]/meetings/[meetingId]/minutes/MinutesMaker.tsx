'use client'

import { useActionState, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { saveMinutesText } from './actions'

/** 방장용: API 자동 정리 또는 claude.ai 복사·붙여넣기로 회의록 만들기 */
export function MinutesMaker({
  meetingId,
  copyText,
  hasKey,
  segmentCount,
}: {
  meetingId: string
  copyText: string
  hasKey: boolean
  segmentCount: number
}) {
  const router = useRouter()
  const [mode, setMode] = useState<'manual' | 'api'>(hasKey ? 'api' : 'manual')
  const [copied, setCopied] = useState(false)
  const [running, setRunning] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)
  const [state, action] = useActionState(saveMinutesText.bind(null, meetingId, 'manual', true), null)

  async function copy() {
    await navigator.clipboard.writeText(copyText)
    setCopied(true)
    window.open('https://claude.ai/new', '_blank', 'noopener')
  }

  async function runApi() {
    setRunning(true)
    setApiError(null)
    try {
      const res = await fetch(`/api/meetings/${meetingId}/minutes`, { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) setApiError(data.error ?? '정리하지 못했어요.')
      else router.refresh()
    } catch {
      setApiError('연결이 끊겼어요. 잠시 후 다시 시도해 주세요.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-1" role="tablist">
        {(
          [
            ['api', '⚡ 자동 정리 (API)'],
            ['manual', '📋 Claude에 붙여넣기'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={mode === k}
            onClick={() => setMode(k)}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${mode === k ? 'border-ink bg-ink text-paper' : 'border-line text-ink-soft'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'api' ? (
        <div className="space-y-3 text-sm">
          <p className="leading-6 text-ink-soft">
            내 Anthropic API 키로 Claude 가 발화 {segmentCount}개를 읽고 회의록을 써요. 1분 정도 걸릴 수 있어요.
          </p>
          {hasKey ? (
            <button className="px-btn px-btn-primary" disabled={running || segmentCount === 0} onClick={runApi}>
              {running ? 'Claude 가 정리하는 중… (창을 닫지 마세요)' : '회의록 자동 정리'}
            </button>
          ) : (
            <p className="rounded-2xl bg-mist p-3">
              먼저{' '}
              <Link href="/settings" className="font-semibold text-thread underline">
                내 설정
              </Link>
              에서 API 키를 등록해 주세요. 키가 없으면 옆 탭의 붙여넣기 방식을 쓰면 돼요.
            </p>
          )}
          {apiError && <p className="text-thread">{apiError}</p>}
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <ol className="list-decimal space-y-1 pl-5 leading-6 text-ink-soft">
            <li>아래 버튼을 누르면 정리 요청문(발화 {segmentCount}개 포함)이 복사되고 claude.ai 가 새 탭으로 열려요.</li>
            <li>claude.ai 대화창에 붙여 넣고(⌘V) 보내요.</li>
            <li>Claude 의 답을 통째로 복사해서 아래 칸에 붙여 넣고 저장해요.</li>
          </ol>
          <button className="px-btn" onClick={copy} disabled={segmentCount === 0}>
            {copied ? '✓ 복사했어요 (다시 복사)' : '① 요청문 복사하고 claude.ai 열기'}
          </button>
          <form action={action} className="space-y-2">
            <textarea name="body_md" required rows={8} className="px-input resize-y font-mono text-xs leading-5" placeholder="## 요약&#10;…Claude 의 답을 여기에 붙여 넣어 주세요" aria-label="회의록 붙여 넣기" />
            <FormError message={state?.error} />
            <SubmitButton pendingText="저장하는 중…">② 회의록 저장</SubmitButton>
          </form>
        </div>
      )}
    </div>
  )
}
