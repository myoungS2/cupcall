/** 회의록 마크다운에서 결정 사항과 할 일을 뽑는다 (API·붙여넣기 공통) */

export type Decision = { topicIndex: number | null; text: string }
export type ActionItem = { text: string; owner: string | null; due: string | null; done: boolean }

function section(md: string, name: string) {
  const lines = md.replace(/\r\n/g, '\n').split('\n')
  const start = lines.findIndex((l) => new RegExp(`^##\\s*${name}\\s*$`).test(l.trim()))
  if (start < 0) return []
  const out: string[] = []
  for (const l of lines.slice(start + 1)) {
    if (/^##\s/.test(l.trim()) && !/^###/.test(l.trim())) break
    out.push(l)
  }
  return out
}

const bullet = (l: string) => l.trim().match(/^[-*]\s+(.*)$/)?.[1]?.trim() ?? null
const isNone = (t: string) => /^(없음|없습니다|해당 없음)\.?$/.test(t)

export function parseMinutes(md: string) {
  const decisions: Decision[] = []
  for (const l of section(md, '결정 사항')) {
    const b = bullet(l)
    if (!b || isNone(b)) continue
    const m = b.match(/^\[T(\d+)\]\s*(.*)$/i)
    decisions.push(m ? { topicIndex: Number(m[1]) - 1, text: m[2].trim() } : { topicIndex: null, text: b })
  }

  const actionItems: ActionItem[] = []
  for (const l of section(md, '할 일')) {
    let b = bullet(l)
    if (!b || isNone(b)) continue
    let done = false
    const box = b.match(/^\[( |x|X)\]\s*(.*)$/)
    if (box) {
      done = box[1].toLowerCase() === 'x'
      b = box[2]
    }
    const meta = b.match(/\((?=[^()]*(?:담당|기한))([^()]*)\)\s*$/)
    let owner: string | null = null
    let due: string | null = null
    if (meta) {
      owner = meta[1].match(/담당\s*[:：]\s*([^,，]+)/)?.[1]?.trim() ?? null
      due = meta[1].match(/기한\s*[:：]\s*([^,，]+)/)?.[1]?.trim() ?? null
      b = b.slice(0, meta.index).trim()
    }
    const clean = (v: string | null) => (v && !/^미정$/.test(v) ? v : null)
    actionItems.push({ text: b, owner: clean(owner), due: clean(due), done })
  }
  return { decisions, actionItems }
}

/** 형식을 대충이라도 지켰는지(붙여 넣은 내용 검사용) */
export function looksLikeMinutes(md: string) {
  return /^##\s*요약/m.test(md) && (/^##\s*결정 사항/m.test(md) || /^##\s*할 일/m.test(md))
}
