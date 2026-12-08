/**
 * 회의록 정리 프롬프트. API 자동 방식과 claude.ai 복사·붙여넣기 방식이 같은 내용을 쓴다.
 * 출력 형식이 같아야 저장·표시·안건 연동 코드를 하나로 쓸 수 있다.
 */

export type PromptTopic = { title: string; body?: string; questions?: string[] }
export type PromptSegment = { speaker: string; at: string; text: string }

export const MINUTES_SYSTEM = `당신은 회의록을 정리하는 비서입니다. 아래에 주는 회의 정보와 발화 기록만 근거로 한국어 회의록을 씁니다.

규칙:
- 발화 기록은 브라우저 음성인식으로 받아 적은 것이라 오타·끊김이 있습니다. 문맥으로 바로잡되, 기록에 없는 내용을 지어내지 마세요.
- 결정되지 않은 것을 결정 사항에 넣지 마세요. 애매하면 "안건별 논의"에 남기세요.
- 사람 이름은 발화 기록에 나온 닉네임을 그대로 쓰세요.
- 아래 출력 형식을 정확히 지키고, 형식 밖의 인사말이나 설명은 쓰지 마세요.

출력 형식 (마크다운):
## 요약
3~5문장으로 회의 전체를 요약

## 안건별 논의
### [T1] 안건 제목
- 논의된 내용 (누가 어떤 의견이었는지)
(안건마다 반복. 목록에 없는 주제가 나왔다면 "### 기타" 아래에)

## 결정 사항
- [T1] 결정된 내용
(안건과 관계없는 결정은 [T] 표시 없이. 결정이 없으면 "- 없음")

## 할 일
- [ ] 할 일 내용 (담당: 닉네임, 기한: YYYY-MM-DD)
(담당이나 기한이 정해지지 않았으면 그 항목을 "미정"으로. 할 일이 없으면 "- 없음")`

export function buildMinutesInput(opts: {
  title: string
  date: string
  participants: string[]
  topics: PromptTopic[]
  segments: PromptSegment[]
}) {
  const topics = opts.topics.length
    ? opts.topics
        .map((t, i) => {
          const lines = [`[T${i + 1}] ${t.title}`]
          if (t.body) lines.push(`  내용: ${t.body.replace(/\s+/g, ' ').slice(0, 600)}`)
          for (const q of t.questions ?? []) lines.push(`  사전 질문: ${q.replace(/\s+/g, ' ').slice(0, 300)}`)
          return lines.join('\n')
        })
        .join('\n')
    : '(미리 올린 안건 없음)'
  const transcript = opts.segments.length ? opts.segments.map((s) => `[${s.at}] ${s.speaker}: ${s.text}`).join('\n') : '(발화 기록 없음)'
  return `<meeting>
제목: ${opts.title}
일시: ${opts.date}
참석자: ${opts.participants.join(', ') || '알 수 없음'}
</meeting>

<agenda>
${topics}
</agenda>

<transcript>
${transcript}
</transcript>

위 회의를 정해진 형식의 회의록으로 정리해 주세요.`
}

/** claude.ai 에 붙여 넣을 한 덩어리 */
export function buildCopyPrompt(input: string) {
  return `${MINUTES_SYSTEM}\n\n---\n\n${input}`
}
