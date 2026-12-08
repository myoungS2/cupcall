'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { AttachTarget, Attachment } from '@/lib/attachments'
import { uploadMany } from '@/lib/upload'
import { AttachmentList } from './AttachmentList'
import { FilePickButton } from './FilePickButton'

/** 안건·회의 페이지의 "첨부 파일" 영역: 바로 올리고 목록을 보여 준다. 끌어다 놓기도 된다 */
export function TargetFiles({
  workspaceId,
  target,
  items,
  userId,
  isOwner,
  emptyText = '아직 첨부한 파일이 없어요.',
}: {
  workspaceId: string
  target: AttachTarget
  items: Attachment[]
  userId: string
  isOwner: boolean
  emptyText?: string
}) {
  const router = useRouter()
  const [uploading, setUploading] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [over, setOver] = useState(false)

  async function upload(files: File[]) {
    setErrors([])
    setUploading(files.length > 1 ? `${files.length}개 올리는 중…` : `"${files[0].name}" 올리는 중…`)
    const r = await uploadMany(workspaceId, target, files)
    setUploading(null)
    setErrors(r.errors)
    if (r.done.length) router.refresh()
  }

  return (
    <section
      className={`mt-6 rounded-2xl border border-dashed p-4 transition-colors ${over ? 'border-cup-deep bg-cup/10' : 'border-line'}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const files = [...e.dataTransfer.files]
        if (files.length && !uploading) upload(files)
      }}
    >
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold">첨부 파일</h2>
        <span className="text-xs text-ink-soft">{items.length > 0 ? `${items.length}개` : ''}</span>
        <span className="ml-auto hidden text-xs text-ink-soft sm:inline">끌어다 놓아도 돼요 · 최대 50MB</span>
        <FilePickButton onFiles={upload} disabled={!!uploading}>
          {uploading ?? '📎 파일 올리기'}
        </FilePickButton>
      </div>
      {items.length === 0 ? <p className="mt-2 text-xs text-ink-soft">{emptyText}</p> : <AttachmentList items={items} userId={userId} isOwner={isOwner} />}
      {errors.map((e) => (
        <p key={e} className="mt-1 text-xs text-thread">
          {e}
        </p>
      ))}
    </section>
  )
}
