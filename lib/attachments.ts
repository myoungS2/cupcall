/** 첨부 파일 공용 타입·도우미 (서버·브라우저 모두 사용) */

export const MAX_FILE_BYTES = 50 * 1024 * 1024

export type Attachment = {
  id: string
  workspace_id: string
  uploader_id: string
  topic_id: string | null
  comment_id: string | null
  meeting_id: string | null
  path: string
  name: string
  size: number
  mime: string | null
  created_at: string
  uploader: { nickname: string } | null
}

/** select 할 때 쓰는 컬럼 목록 */
export const ATTACHMENT_COLUMNS = 'id, workspace_id, uploader_id, topic_id, comment_id, meeting_id, path, name, size, mime, created_at, uploader:profiles(nickname)'

export type AttachTarget = { topic_id: string } | { comment_id: string } | { meeting_id: string }

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)}MB`
}

export function isImage(a: Pick<Attachment, 'mime'>) {
  return /^image\/(png|jpe?g|gif|webp|avif)$/.test(a.mime ?? '')
}

export function fileIcon(a: Pick<Attachment, 'mime' | 'name'>) {
  const m = a.mime ?? ''
  const ext = a.name.split('.').pop()?.toLowerCase() ?? ''
  if (m.startsWith('image/')) return '🖼️'
  if (m.startsWith('video/')) return '🎬'
  if (m.startsWith('audio/')) return '🎵'
  if (m === 'application/pdf' || ext === 'pdf') return '📕'
  if (['xls', 'xlsx', 'csv', 'numbers'].includes(ext)) return '📊'
  if (['ppt', 'pptx', 'key'].includes(ext)) return '📽️'
  if (['zip', 'rar', '7z', 'gz', 'tar'].includes(ext)) return '🗜️'
  return '📄'
}

/** 공간 id 로 묶은 첨부를 대상별로 나눈다 */
export function groupBy<K extends 'topic_id' | 'comment_id' | 'meeting_id'>(list: Attachment[], key: K) {
  const map = new Map<string, Attachment[]>()
  for (const a of list) {
    const k = a[key]
    if (!k) continue
    const arr = map.get(k) ?? []
    arr.push(a)
    map.set(k, arr)
  }
  return map
}
