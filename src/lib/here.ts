'use client'
import { useCallback, useEffect, useState } from 'react'
import { distanceM, unionById } from '@/core/geo'
import type { LatLng } from '@/core/types'
import { kvGet, kvSet, type MyHome } from './store'
import { askGps, whyNot, type NoGps } from '@/ui/place'

export type Here = LatLng & { from: 'gps' | 'home'; m?: number }
/** Where the person is. GPS is asked for only after a press, or when it was allowed before. */
export function useHere(home: MyHome | null | undefined) {
  const [gps, set] = useState<(LatLng & { m?: number }) | null>(null), [state, setState] = useState<'' | 'busy' | 'fail'>(''), [why, setWhy] = useState<NoGps>('off')
  const ask = useCallback(async (early?: (p: LatLng) => void) => {
    setState('busy')
    try { const p = await askGps(undefined, undefined, (s) => { set({ lat: s.lat, lng: s.lng, m: s.radius_m }); early?.(s) }), x = { lat: p.lat, lng: p.lng, m: p.radius_m }; set(x); setState(''); void kvSet('here', { ...x, at: Date.now() }).catch(() => {}); return x } catch (e) { setWhy(whyNot(e)); setState('fail'); return null }
  }, [])
  useEffect(() => {
    void kvGet<LatLng & { at: number; m?: number }>('here').then((h) => { if (h && Date.now() - h.at < 1800e3) set((x) => x ?? { lat: h.lat, lng: h.lng, m: h.m }) })
    navigator.permissions?.query({ name: 'geolocation' }).then((p) => { if (p.state === 'granted') void ask() }).catch(() => {})
  }, [ask])
  const u = home && unionById(home.union_id), at: LatLng | null = home?.lat != null ? { lat: home.lat, lng: home.lng! } : u ? { lat: u.lat, lng: u.lng } : null
  const here: Here | null = gps ? { ...gps, from: 'gps' } : at ? { ...at, from: 'home' } : null
  return { here, state, why, ask }
}
export const nearest = <T extends LatLng>(list: T[], p: LatLng | null): (T & { m: number | null })[] => list.map((x) => ({ ...x, m: p ? distanceM(p, x) : null })).sort((a, b) => (a.m ?? 0) - (b.m ?? 0))
export const wayTo = (p: LatLng) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`
