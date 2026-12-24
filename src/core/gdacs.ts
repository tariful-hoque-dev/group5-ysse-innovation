import type { LatLng } from './types'
/** A flood that GDACS (United Nations and European Commission) reports as going on now and that touches Bangladesh. */
export type FloodAlert = LatLng & { id: string; level: 'Green' | 'Orange' | 'Red'; from: string; to: string; url: string }
type Feature = { geometry?: { coordinates?: unknown }; properties?: Record<string, unknown> & { affectedcountries?: { iso3?: string }[] } }
/** Reads the answer of GDACS. Null when it is not an answer we know, so "no alert" is never said by mistake. */
export function readGdacs(json: unknown): FloodAlert[] | null {
  const list = (json as { features?: Feature[] } | null)?.features
  if (!Array.isArray(list)) return null
  return list.flatMap((f): FloodAlert[] => {
    const p = f.properties, c = f.geometry?.coordinates as [number, number] | undefined, no = (x: unknown) => (/^\d{1,12}$/.test(String(x)) ? String(x) : null)
    if (!p || p.eventtype !== 'FL' || String(p.iscurrent) !== 'true' || !(p.iso3 === 'BGD' || p.affectedcountries?.some((x) => x.iso3 === 'BGD'))) return []
    const id = no(p.eventid), part = no(p.episodeid), level = (['Green', 'Orange', 'Red'] as const).find((x) => x === p.alertlevel)
    if (!id || !part || !level || !Array.isArray(c) || !c.every(Number.isFinite)) return []
    return [{ id, level, lat: c[1], lng: c[0], from: String(p.fromdate).slice(0, 10), to: String(p.todate).slice(0, 10), url: `https://www.gdacs.org/report.aspx?eventid=${id}&episodeid=${part}&eventtype=FL` }]
  })
}
