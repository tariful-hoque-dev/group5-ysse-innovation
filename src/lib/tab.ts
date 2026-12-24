'use client'
import { useCallback, useEffect, useState } from 'react'

const EVENT = 'rq-tab'
const read = () => new URLSearchParams(location.search).get('tab')
/** The open part of a page lives in its address, so the menu, the back button and a shared link all agree. */
export function useTab<T extends string>(known: readonly T[], first: T): [T, (t: T) => void] {
  const [tab, set] = useState<T>(first)
  useEffect(() => {
    const f = () => { const x = read() as T | null; set(x && known.includes(x) ? x : first) }
    f(); addEventListener('popstate', f); addEventListener(EVENT, f)
    return () => { removeEventListener('popstate', f); removeEventListener(EVENT, f) }
  }, [first, known.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = useCallback((t: T) => { const q = new URLSearchParams(location.search); if (t === first) q.delete('tab'); else q.set('tab', t); history.pushState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`); dispatchEvent(new Event(EVENT)) }, [first])
  return [tab, go]
}
/** The address with its question part, for the menu. */
export function usePlace(path: string) {
  const [tab, set] = useState<string | null>(null)
  useEffect(() => { const f = () => set(read()); f(); addEventListener('popstate', f); addEventListener(EVENT, f); return () => { removeEventListener('popstate', f); removeEventListener(EVENT, f) } }, [path])
  return tab ? `${path}?tab=${tab}` : path
}
/** A link to another part of the page that is open now. It changes the address without loading the page again. */
export function hop(e: { preventDefault: () => void }, href: string) {
  const u = new URL(href, location.origin)
  if (u.pathname !== location.pathname) return
  e.preventDefault(); const mode = new URLSearchParams(location.search).get('mode'); if (mode) u.searchParams.set('mode', mode)
  if (u.href !== location.href) history.pushState(null, '', u.pathname + u.search)
  dispatchEvent(new Event(EVENT))
}
