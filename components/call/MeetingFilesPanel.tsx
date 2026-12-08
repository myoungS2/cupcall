'use client'

import { useState } from 'react'
import type { Attachment } from '@/lib/attachments'
import { uploadMany } from '@/lib/upload'
import { AttachmentList } from '@/components/files/AttachmentList'
import { FilePickButton } from '@/components/files/FilePickButton'

/** 회의 중 파일 주고받기: 올리면 참석자 모두의 목록에 바로 뜬다 */
export function MeetingFilesPanel({
  workspaceId,
  meetingId,
  files,
  userId,
  isOwner,
  onAdded,
  onRemoved,
}: {
  workspaceId: string
  meetingId: string
  files: Attachment[]
  userId: string
  isOwner: boolean
  onAdded: (list: Attachment[]) => void
  onRemoved: (id: string) => void
}) {
  const [uploading, setUploading] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [over, setOver] = useState(false)

  async function upload(list: File[]) {
    setErrors([])
    setUploading(list.length > 1 ? `${list.length}개 올리는 중…` : '올리는 중…')
    const r = await uploadMany(workspaceId, { meeting_id: meetingId }, list)
    setUploading(null)
    setErrors(r.errors)
    onAdded(r.done)
  }

  return (
    <div
      className={`flex min-h-0 flex-1 flex-col transition-colors ${over ? 'bg-cup/15' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (e.dataTransfer.files.length && !uploading) upload([...e.dataTransfer.files])
      }}
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-2 text-xs text-ink-soft">
        <span>{files.length}개 파일 · 최대 50MB</span>
        <span className="ml-auto">
          <FilePickButton onFiles={upload} disabled={!!uploading} className="px-btn px-btn-primary px-3 py-1 text-xs">
            {uploading ?? '📎 파일 보내기'}
          </FilePickButton>
        </span>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {files.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-ink-soft">
            여기로 파일을 끌어다 놓거나
            <br />
            &lsquo;파일 보내기&rsquo;를 누르면
            <br />
            참석자 모두에게 바로 보여요.
          </p>
        ) : (
          <AttachmentList items={[...files].reverse()} userId={userId} isOwner={isOwner} onDeleted={onRemoved} />
        )}
        {errors.map((e) => (
          <p key={e} className="mt-1 text-xs text-thread">
            {e}
          </p>
        ))}
        <p className="mt-4 text-xs text-ink-soft">회의가 끝나도 회의 페이지에서 다시 받을 수 있어요.</p>
      </div>
    </div>
  )
}
