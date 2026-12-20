import type { MetadataRoute } from 'next'

/** 홈 화면에 앱처럼 설치하기 위한 정보. iOS 는 설치해야 푸시 알림을 받을 수 있다. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '컵콜',
    short_name: '컵콜',
    description: '멀리 있어도 실 하나로 이어지는 우리 팀 회의',
    start_url: '/',
    display: 'standalone',
    background_color: '#f3f7ec',
    theme_color: '#f3f7ec',
    lang: 'ko',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
