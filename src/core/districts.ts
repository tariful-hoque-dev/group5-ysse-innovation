/**
 * The 64 districts and 8 divisions of Bangladesh with their real borders.
 * Borders: Bangladesh Bureau of Statistics through OCHA (COD-AB, reviewed June 2025), CC BY 3.0 IGO, WGS 84. Simplified with shared edges, so neighbours have no gap and no overlap.
 * Flood risk: INFORM Bangladesh 2022, Ministry of Disaster Management and Relief with the UN, CC BY. How the file is made: docs/GIS_MAP.md.
 */
import raw from '@/data/districts.json'
import { distanceM, unionAt, unionById, type Union } from './geo'
import type { LatLng } from './types'

export type Ring = [number, number][]
export type District = { id: string; en: string; bn: string; /** Division. */ div: string; /** Square kilometres. */ area: number; /** Number of upazilas. */ up: number; /** A point well inside, for the name. */ at: [number, number]; near: string[]; /** 0 to 10. */ risk: number | null; zone: string; arcs: number[][][] }
type Raw = { scale: [number, number]; move: [number, number]; arcs: number[][]; list: District[] }
const R = raw as unknown as Raw
export const DISTRICTS: readonly District[] = R.list
export const DIVISIONS = [
  { id: '30', bn: 'ঢাকা', en: 'Dhaka' }, { id: '20', bn: 'চট্টগ্রাম', en: 'Chattogram' }, { id: '50', bn: 'রাজশাহী', en: 'Rajshahi' }, { id: '40', bn: 'খুলনা', en: 'Khulna' },
  { id: '10', bn: 'বরিশাল', en: 'Barishal' }, { id: '60', bn: 'সিলেট', en: 'Sylhet' }, { id: '55', bn: 'রংপুর', en: 'Rangpur' }, { id: '45', bn: 'ময়মনসিংহ', en: 'Mymensingh' },
] as const
export const ZONES: Record<string, { bn: string; en: string }> = {
  'Cross Cutting Area': { bn: 'মিশ্র এলাকা', en: 'Cross-cutting area' }, 'Barind and Drought Prone Areas': { bn: 'বরেন্দ্র ও খরাপ্রবণ এলাকা', en: 'Barind and drought-prone area' }, 'Coastal Zone': { bn: 'উপকূলীয় এলাকা', en: 'Coastal zone' },
  'Chittagong Hill Tract and Coast': { bn: 'পার্বত্য চট্টগ্রাম ও উপকূল', en: 'Chattogram Hill Tracts and coast' }, 'Haor and Flash Flood Area': { bn: 'হাওর ও পাহাড়ি ঢলের এলাকা', en: 'Haor and flash flood area' },
}
/** The pilot district: only here we know the unions, the roads and the teams. */
export const HOME = '2030'
const byId = new Map(DISTRICTS.map((d) => [d.id, d]))
export const district = (id: string | null | undefined) => (id ? byId.get(id) ?? null : null)
export const division = (id: string) => DIVISIONS.find((x) => x.id === id)!

// Every piece of border is stored once and as steps from the point before.
const arcs: Ring[] = R.arcs.map((a) => { let x = 0, y = 0; const out: Ring = []; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; out.push([y * R.scale[1] + R.move[1], x * R.scale[0] + R.move[0]]) } return out })
const ringOf = (ix: number[]) => { const out: Ring = []; for (const i of ix) { const p = i >= 0 ? arcs[i] : [...arcs[~i]].reverse(); out.push(...(out.length ? p.slice(1) : p)) } return out }
const kept = new Map<string, Ring[][]>()
/** The land of a district: one or more pieces, each with its outer ring first and holes after it. */
export function shapeOf(d: District): Ring[][] { let s = kept.get(d.id); if (!s) kept.set(d.id, (s = d.arcs.map((p) => p.map(ringOf)))); return s }
const owners = arcs.map(() => new Set<string>())
for (const d of DISTRICTS) for (const p of d.arcs) for (const r of p) for (const i of r) owners[i >= 0 ? i : ~i].add(d.id)
/** Borders between two divisions. */
export const divisionLines = (): Ring[] => arcs.filter((_, i) => { const o = [...owners[i]]; return o.length > 1 && byId.get(o[0])!.div !== byId.get(o[1])!.div })
/** The outer border of the country, with the coast and the islands. */
export const outline = (): Ring[] => arcs.filter((_, i) => owners[i].size === 1)

