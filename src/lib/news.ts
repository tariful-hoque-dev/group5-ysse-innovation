'use client'
import { useCallback, useEffect, useState } from 'react'
import type { NewsItem } from '@/core/news'
import { kvGet, kvSet } from './store'

type Kept = { items: NewsItem[]; papers: string[]; checked_at: string }
/** Flood headlines. The last answer stays on the phone with its time, so an old list is never shown as a new one. */
export function useNews(on = true) {
  const [v, set] = useState<Kept | null>(null), [state, setState] = useState<'busy' | 'ok' | 'away'>('busy')
  const ask = useCallback(async () => {
    setState('busy')
    try { const j = await (await fetch('/api/news', { signal: AbortSignal.timeout(25000) })).json(); if (!j.ok) throw 0; const x = { items: j.items, papers: j.papers, checked_at: j.checked_at }; set(x); setState('ok'); await kvSet('news', x).catch(() => {}) } catch { setState('away') }
  }, [])
  useEffect(() => { if (!on) return; void kvGet<Kept>('news').then((x) => x && set((y) => y ?? x)).catch(() => {}); void ask() }, [on, ask])
  return { ...(v ?? { items: [], papers: [], checked_at: null }), have: !!v, state, ask }
}
