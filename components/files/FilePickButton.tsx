'use client'

import { useRef } from 'react'

/** 파일 고르기 버튼 (여러 개 가능) */
export function FilePickButton({
  onFiles,
  disabled,
  children = '📎 파일 첨부',
  className = 'px-btn px-btn-ghost text-xs',
}: {
  onFiles: (files: File[]) => void
  disabled?: boolean
  children?: React.ReactNode
  className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.currentTarget.files ?? [])]
          e.currentTarget.value = ''
          if (files.length) onFiles(files)
        }}
      />
      <button type="button" className={className} disabled={disabled} onClick={() => ref.current?.click()}>
        {children}
      </button>
    </>
  )
}
