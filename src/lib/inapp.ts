'use client'
import { useEffect, useState } from 'react'
import { packFamily } from '@/core/citizen'
import type { MyHome } from './store'

export type InApp = { name: string; android: boolean }
/** Messenger, Facebook and others open links in a small browser of their own. It has no notifications, its GPS is weak, and it keeps its own separate storage. */
export function inApp(ua: string): InApp | null {
  const android = /Android/i.test(ua)
  const name = /Orca|MessengerForiOS|MessengerLite/i.test(ua) ? 'Messenger' : /Instagram/i.test(ua) ? 'Instagram' : /FBAN|FBAV|FB_IAB|FBIOS/i.test(ua) ? 'Facebook' : /musical_ly|BytedanceWebview|TikTok/i.test(ua) ? 'TikTok' : /LinkedInApp/i.test(ua) ? 'LinkedIn' : android && /; wv\)/.test(ua) ? '' : null
  return name == null ? null : { name, android }
}
export function useInApp() {
  const [app, set] = useState<InApp | null>(null)
  useEffect(() => set(inApp(navigator.userAgent)), [])
  return app
}
/** The same page in Chrome. A registered family goes along after the #, which no server ever sees, so nobody has to register twice. */
export function chromeLink(at: { host: string; pathname: string; search: string }, home?: MyHome | null) {
  const path = home ? `/family${home.mode === 'drill' ? '?mode=drill' : ''}` : at.pathname + at.search, key = home ? `#${packFamily(home)}` : ''
  return `intent://${at.host}${path}${key}#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${at.host}${path}`)};end`
}
