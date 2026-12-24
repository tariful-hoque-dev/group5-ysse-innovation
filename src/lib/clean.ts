import { areaAt } from '@/core/districts'
import { inBangladesh, unionById } from '@/core/geo'
import { blankReport } from '@/core/pipeline'
import type { Channel, Danger, Mode, Report, Water } from '@/core/types'

const DANGERS = ['drowning', 'building', 'medical', 'trapped', 'food', 'other']
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** Postgres refuses a zero character and half an emoji (what a cut at the limit can leave), and the whole SOS with it. So they go. */
export const plain = (s: string) => s.replace(/[\p{Cs}\0]/gu, '')
export const text = (v: unknown, max: number): string | null => (typeof v === 'string' ? plain(plain(v).trim().slice(0, max)) || null : null)
export const whole = (v: unknown, max: number): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN
  return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n)) : null
}
export const real = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Reports come from phones we do not control, so every field is checked. Times in the future are pulled back. */
export function cleanReport(v: Record<string, unknown>, mode: Mode, channel: Channel, now: string): Report {
  const lat = real(v.lat), lng = real(v.lng), spot = lat != null && lng != null && inBangladesh({ lat, lng }) ? { lat, lng } : null
  const made = typeof v.created_at === 'string' ? Date.parse(v.created_at) : NaN, t = Date.parse(now)
  const created = Number.isFinite(made) && made <= t && made > t - 7 * 864e5 ? new Date(made).toISOString() : now
  const union = unionById(text(v.union_id, 60))
  const water = whole(v.water_level, 5), src = v.loc_source === 'landmark' ? 'landmark' : 'gps'
  const code = text(v.household_code, 8)?.toUpperCase() ?? null
  return blankReport({
    ...(typeof v.id === 'string' && UUID.test(v.id) ? { id: v.id.toLowerCase() } : {}),
    mode, channel, created_at: created, received_at: now,
    raw_text: text(v.raw_text, 1000) ?? '', carried_by: text(v.carried_by, 60), sender_name: text(v.sender_name, 80), phone: text(v.phone, 20),
    household_code: code && /^RQ\d{4,5}$/.test(code) ? code : null,
    people: whole(v.people, 500) || null, children: whole(v.children, 500), elderly: whole(v.elderly, 500), sick: whole(v.sick, 500),
    water_level: water as Water, danger: DANGERS.includes(v.danger as string) ? (v.danger as Danger) : null,
    ...(spot ? { ...spot, radius_m: Math.max(10, Math.min(5000, whole(v.radius_m, 5000) ?? 60)), loc_source: src, union_id: areaAt(spot)?.id ?? null }
      : union ? { union_id: union.id } : {}),
    place_text: text(v.place_text, 160), device_id: text(v.device_id, 60),
  })
}
