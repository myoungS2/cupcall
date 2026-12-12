'use client'

import type { SttEngine, SttHandlers } from './types'

// 브라우저 내장 음성인식 (Web Speech API). 타입이 표준 lib 에 없어서 필요한 만큼만 적는다.
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } }
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionCtor = new () => Recognition

function getCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const isWebSpeechSupported = () => getCtor() !== null

/**
 * 각자 브라우저가 자기 목소리만 인식하므로 화자 구분이 저절로 된다.
 * 크롬은 말이 끊기거나 1분쯤 지나면 인식을 스스로 끝내서, 켜져 있는 동안 계속 다시 시작한다.
 */
export function createWebSpeech(handlers: SttHandlers, lang = 'ko-KR'): SttEngine | null {
  const Ctor = getCtor()
  if (!Ctor) return null
  let rec: Recognition | null = null
  let running = false
  let restartTimer: ReturnType<typeof setTimeout> | null = null
  let segmentStart: Date | null = null
  let failures = 0
  // 한 번이라도 인식 결과를 받았는지. 크롬이 아닌 크로미움 계열(Ego Lite·Arc 등)은
  // 음성인식 API 는 있지만 구글 음성 서버에 못 붙어 처음부터 network 오류만 낸다.
  let everHeard = false
  let networkErrors = 0

  const launch = () => {
    if (!running) return
    rec = new Ctor()
    rec.lang = lang
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e) => {
      failures = 0
      everHeard = true
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        const text = r[0].transcript.trim()
        if (!segmentStart) segmentStart = new Date()
        if (r.isFinal) {
          if (text) handlers.onFinal(text, segmentStart)
          segmentStart = null
        } else {
          interim += text
        }
      }
      handlers.onInterim?.(interim)
    }
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        running = false
        handlers.onFatal?.('브라우저가 음성인식을 막았어요. 주소창의 마이크 권한을 확인해 주세요.')
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        failures++
        if (e.error === 'network') networkErrors++
      }
    }
    rec.onend = () => {
      handlers.onInterim?.('')
      segmentStart = null
      if (!running) return
      if (!everHeard && networkErrors >= 2) {
        running = false
        handlers.onFatal?.('이 브라우저에서는 음성인식이 안 돼요. 내 발화를 기록하려면 PC 크롬(Google Chrome)에서 들어와 주세요.')
        return
      }
      if (failures >= 5) {
        running = false
        handlers.onFatal?.('음성인식이 계속 끊겨요. 네트워크를 확인하고 기록을 다시 켜 주세요.')
        return
      }
      // 연속으로 실패하면 조금씩 늦게 다시 시작
      restartTimer = setTimeout(launch, failures ? 500 * failures : 100)
    }
    try {
      rec.start()
    } catch {
      restartTimer = setTimeout(launch, 500)
    }
  }

  return {
    start() {
      if (running) return
      running = true
      failures = 0
      launch()
    },
    stop() {
      running = false
      if (restartTimer) clearTimeout(restartTimer)
      try {
        rec?.stop()
      } catch {}
      rec = null
      handlers.onInterim?.('')
    },
  }
}