const inRing = (p: LatLng, r: Ring) => { let inside = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, e] = r[j]; if (a > p.lat !== c > p.lat && p.lng < ((e - b) * (p.lat - a)) / (c - a) + b) inside = !inside } return inside }
/** The district a point lies in. Feni comes from the exact union borders, because every case is there. */
export const districtAt = (p: LatLng): District | null => (unionAt(p) ? byId.get(HOME)! : DISTRICTS.find((d) => shapeOf(d).some((s) => inRing(p, s[0]) && !s.slice(1).some((h) => inRing(p, h)))) ?? null)
/** The area an SOS belongs to: a union in Feni, or a whole district elsewhere. Simplified coasts leave out river islands, so up to 3 km from a border still counts. */
export function areaAt(p: LatLng): Union | undefined {
  const u = unionAt(p); if (u) return u
  let d = districtAt(p)
  if (!d) { let best = 3000; for (const x of DISTRICTS) for (const s of shapeOf(x)) for (const [lat, lng] of s[0]) { if (Math.abs(lat - p.lat) > 0.03 || Math.abs(lng - p.lng) > 0.03) continue; const m = distanceM(p, { lat, lng }); if (m < best) { best = m; d = x } } }
  return d ? unionById(`d${d.id}`) : undefined
}
/** The district of a union or of a whole-district area. */
export const districtOf = (area: string) => (/^d\d{4}$/.test(area) ? area.slice(1) : HOME)
export const boxOf = (list: readonly District[]): [[number, number], [number, number]] => {
  let a = 90, b = 180, c = -90, e = -180
  for (const d of list) for (const s of shapeOf(d)) for (const [y, x] of s[0]) { a = Math.min(a, y); b = Math.min(b, x); c = Math.max(c, y); e = Math.max(e, x) }
  return [[a, b], [c, e]]
}

/** Older and other common spellings. */
const ALSO: Record<string, string> = {
  '1006': 'Barisal', '1042': 'Jhalokathi Jhalakathi Jhalakati ঝালকাঠী', '2003': 'বান্দরবন', '2012': 'Brahamanbaria B.Baria Bbaria ব্রাহ্মনবাড়িয়া বি.বাড়িয়া', '2015': 'Chittagong Ctg চিটাগাং', '2019': 'Comilla', '2022': 'Coxs Bazar Coxbazar', '2046': 'Khagrachari Khagrachori', '2051': 'Laxmipur Lakhsmipur লক্ষীপুর', '2084': 'রাঙামাটি',
  '3048': 'Kishorganj', '3059': 'Munshigonj মুন্সিগঞ্জ', '3067': 'Narayangonj', '3068': 'Narshingdi নরসিংদি', '3086': 'Shariyatpur শরিয়তপুর', '4041': 'Jessore', '4044': 'Jhenidah', '4572': 'Netrokona নেত্রকোণা', '5010': 'Bogra', '5070': 'Nawabganj Chapai Nababganj চাপাইনবাবগঞ্জ নবাবগঞ্জ', '5594': 'ঠাকুরগাও', '6036': 'Hobiganj', '6058': 'Maulvibazar Moulvi Bazar মৌলভিবাজার', '5077': '', '3035': 'Gopalgonj',
}
/** One form for both ways of writing য়, ড়, ঢ়, without marks and spaces. */
const plain = (s: string) => s.normalize('NFC').replace(/\u09af\u09bc/g, '\u09df').replace(/\u09a1\u09bc/g, '\u09dc').replace(/\u09a2\u09bc/g, '\u09dd').toLowerCase().replace(/[^a-z\u0980-\u09ff]/g, '')
const words = new Map(DISTRICTS.map((d) => [d.id, [d.en, d.bn, ...(ALSO[d.id] ?? '').split(' ')].map(plain).filter(Boolean).concat(plain(ALSO[d.id] ?? ''))]))
/** Districts by English or Bangla name, the ones that begin with the text first. An empty text gives all of the division. */
export function findDistricts(text: string, div: string | null): District[] {
  const q = plain(text), list = DISTRICTS.filter((d) => !div || d.div === div)
  if (!q) return text.trim() ? [] : [...list].sort((a, b) => a.en.localeCompare(b.en))
  const rank = (d: District) => { const w = words.get(d.id)!; return w.some((x) => x === q) ? 0 : w.some((x) => x.startsWith(q)) ? 1 : w.some((x) => x.includes(q)) ? 2 : 9 }
  return list.map((d) => [rank(d), d] as const).filter(([r]) => r < 9).sort((a, b) => a[0] - b[0] || a[1].en.localeCompare(b[1].en)).map(([, d]) => d)
}
