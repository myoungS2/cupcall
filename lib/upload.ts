'use client'

import { createClient } from '@/lib/supabase/client'
import { ATTACHMENT_COLUMNS, MAX_FILE_BYTES, type AttachTarget, type Attachment } from '@/lib/attachments'

const BUCKET = 'files'

/**
 * 파일을 저장소에 올리고 attachments 행을 만든다.
 * 저장소 경로에는 한글을 쓸 수 없어 `<공간id>/<uuid>.<확장자>` 로 저장하고, 원래 이름은 표에 남긴다.
 */
export async function uploadAttachment(workspaceId: string, target: AttachTarget, file: File): Promise<Attachment> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`"${file.name}" 은(는) 50MB 를 넘어서 올릴 수 없어요.`)
  if (file.size === 0) throw new Error(`"${file.name}" 은(는) 빈 파일이에요.`)
  const supabase = createClient()
  const ext = file.name.match(/\.([a-z0-9]{1,10})$/i)?.[1]?.toLowerCase()
  const path = `${workspaceId}/${crypto.randomUUID()}${ext ? `.${ext}` : ''}`
  const mime = file.type || 'application/octet-stream'

  const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: mime, upsert: false })
  if (up.error) throw new Error(`"${file.name}" 을(를) 올리지 못했어요.`)

  const { data, error } = await supabase
    .from('attachments')
    .insert({ workspace_id: workspaceId, ...target, path, name: file.name.slice(0, 255), size: file.size, mime })
    .select(ATTACHMENT_COLUMNS)
    .single()
  if (error || !data) {
    await supabase.storage.from(BUCKET).remove([path])
    throw new Error(`"${file.name}" 을(를) 등록하지 못했어요.`)
  }
  return data as unknown as Attachment
}

export async function uploadMany(workspaceId: string, target: AttachTarget, files: File[]) {
  const done: Attachment[] = []
  const errors: string[] = []
  for (const f of files) {
    try {
      done.push(await uploadAttachment(workspaceId, target, f))
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }
  return { done, errors }
}

export async function deleteAttachment(a: Pick<Attachment, 'id' | 'path'>) {
  const supabase = createClient()
  const { data, error } = await supabase.from('attachments').delete().eq('id', a.id).select('id')
  if (error || !data?.length) throw new Error('파일을 지울 권한이 없어요.')
  await supabase.storage.from(BUCKET).remove([a.path])
}

/** 짧은 서명 URL. download 를 주면 그 이름으로 내려받는다 */
export async function signedUrl(path: string, opts: { download?: string; expiresIn?: number } = {}) {
  const supabase = createClient()
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, opts.expiresIn ?? 60, opts.download ? { download: opts.download } : undefined)
  if (error || !data) throw new Error('파일 주소를 만들지 못했어요.')
  return data.signedUrl
}

export async function signedUrls(paths: string[], expiresIn = 3600) {
  if (paths.length === 0) return new Map<string, string>()
  const supabase = createClient()
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, expiresIn)
  const map = new Map<string, string>()
  for (const d of data ?? []) if (d.path && d.signedUrl) map.set(d.path, d.signedUrl)
  return map
}
