'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { fileIcon, formatSize, isImage, type Attachment } from '@/lib/attachments'
import { deleteAttachment, signedUrl, signedUrls } from '@/lib/upload'

type Props = {
  items: Attachment[]
  userId: string
  isOwner: boolean
  /** 지운 뒤 할 일. 없으면 화면을 새로 그린다 */
  onDeleted?: (id: string) => void
  /** 좁은 곳(회의실 패널, 댓글)에서 쓰는 작은 모양 */
  compact?: boolean
}

/** PDF·이미지·영상·소리·글은 새 탭에서 바로 보고, 나머지는 내려받는다 */
function canPreview(a: Attachment) {
  return isImage(a) || /^(application\/pdf|video\/|audio\/|text\/plain)/.test(a.mime ?? '')
}

export function AttachmentList({ items, userId, isOwner, onDeleted, compact }: Props) {
  const router = useRouter()
  const [thumbs, setThumbs] = useState<Map<string, string>>(new Map())
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const imagePaths = items.filter(isImage).map((a) => a.path).join('|')

  useEffect(() => {
    let alive = true
    signedUrls(imagePaths ? imagePaths.split('|') : []).then((m) => alive && setThumbs(m))
    return () => {
      alive = false
    }
  }, [imagePaths])

  if (items.length === 0) return null

  async function open(a: Attachment, download: boolean) {
    setError(null)
    // 팝업 차단을 피하려고 클릭 순간에 창을 먼저 연다
    const win = !download && canPreview(a) ? window.open('', '_blank') : null
    try {
      const url = await signedUrl(a.path, win ? {} : { download: a.name })
      if (win) {
        win.opener = null
        win.location.href = url
      } else {
        window.location.assign(url)
      }
    } catch (e) {
      win?.close()
      setError(e instanceof Error ? e.message : '파일을 열지 못했어요.')
    }
  }

  async function remove(a: Attachment) {
    if (!confirm(`"${a.name}" 을(를) 지울까요?`)) return
    setBusy(a.id)
    setError(null)
    try {
      await deleteAttachment(a)
      if (onDeleted) onDeleted(a.id)
      else router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : '지우지 못했어요.')
    } finally {
      setBusy(null)
    }
  }

  const images = items.filter((a) => isImage(a) && thumbs.has(a.path))
  const others = items.filter((a) => !images.includes(a))

  return (
    <div className={compact ? 'mt-2 space-y-1.5' : 'mt-3 space-y-2'}>
      {images.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {images.map((a) => (
            <li key={a.id} className="group relative">
              <button
                type="button"
                onClick={() => open(a, false)}
                title={`${a.name} · ${formatSize(a.size)}`}
                className={`block overflow-hidden rounded-xl border border-line bg-mist ${compact ? 'size-16' : 'size-24'}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- 서명 URL 이라 next/image 최적화를 쓸 수 없다 */}
                <img src={thumbs.get(a.path)} alt={a.name} className="size-full object-cover" loading="lazy" />
              </button>
              {(a.uploader_id === userId || isOwner) && (
                <button
                  type="button"
                  disabled={busy === a.id}
                  onClick={() => remove(a)}
                  aria-label={`${a.name} 지우기`}
                  className="absolute -right-1.5 -top-1.5 hidden size-5 items-center justify-center rounded-full bg-ink text-[11px] text-paper group-hover:flex group-focus-within:flex"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {others.length > 0 && (
        <ul className="space-y-1">
          {others.map((a) => (
            <li
              key={a.id}
              className={`flex items-center gap-2 rounded-xl border border-line bg-white ${compact ? 'px-2 py-1.5 text-xs' : 'px-3 py-2 text-sm'}`}
            >
              <span aria-hidden>{fileIcon(a)}</span>
              <button type="button" onClick={() => open(a, false)} className="min-w-0 flex-1 truncate text-left hover:underline" title={a.name}>
                {a.name}
              </button>
              <span className="shrink-0 text-xs text-ink-soft">
                {formatSize(a.size)}
                {!compact && a.uploader?.nickname ? ` · ${a.uploader.nickname}` : ''}
              </span>
              <button
                type="button"
                onClick={() => open(a, true)}
                className="shrink-0 rounded-full px-1.5 text-ink-soft hover:bg-mist hover:text-ink"
                aria-label={`${a.name} 내려받기`}
                title="내려받기"
              >
                ⬇
              </button>
              {(a.uploader_id === userId || isOwner) && (
                <button
                  type="button"
                  disabled={busy === a.id}
                  onClick={() => remove(a)}
                  className="shrink-0 rounded-full px-1.5 text-ink-soft hover:bg-mist hover:text-thread"
                  aria-label={`${a.name} 지우기`}
                  title="지우기"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-xs text-thread">{error}</p>}
    </div>
  )
}
