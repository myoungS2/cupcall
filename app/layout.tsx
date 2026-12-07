import type { Metadata, Viewport } from 'next'
import { IBM_Plex_Sans_KR, Jua } from 'next/font/google'
import { APP_NAME, APP_TAGLINE } from '@/lib/app'
import './globals.css'

const body = IBM_Plex_Sans_KR({ variable: '--font-body', weight: ['400', '500', '600', '700'], subsets: ['latin'] })
const display = Jua({ variable: '--font-display', weight: '400', subsets: ['latin'] })

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
}

export const viewport: Viewport = {
  themeColor: '#ffffff',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  )
}
