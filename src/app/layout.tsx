import type { Metadata, Viewport } from 'next'
import { Anek_Bangla } from 'next/font/google'
import { LangProvider } from '@/lib/lang'
import { Offline } from '@/ui/offline'
import './globals.css'

const anek = Anek_Bangla({ subsets: ['bengali', 'latin'], axes: ['wdth'], variable: '--font-anek', display: 'swap' })
export const metadata: Metadata = {
  title: { default: 'ResQNet | বন্যায় সাহায্য', template: '%s | ResQNet' },
  description: 'Flood rescue coordination for Bangladesh that keeps working when the network fails.',
  manifest: '/manifest.webmanifest', robots: { index: false },
}
export const viewport: Viewport = { themeColor: '#014c2b', width: 'device-width', initialScale: 1 }
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="bn" className={anek.variable}><body><LangProvider>{children}</LangProvider><Offline /></body></html>
}
