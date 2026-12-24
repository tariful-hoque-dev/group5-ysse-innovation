import { useEffect, useState } from 'react'
import { inBangladesh, inServiceArea, unionAt, type Union } from '@/core/geo'
import type { LatLng } from '@/core/types'

/**
 * The area of a point: the union in Feni, the whole district elsewhere. The district borders are fetched only for people outside Feni.
 * `away` is true for every place where ResQNet has no team of its own yet. `out` means that the point is not in Bangladesh.
 */
export function useArea(p: LatLng | null | undefined): { area: Union | null; away: boolean; out: boolean } {
  const key = p ? `${p.lat.toFixed(4)},${p.lng.toFixed(4)}` : '', own = p ? unionAt(p) ?? null : null, [got, set] = useState<{ key: string; area: Union | null } | null>(null)
  useEffect(() => {
    if (!p || own || !inBangladesh(p)) return
    let old = false
    // With no internet on the very first visit the borders may be missing. Then the place still counts, only without its name.
    void import('@/core/districts').then((m) => { if (!old) set({ key, area: m.areaAt(p) ?? null }) }).catch(() => {})
    return () => { old = true }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const mine = got?.key === key ? got : null
  return { area: own ?? mine?.area ?? null, away: !!p && !own && !inServiceArea(p), out: !!p && !own && (!inBangladesh(p) || (!!mine && !mine.area && !inServiceArea(p))) }
}
