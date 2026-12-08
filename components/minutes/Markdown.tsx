import { Fragment, type ReactNode } from 'react'

/** 회의록용 아주 작은 마크다운 표시기: 제목(##, ###), 목록(-, - [ ]), 인용(>), 굵게(**) */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : <Fragment key={i}>{part}</Fragment>,
  )
}

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const out: ReactNode[] = []
  let list: ReactNode[] = []
  const flush = () => {
    if (list.length) out.push(<ul key={`ul${out.length}`} className="my-2 space-y-1 pl-1">{list}</ul>)
    list = []
  }
  lines.forEach((raw, i) => {
    const line = raw.trimEnd()
    const t = line.trim()
    const item = t.match(/^[-*]\s+(.*)$/)
    if (item) {
      const box = item[1].match(/^\[( |x|X)\]\s*(.*)$/)
      const topic = (box ? box[2] : item[1]).match(/^\[T(\d+)\]\s*(.*)$/)
      const body = topic ? topic[2] : box ? box[2] : item[1]
      list.push(
        <li key={i} className="flex gap-2 text-sm leading-6">
          <span aria-hidden className="shrink-0 text-ink-soft">{box ? (box[1].trim() ? '☑' : '☐') : '•'}</span>
          <span className={box && box[1].trim() ? 'text-ink-soft line-through' : ''}>
            {topic && <span className="px-tag mr-1 bg-cup/30 align-middle">안건 {topic[1]}</span>}
            {inline(body)}
          </span>
        </li>,
      )
      return
    }
    flush()
    if (!t) return
    if (t.startsWith('### ')) {
      const h = t.slice(4).replace(/^\[T(\d+)\]\s*/, (_, n) => `${n}. `)
      out.push(<h4 key={i} className="mt-4 text-sm font-bold">{inline(h)}</h4>)
    } else if (t.startsWith('## ')) out.push(<h3 key={i} className="mt-7 border-b border-line pb-1 font-display text-xl first:mt-0">{inline(t.slice(3))}</h3>)
    else if (t.startsWith('# ')) out.push(<h2 key={i} className="mt-6 font-display text-2xl">{inline(t.slice(2))}</h2>)
    else if (t.startsWith('>')) out.push(<p key={i} className="my-2 border-l-4 border-line pl-3 text-sm text-ink-soft">{inline(t.replace(/^>\s?/, ''))}</p>)
    else out.push(<p key={i} className="my-2 text-sm leading-7">{inline(t)}</p>)
  })
  flush()
  return <div>{out}</div>
}
