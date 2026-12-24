import { unionAt } from './geo'
import type { LatLng } from './types'

/** The parts of an address. A part that nobody knows stays null: we never fill it in ourselves. */
export type Parts = { road: string | null; road_no: string | null; house: string | null; area: string | null; ward: string | null; union: string | null; upazila: string | null; district: string | null; division: string | null; postcode: string | null }
export const PART_NAMES: [keyof Parts, string, string][] = [
  ['road', 'রাস্তা', 'Road or street'], ['road_no', 'রোড নম্বর', 'Road number'], ['house', 'বাড়ি নম্বর', 'House number'], ['area', 'গ্রাম বা এলাকা', 'Village or area'], ['ward', 'ওয়ার্ড', 'Ward'],
  ['union', 'ইউনিয়ন বা পৌরসভা', 'Union or municipality'], ['upazila', 'উপজেলা', 'Upazila'], ['district', 'জেলা', 'District'], ['division', 'বিভাগ', 'Division'], ['postcode', 'পোস্ট কোড', 'Postcode'],
]
export const NO_PARTS: Parts = { road: null, road_no: null, house: null, area: null, ward: null, union: null, upazila: null, district: null, division: null, postcode: null }
const clean = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null)
/** "Feni District" → "Feni". The label beside it already says what it is. */
const bare = (v: string | null) => v?.replace(/\s*(?:Hill District|District|Division|Upazila|Union|জেলা|বিভাগ|উপজেলা|ইউনিয়ন)$/i, '').trim() || null

/** The answer of OpenStreetMap (Nominatim), part by part. Only what it really says. */
export function readAddress(v: unknown): Parts | null {
  const a = (v as { address?: Record<string, unknown> } | null)?.address
  if (!a || typeof a !== 'object') return null
  const get = (...k: string[]) => { for (const x of k) { const c = clean(a[x]); if (c) return c } return null }
  const road = get('road', 'pedestrian', 'footway', 'path'), extra = (v as { category?: string; extratags?: Record<string, unknown> | null })
  // "Road 12", "রোড নং ১২", "Road No. 12/A", or the number that the road carries on the map, such as Z1031.
  const no = road?.match(/(?:road|rd|রোড|সড়ক)\s*(?:no\.?|number|নং|নম্বর)?\s*[-#:.]?\s*([0-9০-৯]+(?:\s*\/?\s*[A-Zক-হ](?![\p{L}\p{M}]))?)/iu)?.[1]?.trim() ?? (extra.category === 'highway' ? clean(extra.extratags?.ref) : null)
  const small = get('city_district', 'borough', 'quarter'), ward = get('ward') ?? (small && /ward|ওয়ার্ড/i.test(small) ? small : null)
  return {
    road, road_no: no, house: get('house_number', 'house_name', 'building'), area: get('village', 'hamlet', 'neighbourhood', 'residential', 'suburb', 'locality', 'quarter', 'town'), ward,
    union: bare(get('union', 'municipality')), upazila: bare(get('county', 'subdistrict')), district: bare(get('state_district', 'district')), division: bare(get('state')), postcode: get('postcode'),
  }
}
/** What our own map knows with no internet: union, upazila, district and division inside Feni. Here the official boundaries win. */
export function ownParts(p: LatLng, lang: 'bn' | 'en'): Partial<Parts> {
  const u = unionAt(p)
  return u ? { union: lang === 'bn' ? u.bn : u.en, upazila: lang === 'bn' ? u.upazila_bn : u.upazila, district: lang === 'bn' ? 'ফেনী' : 'Feni', division: lang === 'bn' ? 'চট্টগ্রাম' : 'Chattogram' } : {}
}
/** One line for the control room. Repeated names are written once. */
export function oneLine(p: Parts, lang: 'bn' | 'en'): string {
  const house = p.house && (lang === 'bn' ? `বাড়ি ${p.house}` : `House ${p.house}`), no = p.road_no && !p.road?.includes(p.road_no) ? (lang === 'bn' ? `রোড ${p.road_no}` : `Road ${p.road_no}`) : null
  return [...new Set([house, p.road, no, p.area, p.ward, p.union, p.upazila, p.district && (p.postcode ? `${p.district} ${p.postcode}` : p.district)].filter((x): x is string => !!x))].join(', ').slice(0, 160)
}
/** Any point in Bangladesh, a little beyond its border. */
export const inBangladesh = (p: LatLng) => p.lat > 20.5 && p.lat < 26.7 && p.lng > 88 && p.lng < 92.75
