import { useCallback, useEffect, useState } from 'react'
import { NO_PARTS, ownParts, type Parts } from '@/core/address'
import type { LatLng } from '@/core/types'
import { useLang } from './lang'

const known = new Map<string, Parts>()
/**
 * The address of a point. Union, upazila and district come at once from our own map, the road and the rest a moment later from OpenStreetMap.
 * `state` is "none" when only our own map has answered. Nothing waits for it: an SOS goes with or without an address.
 */
export function useAddress(p: LatLng | null) {
  const { lang } = useLang(), key = p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)},${lang}` : ''
  const [got, setGot] = useState<{ key: string; parts: Parts | null } | null>(null), [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!p) return
    const old = known.get(key); if (old) { setGot({ key, parts: old }); return }
    const c = new AbortController(), wait = setTimeout(async () => {
      try {
        const r = await fetch('/api/address', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.any([c.signal, AbortSignal.timeout(16000)]), body: JSON.stringify({ lat: p.lat, lng: p.lng, lang }) }), j = await r.json() as { ok: boolean; parts?: Parts }
        if (j.ok && j.parts) known.set(key, j.parts)
        setGot({ key, parts: j.parts ?? null })
      } catch { if (!c.signal.aborted) setGot({ key, parts: null }) }
    }, 400)
    return () => { clearTimeout(wait); c.abort() }
  }, [key, turn]) // eslint-disable-line react-hooks/exhaustive-deps
  const again = useCallback(() => { setGot(null); setTurn((x) => x + 1) }, [])
  useEffect(() => { if (got && !got.parts) { addEventListener('online', again); return () => removeEventListener('online', again) } }, [got, again])
  const mine = got?.key === key ? got : null
  return { parts: p ? { ...NO_PARTS, ...mine?.parts, ...ownParts(p, lang) } : null, state: !p ? '' as const : !mine ? 'busy' as const : mine.parts ? 'ok' as const : 'none' as const, again }
}
