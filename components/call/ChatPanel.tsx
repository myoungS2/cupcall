'use client'

import { useEffect, useRef, useState } from 'react'
import type { useChat } from '@livekit/components-react'

type ReceivedChatMessage = ReturnType<typeof useChat>['chatMessages'][number]

const URL_RE = /(https?:\/\/[^\s<]+)/g

/** 메시지 속 주소는 누르면 새 탭으로 열리게 */
function Linkified({ text }: { text: string }) {
  return (
    <>
      {text.split(URL_RE).map((part, i) =>
        i % 2 === 1 ? (
          <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all underline">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  )
}

const time = (ts: number) => new Date(ts).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })

/**
 * 회의 중에만 쓰는 채팅. 메시지는 저장하지 않아서
 * 늦게 들어온 사람에게는 앞의 대화가 보이지 않고, 회의가 끝나면 사라진다.
 */
export function ChatPanel({
  messages,
  send,
  isSending,
}: {
  messages: ReceivedChatMessage[]
  send: (text: string) => Promise<unknown>
  isSending: boolean
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const listRef = useRef<HTMLOListElement>(null)

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length])

  async function submit() {
    const body = text.trim()
    if (!body || isSending) return
    setError(null)
    try {
      await send(body)
      setText('')
    } catch {
      setError('메시지를 보내지 못했어요. 다시 시도해 주세요.')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ol ref={listRef} className="flex-1 space-y-2 overflow-y-auto p-3" aria-live="polite">
        {messages.length === 0 && (
          <li className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-ink-soft">
            회의 중에만 쓰는 채팅이에요.
            <br />
            회의가 끝나면 사라지고,
            <br />
            늦게 들어온 사람에겐 앞의 대화가 안 보여요.
          </li>
        )}
        {messages.map((m, i) => {
          const mine = m.from?.isLocal ?? false
          const name = m.from?.name || m.from?.identity || '알 수 없음'
          const prev = messages[i - 1]
          const sameAsPrev = prev && prev.from?.identity === m.from?.identity && m.timestamp - prev.timestamp < 60_000
          return (
            <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
              {!sameAsPrev && (
                <span className="mb-0.5 px-1 text-[11px] text-ink-soft">
                  {mine ? '나' : name} · {time(m.timestamp)}
                </span>
              )}
              <p
                className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-1.5 text-sm leading-5 ${
                  mine ? 'rounded-br-md bg-cup text-ink' : 'rounded-bl-md border border-line bg-white'
                }`}
              >
                <Linkified text={m.message} />
              </p>
            </li>
          )
        })}
      </ol>
      <form
        className="flex items-end gap-2 border-t border-line p-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // 한글 조합 중 Enter 는 글자 확정이라 보내지 않는다
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="메시지 (Shift+Enter 줄바꿈)"
          aria-label="채팅 메시지"
          className="px-input max-h-28 min-h-9 flex-1 resize-none py-1.5 leading-5"
        />
        <button type="submit" className="px-btn px-btn-primary px-3 py-1.5 text-xs" disabled={!text.trim() || isSending}>
          보내기
        </button>
      </form>
      {error && <p className="px-3 pb-2 text-xs text-thread">{error}</p>}
    </div>
  )
}
