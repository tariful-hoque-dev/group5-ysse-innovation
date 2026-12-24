import type { Metadata, Viewport } from 'next'
import { Noto_Sans_Bengali, Roboto } from 'next/font/google'
import { LangProvider } from '@/lib/lang'
import { Offline } from '@/ui/offline'
import './globals.css'

// Not fetched ahead of the code: on a slow line the SOS button must work first. Until then the phone's own Bangla letters are shown.
const roboto = Roboto({ subsets: ['latin'], variable: '--font-roboto', display: 'swap', preload: false })
const bengali = Noto_Sans_Bengali({ subsets: ['bengali'], variable: '--font-bengali', display: 'swap', preload: false })
export const metadata: Metadata = {
  title: { default: 'ResQNet | বন্যায় সাহায্য', template: '%s | ResQNet' },
  description: 'Flood rescue coordination for Bangladesh that keeps working when the network fails.',
  manifest: '/manifest.webmanifest', robots: { index: false },
}
export const viewport: Viewport = { themeColor: '#ffffff', width: 'device-width', initialScale: 1, viewportFit: 'cover' }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="bn" className={`${roboto.variable} ${bengali.variable}`}><body><LangProvider>{children}</LangProvider><Offline /></body></html>
}
