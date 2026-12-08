/**
 * 음성인식 공통 인터페이스. 지금은 브라우저 내장(webSpeech)만 있고,
 * 나중에 유료 API 방식으로 갈아 끼울 때도 이 모양을 지킨다.
 */
export type SttHandlers = {
  /** 확정된 문장. at 은 말을 시작한 대략의 시각 */
  onFinal: (text: string, at: Date) => void
  /** 아직 확정되지 않은 중간 결과(자막 미리보기용) */
  onInterim?: (text: string) => void
  /** 계속할 수 없는 오류(권한 거부 등) */
  onFatal?: (message: string) => void
}

export interface SttEngine {
  start(): void
  stop(): void
}
