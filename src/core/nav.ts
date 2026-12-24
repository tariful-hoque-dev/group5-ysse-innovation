/**
 * The way from a flooded place to a hospital or a shelter, on the open road map of all Bangladesh.
 * Two free services know the roads (Valhalla of FOSSGIS, and the OSRM demo). Neither of them knows about water: only the closed roads and
 * flooded areas that our own control room marked are avoided, so the app always says that a way is not proven to be safe.
 */
import { distanceM } from './geo'
import type { LatLng } from './types'

export type Avoid = LatLng & { radius_m: number; label: string; kind: 'block' | 'flood' }
export type Turn = 'start' | 'end' | 'straight' | 'slight_right' | 'right' | 'sharp_right' | 'uturn' | 'sharp_left' | 'left' | 'slight_left' | 'roundabout' | 'ferry' | 'merge'
export type WayStep = { turn: Turn; road: string; m: number; at: [number, number] }
export type Way = { by: 'valhalla' | 'osrm' | 'line'; m: number; minutes: number | null; line: [number, number][]; steps: WayStep[]; /** Marked places that this way still goes through. */ through: string[]; /** How many marked places the map service was asked to avoid. */ avoided: number }

/** Both services pack a line into letters: Valhalla with six decimals, Google and OSRM with five. */
export function unpackLine(s: string, decimals = 6): [number, number][] {
  const out: [number, number][] = [], f = 10 ** decimals
  let i = 0, lat = 0, lng = 0
  const next = () => { let r = 0, shift = 0, b: number; do { b = s.charCodeAt(i++) - 63; if (!(b >= 0)) throw new Error('line'); r |= (b & 31) << shift; shift += 5 } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1 }
  while (i < s.length) { lat += next(); lng += next(); out.push([lat / f, lng / f]) }
  return out
}
/** Which marked places a line really goes through. Checked on the answer itself, because a map service may not be able to avoid everything. */
export function crosses(line: [number, number][], avoid: readonly Avoid[]): Avoid[] {
  return avoid.filter((a) => {
    const kx = 111320 * Math.cos((a.lat * Math.PI) / 180), ky = 110540
    for (let i = 1; i < line.length; i++) {
      const ax = (line[i - 1][1] - a.lng) * kx, ay = (line[i - 1][0] - a.lat) * ky, bx = (line[i][1] - a.lng) * kx, by = (line[i][0] - a.lat) * ky, dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy
      const t = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0
      if (Math.hypot(ax + t * dx, ay + t * dy) <= a.radius_m) return true
    }
    return false
  })
}
/** The service takes shapes with ten kilometres of border in total. Closed roads come first, then the flooded areas closest to the straight way. */
export function shapesFor(from: LatLng, to: LatLng, avoid: readonly Avoid[], most = 9500): { polygons: [number, number][][]; used: number } {
  const mid = { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 }, reach = distanceM(from, to) / 2 + 15_000
  // A person who stands in a marked area must be able to leave it, and the same at the end.
  const list = avoid.filter((a) => distanceM(a, mid) < reach + a.radius_m && distanceM(a, from) > a.radius_m && distanceM(a, to) > a.radius_m)
    .sort((a, b) => (a.kind === b.kind ? distanceM(a, mid) - distanceM(b, mid) : a.kind === 'block' ? -1 : 1))
  const polygons: [number, number][][] = []; let left = most
  for (const a of list) {
    const r = Math.max(40, a.radius_m), round = 2 * Math.PI * r
    if (round > left) continue
    left -= round
    const kx = 111320 * Math.cos((a.lat * Math.PI) / 180), ring = Array.from({ length: 12 }, (_, k): [number, number] => [a.lng + (Math.cos((k * Math.PI) / 6) * r) / kx, a.lat + (Math.sin((k * Math.PI) / 6) * r) / 110540])
    polygons.push([...ring, ring[0]])
  }
  return { polygons, used: polygons.length }
}
const V: Record<number, Turn> = { 1: 'start', 2: 'start', 3: 'start', 4: 'end', 5: 'end', 6: 'end', 9: 'slight_right', 10: 'right', 11: 'sharp_right', 12: 'uturn', 13: 'uturn', 14: 'sharp_left', 15: 'left', 16: 'slight_left', 18: 'right', 19: 'left', 20: 'right', 21: 'left', 23: 'slight_right', 24: 'slight_left', 25: 'merge', 26: 'roundabout', 27: 'roundabout', 28: 'ferry', 29: 'ferry', 37: 'merge', 38: 'merge' }
const num = (x: unknown) => { if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error('number'); return x }
const inside = (line: [number, number][]) => { if (line.length < 2 || line.length > 60000 || line.some(([a, b]) => !(a > 20 && a < 27.5 && b > 87 && b < 93.5))) throw new Error('place'); return line }
/** Every answer from outside is read field by field. Anything unexpected is a fault, never a way. */
export function readValhalla(j: unknown): Omit<Way, 'through' | 'avoided'> {
  const t = (j as { trip?: { summary?: { length?: unknown; time?: unknown }; legs?: { shape?: unknown; maneuvers?: Record<string, unknown>[] }[] } }).trip, leg = t?.legs?.[0]
  if (typeof leg?.shape !== 'string' || !Array.isArray(leg.maneuvers)) throw new Error('shape')
  const line = inside(unpackLine(leg.shape, 6))
  return { by: 'valhalla', m: Math.round(num(t!.summary?.length) * 1000), minutes: Math.max(1, Math.round(num(t!.summary?.time) / 60)), line,
    steps: leg.maneuvers.slice(0, 200).map((x) => ({ turn: V[x.type as number] ?? 'straight', road: Array.isArray(x.street_names) && typeof x.street_names[0] === 'string' ? x.street_names[0].slice(0, 80) : '', m: Math.round(num(x.length) * 1000), at: line[Math.min(line.length - 1, Math.max(0, num(x.begin_shape_index)))] })) }
}
const O: Record<string, Turn> = { 'slight right': 'slight_right', right: 'right', 'sharp right': 'sharp_right', uturn: 'uturn', 'sharp left': 'sharp_left', left: 'left', 'slight left': 'slight_left', straight: 'straight' }
export function readOsrm(j: unknown): Omit<Way, 'through' | 'avoided'> {
  const r = (j as { routes?: { distance?: unknown; duration?: unknown; geometry?: unknown; legs?: { steps?: { distance?: unknown; name?: unknown; maneuver?: { type?: string; modifier?: string; location?: unknown } }[] }[] }[] }).routes?.[0]
  if (typeof r?.geometry !== 'string') throw new Error('shape')
  const line = inside(unpackLine(r.geometry, 5))
  return { by: 'osrm', m: Math.round(num(r.distance)), minutes: Math.max(1, Math.round(num(r.duration) / 60)), line,
    steps: (r.legs?.[0]?.steps ?? []).slice(0, 200).map((x) => { const k = x.maneuver?.type, at = x.maneuver?.location as [number, number] | undefined; return { turn: k === 'depart' ? 'start' : k === 'arrive' ? 'end' : k === 'roundabout' || k === 'rotary' ? 'roundabout' : k === 'merge' ? 'merge' : O[x.maneuver?.modifier ?? ''] ?? 'straight', road: typeof x.name === 'string' ? x.name.slice(0, 80) : '', m: Math.round(num(x.distance)), at: at ? [num(at[1]), num(at[0])] : line[0] } as WayStep }) }
}
/** With no service at all: only the direction and how far it is in a straight line. No time, because nobody knows it. */
export const straightWay = (from: LatLng, to: LatLng): Omit<Way, 'through' | 'avoided'> => ({ by: 'line', m: Math.round(distanceM(from, to)), minutes: null, line: [[from.lat, from.lng], [to.lat, to.lng]], steps: [] })

