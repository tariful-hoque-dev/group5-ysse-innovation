import { unionAt, unionById } from './geo'
import { blankReport } from './pipeline'
import type { Danger, Report, Water } from './types'

const D: Danger[] = ['drowning', 'building', 'medical', 'trapped', 'food', 'other']
const HEAD = 'RQ1|'
export const PER_CODE = 3
/** Packs reports into short text, small enough for an old phone to show and read as a QR code. */
export function packQr(list: Report[]): string {
  return HEAD + JSON.stringify(list.map((r) => [
    r.id.replaceAll('-', ''), Math.floor(Date.parse(r.created_at) / 1000).toString(36), r.mode === 'drill' ? 1 : 0, r.household_code ?? 0, r.people ?? 0, r.children ?? 0, r.elderly ?? 0, r.sick ?? 0,
    r.water_level ?? -1, r.danger ? D.indexOf(r.danger) : -1, r.lat != null ? +r.lat.toFixed(5) : 0, r.lng != null ? +r.lng.toFixed(5) : 0, r.radius_m ?? 0, r.union_id ?? 0, r.phone ?? 0, r.raw_text.slice(0, 90),
  ]))
}
export function unpackQr(s: string, carrier: string): Report[] | null {
  if (!s.startsWith(HEAD)) return null
  try {
    const rows = JSON.parse(s.slice(HEAD.length)) as (string | number)[][]
    return rows.slice(0, 10).map((v) => {
      const h = String(v[0])
      if (!/^[0-9a-f]{32}$/.test(h)) throw new Error('id')
      const lat = Number(v[10]), lng = Number(v[11]), spot = lat ? { lat, lng, radius_m: Number(v[12]) || 60, loc_source: 'gps' as const, ...(unionAt({ lat, lng }) ? { union_id: unionAt({ lat, lng })!.id } : {}) } : {}
      const u = unionById(v[13] ? String(v[13]) : null)
      return blankReport({
        id: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, mode: v[2] ? 'drill' : 'live', channel: 'qr', carried_by: carrier,
        created_at: new Date(parseInt(String(v[1]), 36) * 1000).toISOString(), household_code: v[3] ? String(v[3]) : null, people: Number(v[4]) || null, children: Number(v[5]) || null,
        elderly: Number(v[6]) || null, sick: Number(v[7]) || null, water_level: Number(v[8]) >= 0 ? (Number(v[8]) as Water) : null, danger: D[Number(v[9])] ?? null,
        union_id: u?.id ?? null, ...spot, phone: v[14] ? String(v[14]) : null, raw_text: String(v[15] ?? ''),
      })
    })
  } catch { return null }
}
