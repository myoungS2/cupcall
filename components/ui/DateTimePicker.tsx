'use client'

import { useState } from 'react'
import { monthGrid, shiftMonth } from '@/components/home/MeetingCalendar'

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const HOURS = Array.from({ length: 24 }, (_, h) => h)
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5)

const pad = (n: number) => String(n).padStart(2, '0')
const hourLabel = (h: number) => `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}시`

/** "YYYY-MM-DD" → "12월 21일 (월)" */
function dayLabel(key: string) {
  const [y, m, d] = key.split('-').map(Number)
  return `${m}월 ${d}일 (${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`
}

/**
 * 달력에서 날짜를 누르고, 시·분을 고르는 일시 선택기.
 * 값은 datetime-local 과 같은 "YYYY-MM-DDTHH:mm" 문자열이고, name 이 있으면 숨은 입력으로 폼에 실린다.
 * today("YYYY-MM-DD") 보다 이른 날은 고를 수 없다.
 */
export function DateTimePicker({
  value,
  onChange,
  today,
  name,
}: {
  value: string
  onChange: (v: string) => void
  today: string
  name?: string
}) {
  const date = value.slice(0, 10)
  const hour = Number(value.slice(11, 13))
  const minute = Number(value.slice(14, 16))
  const [month, setMonth] = useState(date.slice(0, 7))
  const { days } = monthGrid(month)
  const [y, m] = month.split('-').map(Number)

  const set = (d: string, h: number, mi: number) => onChange(`${d}T${pad(h)}:${pad(mi)}`)
  // 5분 단위가 아닌 값(기본값 등)도 목록에 보이도록 현재 분을 끼워 넣는다
  const minutes = MINUTES.includes(minute) ? MINUTES : [...MINUTES, minute].sort((a, b) => a - b)

  return (
    <div className="rounded-2xl border border-line bg-white p-3">
      {name && <input type="hidden" name={name} value={value} />}

      <div className="flex items-center gap-1">
        <p className="font-semibold">
          {y}년 {m}월
        </p>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="px-btn px-btn-ghost px-3 py-1 text-sm"
            aria-label="이전 달"
            disabled={month <= today.slice(0, 7)}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            ←
          </button>
          <button
            type="button"
            className="px-btn px-btn-ghost px-3 py-1 text-sm"
            aria-label="다음 달"
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            →
          </button>
        </div>
      </div>

      <div className="mt-2 grid grid-cols-7 text-center text-xs font-semibold text-ink-soft">
        {WEEKDAYS.map((w, i) => (
          <div key={w} className={`pb-1 ${i === 0 ? 'text-thread' : i === 6 ? 'text-sky' : ''}`}>
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
        {days.map((key, i) => {
          const inMonth = key.slice(0, 7) === month
          const past = key < today
          const selected = key === date
          const isToday = key === today
          const weekday = i % 7
          return (
            <button
              key={key}
              type="button"
              disabled={past}
              aria-pressed={selected}
              aria-label={dayLabel(key)}
              onClick={() => {
                set(key, hour, minute)
                if (!inMonth) setMonth(key.slice(0, 7))
              }}
              className={`mx-auto flex size-9 items-center justify-center rounded-full transition-colors ${
                selected
                  ? 'bg-cup font-bold text-ink'
                  : past
                    ? 'text-ink-soft/30'
                    : `hover:bg-leaf ${isToday ? 'ring-1 ring-cup-deep' : ''} ${
                        !inMonth ? 'text-ink-soft/50' : weekday === 0 ? 'text-thread' : weekday === 6 ? 'text-sky' : ''
                      }`
              }`}
            >
              {Number(key.slice(8))}
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <p className="w-full text-sm font-semibold sm:mr-auto sm:w-auto">{dayLabel(date)}</p>
        <select
          aria-label="시"
          className="px-input flex-1 py-1.5 sm:w-auto sm:flex-none"
          value={hour}
          onChange={(e) => set(date, Number(e.target.value), minute)}
        >
          {HOURS.map((h) => (
            <option key={h} value={h}>
              {hourLabel(h)}
            </option>
          ))}
        </select>
        <select
          aria-label="분"
          className="px-input flex-1 py-1.5 sm:w-auto sm:flex-none"
          value={minute}
          onChange={(e) => set(date, hour, Number(e.target.value))}
        >
          {minutes.map((mi) => (
            <option key={mi} value={mi}>
              {pad(mi)}분
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