export const TURN: Record<Turn, { bn: string; en: string }> = {
  start: { bn: 'যাত্রা শুরু করুন', en: 'Start' }, end: { bn: 'পৌঁছে গেছেন', en: 'You have arrived' }, straight: { bn: 'সোজা যান', en: 'Go straight on' }, slight_right: { bn: 'একটু ডানে যান', en: 'Keep slightly right' }, right: { bn: 'ডানে মোড় নিন', en: 'Turn right' }, sharp_right: { bn: 'একদম ডানে ঘুরুন', en: 'Turn sharp right' },
  uturn: { bn: 'উল্টো দিকে ঘুরুন', en: 'Make a U-turn' }, sharp_left: { bn: 'একদম বামে ঘুরুন', en: 'Turn sharp left' }, left: { bn: 'বামে মোড় নিন', en: 'Turn left' }, slight_left: { bn: 'একটু বামে যান', en: 'Keep slightly left' }, roundabout: { bn: 'গোলচত্বর পার হোন', en: 'Go through the roundabout' }, ferry: { bn: 'ফেরি পার হতে হবে। চালু আছে কি না জেনে নিন।', en: 'A ferry is needed. Ask whether it runs.' }, merge: { bn: 'মূল রাস্তায় উঠুন', en: 'Join the main road' },
}
/** From north: 8 directions, for the line without a road. */
export function heading(a: LatLng, b: LatLng): { bn: string; en: string } {
  const d = (Math.atan2((b.lng - a.lng) * Math.cos((a.lat * Math.PI) / 180), b.lat - a.lat) * 180) / Math.PI
  return [{ bn: 'উত্তর', en: 'north' }, { bn: 'উত্তর-পূর্ব', en: 'north-east' }, { bn: 'পূর্ব', en: 'east' }, { bn: 'দক্ষিণ-পূর্ব', en: 'south-east' }, { bn: 'দক্ষিণ', en: 'south' }, { bn: 'দক্ষিণ-পশ্চিম', en: 'south-west' }, { bn: 'পশ্চিম', en: 'west' }, { bn: 'উত্তর-পশ্চিম', en: 'north-west' }][Math.round(((d + 360) % 360) / 45) % 8]
}
