/**
 * Makes public/services.json: hospitals, clinics, fire stations, police stations and shelters of all Bangladesh.
 *   npx vite-node -c vitest.config.ts scripts/gis/build_services.ts <folder with the downloaded files> <date>
 * Sources: OpenStreetMap through the Overpass API (ODbL), and for Ukhiya and Teknaf the cyclone shelters of the District Relief and Rehabilitation Officer, mapped by REACH (CC BY, 2019).
 * Nothing is added by hand. A record without a name keeps an empty name, and the app says so.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { distanceM } from '../../src/core/geo'
import { districtAt } from '../../src/core/districts'
import { SERVICE_KINDS, type ServiceKind } from '../../src/core/services'

type El = { type: 'node' | 'way' | 'relation'; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }
type Rec = { id: string; kind: ServiceKind; en: string; bn: string; lat: number; lng: number; phone: string; open: string; addr: string; district: string; src: 0 | 1 }
const dir = process.argv[2], date = process.argv[3]
const read = (f: string): El[] => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as { elements: El[] }).elements
const bangla = /[\u0980-\u09ff]/, tidy = (s = '') => s.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 90)
const CYCLONE = /cyclone|cylone|cyclon|সাইক্লোন|ঘূর্ণিঝড়/i, SHELTER = /shelter|আশ্রয়\s?কেন্দ্র/i
/** Housing projects, bus stops and garden roofs carry the same word but save nobody from a flood. */
const NOT = /ashr?ay[ao]n|আশ্রয়ণ|আশ্রয়ন|prok[ao]lp[ao]|ab[ao]s[ao]n|আবাসন|passenger|jatri|যাত্রী|bus |park|project|core shelter|animal|dog|cat |apparel|food|orphan|transitional|w[eo]men|housing|diamond|asent|limited|hostel|road\(|scout|camp /i
function kindOf(t: Record<string, string>): ServiceKind | null {
  if (t.disused === 'yes' || t.abandoned === 'yes' || t['disused:amenity'] || t.veterinary || /veterinary/.test(t.amenity ?? '')) return null
  const name = `${t.name ?? ''} ${t['name:en'] ?? ''} ${t['name:bn'] ?? ''}`
  if (t.amenity === 'fire_station') return 'fire'
  if (t.amenity === 'police') return t.police_alarm_box ? null : 'police'
  if (t.amenity === 'coast_guard' || t.emergency === 'ambulance_station' || t.emergency === 'lifeboat_station') return 'other'
  if (CYCLONE.test(name) || /cdmp\.org\.bd\/csdb/.test(t.source ?? '') || t['assembly_point:tornado'] === 'yes') return NOT.test(name) && !CYCLONE.test(name) ? null : 'cyclone'
  if (t.amenity === 'hospital' || t.healthcare === 'hospital') return /\b(pet|vet|animal)\b|পশু/i.test(name) ? null : 'hospital'
  if (/^(clinic|doctors)$/.test(t.amenity ?? '') || /^(clinic|centre|birthing_centre)$/.test(t.healthcare ?? '')) return /diagnostic|pharmacy|laborator|\blab\b|dental|physio/i.test(name) ? null : 'clinic'
  if (/^(public_transport|gazebo|weather_shelter|pavilion|picnic_shelter|residential|home_shelter|basic_hut|lean_to|rock_shelter)$/.test(t.shelter_type ?? '')) return null
  if (SHELTER.test(name) && !NOT.test(name) && !/^\s*(shelter|civil shelter|community shelter)\s*$/i.test(name)) return 'shelter'
  return null
}
const all = new Map<string, Rec>()
for (const f of ['hosp.json', 'clinic.json', 'fire.json', 'shelter1.json', 'shelter2.json']) for (const e of read(f)) {
  const t = e.tags ?? {}, kind = kindOf(t), lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon
  if (!kind || lat == null || lng == null) continue
  const d = districtAt({ lat, lng }); if (!d) continue
  const n = tidy(t.name), en = tidy(t['name:en']) || (bangla.test(n) ? '' : n), bn = tidy(t['name:bn']) || (bangla.test(n) ? n : '')
  const phone = (t.phone ?? t['contact:phone'] ?? t['contact:mobile'] ?? '').split(/[;,/]/)[0].replace(/[^\d+]/g, '')
  all.set(`${e.type[0]}${e.id}`, { id: `${e.type[0]}${e.id}`, kind, en, bn, lat, lng, district: d.id, src: 0, phone: /^(\+?88)?0\d{8,10}$/.test(phone) || /^(999|102|16\d{3})$/.test(phone) ? phone : '', open: tidy(t.opening_hours).slice(0, 40), addr: tidy([t['addr:street'], t['addr:place'], t['addr:village'], t['addr:city']].filter(Boolean).join(', ')).slice(0, 70) })
}
for (const r of JSON.parse(readFileSync(join(dir, 'reach/drro.json'), 'utf8')) as { id: string; lat: number; lng: number; en: string | null; bn: string | null; up: string }[]) {
  const d = districtAt(r); if (!d) continue
  all.set(`r${r.id}`, { id: `r${r.id}`, kind: 'cyclone', en: tidy(r.en ?? ''), bn: tidy(r.bn ?? ''), lat: r.lat, lng: r.lng, district: d.id, src: 1, phone: '', open: '', addr: r.up })
}
/** The same place is often drawn twice, as a point and as a building. The record that knows more stays. */
const worth = (r: Rec) => (r.src ? 4 : 0) + (r.en ? 2 : 0) + (r.bn ? 2 : 0) + (r.phone ? 1 : 0), key = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]/g, '')
const kept: Rec[] = []
for (const r of [...all.values()].sort((a, b) => worth(b) - worth(a) || a.id.localeCompare(b.id))) {
  const twin = kept.some((k) => k.kind === r.kind && Math.abs(k.lat - r.lat) < 0.004 && Math.abs(k.lng - r.lng) < 0.004 && (() => {
    const m = distanceM(k, r), same = (!!r.en && key(k.en) === key(r.en)) || (!!r.bn && key(k.bn) === key(r.bn)), none = !r.en && !r.bn
    return (same && m < 350) || (none && m < 60 && !!(k.en || k.bn)) || m < 8
  })())
  if (!twin) kept.push(r)
}
kept.sort((a, b) => a.district.localeCompare(b.district) || SERVICE_KINDS.indexOf(a.kind) - SERVICE_KINDS.indexOf(b.kind) || a.id.localeCompare(b.id))
const list = kept.map((r) => { const x: (string | number)[] = [r.id, SERVICE_KINDS.indexOf(r.kind), Math.round(r.lat * 1e5), Math.round(r.lng * 1e5), Number(r.district), r.en, r.bn === r.en ? '' : r.bn, r.phone, r.open, r.addr]; while (x.at(-1) === '') x.pop(); return x })
writeFileSync('public/services.json', JSON.stringify({ at: date, list }))
const count: Record<string, number> = {}; for (const r of kept) count[r.kind] = (count[r.kind] ?? 0) + 1
console.log(count, 'districts', new Set(kept.map((r) => r.district)).size, 'without a name', kept.filter((r) => !r.en && !r.bn).length)
for (const k of SERVICE_KINDS) console.log(k, 'districts', new Set(kept.filter((r) => r.kind === k).map((r) => r.district)).size)
console.log(kept.filter((r) => r.kind === 'shelter' || r.kind === 'other').map((r) => `${r.kind} ${r.en}|${r.bn}`).join('\n'))
