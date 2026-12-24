import { useCallback, useEffect, useState } from 'react'
import type { FloodAlert } from '@/core/gdacs'
export type Alerts = { state: 'busy' | 'ok' | 'away'; list: FloodAlert[]; at: string | null; again: () => void }
/** Floods that GDACS reports now. "Away" and "none" are two different answers and are never mixed. */
export function useAlerts(): Alerts {
  const [got, set] = useState<Omit<Alerts, 'again'>>({ state: 'busy', list: [], at: null }), [turn, setTurn] = useState(0)
  useEffect(() => {
    const c = new AbortController()
    void (async () => {
      try {
        const r = await fetch('/api/flood-alerts', { signal: AbortSignal.any([c.signal, AbortSignal.timeout(14000)]) }), j = (await r.json()) as { ok: boolean; alerts?: FloodAlert[]; checked_at?: string }
        if (!r.ok || !j.ok || !Array.isArray(j.alerts)) throw new Error('no answer')
        set({ state: 'ok', list: j.alerts, at: j.checked_at ?? null })
      } catch { if (!c.signal.aborted) set({ state: 'away', list: [], at: null }) }
    })()
    return () => c.abort()
  }, [turn])
  const again = useCallback(() => { set({ state: 'busy', list: [], at: null }); setTurn((x) => x + 1) }, [])
  useEffect(() => { if (got.state === 'away') { addEventListener('online', again); return () => removeEventListener('online', again) } }, [got.state, again])
  return { ...got, again }
}
