'use client'
import { useEffect, useState } from 'react'
type Ask = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let ask: Ask | null = null
const bell = typeof window === 'undefined' ? null : new EventTarget()
/** Chrome offers the install question once, on any page, so it is kept until the person wants it. */
export const catchInstall = () => { const f = (e: Event) => { e.preventDefault(); ask = e as Ask; bell?.dispatchEvent(new Event('change')) }; addEventListener('beforeinstallprompt', f); return () => removeEventListener('beforeinstallprompt', f) }
export function useInstall() {
  const [can, set] = useState(false)
  useEffect(() => { const f = () => set(!!ask); f(); bell?.addEventListener('change', f); return () => bell?.removeEventListener('change', f) }, [])
  return { can, install: async () => { if (!ask) return; await ask.prompt(); await ask.userChoice; ask = null; set(false) } }
}
