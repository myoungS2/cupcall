/** 종이컵 하나. (0,0)이 컵 가운데, 입구가 위쪽. */
export function Cup({ x, y, rotate, scale = 1, muted }: { x: number; y: number; rotate: number; scale?: number; muted?: boolean }) {
  const body = muted ? '#eef1ea' : '#9ad82b'
  const inside = muted ? '#cfd5c8' : '#5c9a06'
  const shade = muted ? '#dfe4d9' : '#86c41a'
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <path d="M-24 -22 L24 -22 L15 26 Q0 31 -15 26 Z" fill={body} />
      <path d="M6 -22 L24 -22 L15 26 Q9 28.5 3 28.6 Z" fill={shade} />
      <ellipse cx="0" cy="-22" rx="24" ry="8" fill={inside} />
    </g>
  )
}

/** 실로 이어진 종이컵 전화기 그림 (첫 화면·빈 화면용) */
export function CupPhone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 480 230" className={className} role="img" aria-label="빨간 실로 이어진 연두색 종이컵 두 개">
      <path
        d="M111 172 C170 262 285 215 262 120 C246 54 168 58 172 112 C176 160 262 150 300 96 C322 64 350 78 367 104"
        fill="none"
        stroke="#e63b2e"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <Cup x={92} y={146} rotate={-36} scale={1.5} />
      <Cup x={388} y={76} rotate={38} scale={1.25} />
    </svg>
  )
}
