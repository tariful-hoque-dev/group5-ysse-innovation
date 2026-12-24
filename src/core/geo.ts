import unionsJson from '../data/unions.json'
import placesJson from '../data/places.json'
import areasJson from '../data/areas.json'
import type { LatLng, LocSource } from './types'

export type Union = {
  id: string; en: string; bn: string; upazila: string; upazila_bn: string
  lat: number; lng: number; r: number; poly: [number, number][]
  /** A whole district outside Feni, where we know no unions. The value is its division. */ wide?: string
}
export type Place = { id: string; en: string; bn: string; kind: string; lat: number; lng: number; union: string }
export const UNIONS = unionsJson as unknown as Union[]
export const PLACES = placesJson as unknown as Place[]
/** The other 63 districts. Each one counts as a single, very rough area, so an SOS from there has a name and a place too. */
export const WIDE: Union[] = (areasJson as unknown as [number, string, string, string, number, number, number][]).map(([id, en, bn, div, lat, lng, r]) => ({ id: `d${id}`, en: `${en} district`, bn: `${bn} জেলা`, upazila: en, upazila_bn: bn, lat, lng, r, poly: [], wide: div }))
const byId = new Map([...UNIONS, ...WIDE].map((u) => [u.id, u]))
export const unionById = (id: string | null | undefined) => (id ? byId.get(id) : undefined)

const RAD = Math.PI / 180
/** Metres between two points. */
export function distanceM(a: LatLng, b: LatLng): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2
  return 12742000 * Math.asin(Math.sqrt(h))
}

export function insideUnion(p: LatLng, u: Union): boolean {
  let inside = false
  for (let i = 0, j = u.poly.length - 1; i < u.poly.length; j = i++) {
    const [ya, xa] = u.poly[i], [yb, xb] = u.poly[j]
    if (ya > p.lat !== yb > p.lat && p.lng < ((xb - xa) * (p.lat - ya)) / (yb - ya) + xa) inside = !inside
  }
  return inside
}
export const unionAt = (p: LatLng) => UNIONS.find((u) => insideUnion(p, u))
/** Where we know the unions, the roads and the teams: Feni. An SOS is taken from everywhere in Bangladesh. */
export const inServiceArea = (p: LatLng) => p.lat > 22.7 && p.lat < 23.32 && p.lng > 91.2 && p.lng < 91.62
/** Any point in Bangladesh, a little beyond its border. */
export const inBangladesh = (p: LatLng) => p.lat > 20.5 && p.lat < 26.7 && p.lng > 88 && p.lng < 92.75

export const normal = (s: string) =>
  s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim()

/** Spelling without vowels and doubled letters: "Fulgazi", "Phulgaji" and "fulgazee" meet here. */
export const skeleton = (s: string) =>
  normal(s).replace(/ph/g, 'f').replace(/[jz]/g, 'j').replace(/[ckq]h?/g, 'k').replace(/v|bh/g, 'b')
    .replace(/([dgtps])h/g, '$1').replace(/[aeiouyw]/g, '').replace(/(.)\1+/g, '$1').replace(/ /g, '')

const ALIASES: Record<string, string[]> = {
  'feni-municipality': ['feni sadar', 'feni town', 'mohipal', 'ফেনী সদর', 'ফেনী শহর', 'মহিপাল'],
  'parshuram-municipality': ['parshuram', 'porshuram', 'পরশুরাম', 'পরশুরাম বাজার'],
  'chhagalnaiya-municipality': ['chhagalnaiya', 'chagolnaiya', 'chagalnaiya', 'ছাগলনাইয়া'],
  'fulgazi': ['fulgazi bazar', 'phulgazi', 'ফুলগাজী', 'ফুলগাজি'],
  'gmhat': ['gm hat', 'g m hat', 'জিএমহাট', 'জি এম হাট'],
  'baksh-mohammad': ['box mahmud', 'boksh mahmud', 'baksh mahmud', 'বক্স মাহমুদ'],
  'munshirhat': ['munshir hat', 'munsirhat', 'মুন্সির হাট', 'মুন্সিরহাট'],
  'pathannagar': ['pathan nagar', 'পাঠান নগর'],
  'panchgachhiya': ['pachgachia', 'pasgasia', 'পাঁচ গাছিয়া'],
  'lemua': ['lemuya', 'লেমুয়া'],
}
type Name = { key: string; id: string; kind: 'union' | 'place' }
const NAMES: Name[] = [
  ...UNIONS.flatMap((u) =>
    [u.en, u.bn, ...(ALIASES[u.id] ?? [])].map((n) => ({ key: normal(n), id: u.id, kind: 'union' as const }))),
  ...PLACES.filter((p) => p.kind !== 'place').flatMap((p) =>
    [p.en, p.bn].filter((n) => normal(n).length > 6).map((n) => ({ key: normal(n), id: p.id, kind: 'place' as const }))),
].sort((a, b) => b.key.length - a.key.length)
const GENERIC = new Set(['masjid', 'mosque', 'jame masjid', 'jame mosque', 'baitul mamur jame masjid', 'হাসপাতাল', 'মসজিদ', 'জামে মসজিদ', 'central mosque', 'central jame masjid'])

const counts = new Map<string, number>()
for (const n of NAMES) if (n.kind === 'place') counts.set(n.key, (counts.get(n.key) ?? 0) + 1)

export type Found = LatLng & { radius_m: number; source: LocSource; union_id: string; name: string }

/** Finds the most exact known name in free text: a landmark first, then a union. */
export function findPlace(text: string): Found | null {
  const t = ` ${normal(text)} `
  let union: Union | undefined
  for (const n of NAMES) {
    if (GENERIC.has(n.key) || (n.kind === 'place' && counts.get(n.key)! > 1)) continue
    // Bangla adds endings to a name (ফুলগাজীতে), so only the start must match a word.
    const bangla = /[\u0980-\u09ff]/.test(n.key)
    if (!t.includes(bangla ? ` ${n.key}` : ` ${n.key} `)) continue
    if (n.kind === 'place') {
      const p = PLACES.find((x) => x.id === n.id)!
      return { lat: p.lat, lng: p.lng, radius_m: 450, source: 'landmark', union_id: p.union, name: p.en || p.bn }
    }
    union ??= byId.get(n.id)
  }
  if (!union) {
    const words = normal(text).split(' ')
    const grams = [...words, ...words.slice(1).map((w, i) => words[i] + w)].filter((w) => w.length > 5 && /^[a-z]+$/.test(w)).map(skeleton)
    union = UNIONS.find((u) => {
      const s = skeleton(u.en.replace(' Municipality', ''))
      return s.length > 3 && grams.includes(s)
    })
  }
  return union
    ? { lat: union.lat, lng: union.lng, radius_m: union.r, source: 'union', union_id: union.id, name: union.en }
    : null
}
