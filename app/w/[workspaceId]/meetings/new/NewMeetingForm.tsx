'use client'

import { useActionState, useMemo, useState, useSyncExternalStore } from 'react'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { FormError } from '@/components/ui/FormError'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { MemberTimes } from '@/components/workspace/MemberTimes'
import { StatusTag } from '@/components/workspace/StatusTag'
import { dateToZonedLocal, tzCity, zonedLocalToDate } from '@/lib/time'
import type { Topic } from '@/lib/types'
import { createMeeting } from '../../actions'

const DURATIONS = [30, 45, 60, 90, 120]

export function NewMeetingForm({
  workspaceId,
  myTz,
  people,
  topics,
  preselected,
}: {
  workspaceId: string
  myTz: string
  people: { id: string; nickname: string; timezone: string }[]
  topics: Pick<Topic, 'id' | 'title' | 'category' | 'status'>[]
  preselected: string[]
}) {
  const [state, action] = useActionState(createMeeting.bind(null, workspaceId), null)
  // 기본값: 내일 같은 시각의 정시 (브라우저에서만 계산해 하이드레이션 불일치를 피한다)
  const defaultLocal = useSyncExternalStore(
    () => () => {},
    () => {
      const d = new Date(Date.now() + 86400_000)
      d.setMinutes(0, 0, 0)
      return dateToZonedLocal(d, myTz)
    },
    () => '',
  )
  // 지난 날짜를 막는 기준이 되는 오늘 (내 시간대)
  const today = useSyncExternalStore(
    () => () => {},
    () => dateToZonedLocal(new Date(), myTz).slice(0, 10),
    () => '',
  )
  const [local, setLocal] = useState<string | null>(null)
  const value = local ?? defaultLocal
  const at = useMemo(() => {
    try {
      return value ? zonedLocalToDate(value, myTz) : null
    } catch {
      return null
    }
  }, [value, myTz])

  return (
    <form action={action} className="mt-6 space-y-6">
      <div className="px-card space-y-5 p-6">
        <div>
          <label htmlFor="title" className="px-label">
            제목
          </label>
          <input id="title" name="title" required maxLength={120} className="px-input" placeholder="예: 12월 2주차 PlanninGo 회의" />
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <div>
            <p className="px-label">일시 · {tzCity(myTz)} 기준</p>
            {value && today ? (
              <DateTimePicker name="scheduled_local" value={value} today={today} onChange={setLocal} />
            ) : (
              <div className="h-80 rounded-2xl border border-line bg-mist" />
            )}
          </div>
          <div>
            <label htmlFor="duration" className="px-label">
              길이
            </label>
            <select id="duration" name="duration_minutes" defaultValue={60} className="px-input">
              {DURATIONS.map((d) => (
                <option key={d} value={d}>
                  {d}분
                </option>
              ))}
            </select>
          </div>
        </div>
        {at && (
          <div className="rounded-xl border border-line bg-mist p-3">
            <p className="px-label">멤버별 현지 시각</p>
            <MemberTimes at={at} people={people} />
          </div>
        )}
      </div>

      <div className="px-card p-6">
        <p className="px-label">이번 회의에서 다룰 안건</p>
        {topics.length === 0 ? (
          <p className="text-sm text-ink-soft">올려 둔 안건이 없어요. 안건 없이도 회의를 만들 수 있어요.</p>
        ) : (
          <ul className="mt-2 max-h-80 space-y-1 overflow-y-auto">
            {topics.map((t) => (
              <li key={t.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-transparent px-2 py-1.5 hover:border-line has-[:checked]:border-line has-[:checked]:bg-leaf/25">
                  <input type="checkbox" name="topic_ids" value={t.id} defaultChecked={preselected.includes(t.id)} className="size-4 accent-thread" />
                  <StatusTag status={t.status} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.title}</span>
                  <span className="text-xs text-ink-soft">{t.category}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>

      <FormError message={state?.error} />
      <SubmitButton pendingText="만드는 중…">회의 만들기</SubmitButton>
    </form>
  )
}
