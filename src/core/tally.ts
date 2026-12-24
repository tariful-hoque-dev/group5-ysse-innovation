import { districtAt, districtOf, HOME } from './districts'
import type { PublicFacts } from './citizen'
import type { LatLng, World } from './types'

/** What ResQNet itself knows about one district. `null` means that this screen may not see it, which is not the same as zero. */
export type Tally = { /** Open SOS. */ open: number; /** Of them, confirmed by a person. */ sure: number; shelters: number; places: number; teams: { all: number; free: number } | null; vehicles: number | null; supplies: number | null }
export type Spot = LatLng & { id: string; kind: 'shelter' | 'hospital' | 'team' | 'supply'; icon: string; bn: string; en: string; busy?: boolean }
export type Case = LatLng & { id: string; code: string; sure: boolean; people: number }
/** `cases` is null on a public screen: there only a number for each union is shown, never a home. */
export type Known = { by: Map<string, Tally>; unions: Map<string, { open: number; sure: number }>; cases: Case[] | null; spots: Spot[] }

/** Nothing yet: a district with no case, team or shelter. */
export const zero = (staff: boolean): Tally => ({ open: 0, sure: 0, shelters: 0, places: 0, teams: staff ? { all: 0, free: 0 } : null, vehicles: staff ? 0 : null, supplies: staff ? 0 : null })
const book = (staff: boolean) => { const by = new Map<string, Tally>([[HOME, zero(staff)]]); return { by, get: (id: string) => { let x = by.get(id); if (!x) by.set(id, (x = zero(staff))); return x } } }

/** From the public facts, which hold no name, no phone and no exact place of a case. */
export function knownFromFacts(f: Pick<PublicFacts, 'areas' | 'shelters'>): Known {
  const { by, get } = book(false), unions: Known['unions'] = new Map(), spots: Spot[] = []
  for (const a of f.areas) { const sure = Math.min(a.sure ?? 0, a.count), h = get(districtOf(a.union_id)); h.open += a.count; h.sure += sure; if (a.count) unions.set(a.union_id, { open: a.count, sure }) }
  for (const s of f.shelters) { const d = districtAt(s); if (!d) continue; const x = get(d.id); x.shelters++; x.places += Math.max(0, s.free); spots.push({ id: s.id, kind: 'shelter', icon: 'shelter', lat: s.lat, lng: s.lng, bn: `${s.name}: ${Math.max(0, s.free)} জায়গা খালি`, en: `${s.name}: ${Math.max(0, s.free)} places free` }) }
  return { by, unions, cases: null, spots }
}
/** From the records of the control room, for people who have signed in. */
export function knownFromWorld(w: Pick<World, 'incidents' | 'teams' | 'shelters' | 'resources'>): Known {
  const { by, get } = book(true), unions: Known['unions'] = new Map(), cases: Case[] = [], spots: Spot[] = []
  for (const i of w.incidents) {
    if (i.status !== 'open' && i.status !== 'assigned') continue
    const sure = i.verify === 'confirmed', at = i.lat != null && i.lng != null ? { lat: i.lat, lng: i.lng } : null, d = at ? districtAt(at)?.id : i.union_id ? districtOf(i.union_id) : null
    if (d) { const x = get(d); x.open++; if (sure) x.sure++ }
    if (i.union_id) { const u = unions.get(i.union_id) ?? { open: 0, sure: 0 }; u.open++; if (sure) u.sure++; unions.set(i.union_id, u) }
    if (at) cases.push({ id: i.id, code: i.code, sure, people: i.people, ...at })
  }
  for (const s of w.shelters) { const d = s.status === 'open' && districtAt(s); if (!d) continue; const x = get(d.id), free = Math.max(0, s.capacity - s.occupied - s.reserved); x.shelters++; x.places += free; spots.push({ id: s.id, kind: 'shelter', icon: 'shelter', lat: s.lat, lng: s.lng, bn: `${s.name}: ${free} জায়গা খালি`, en: `${s.name}: ${free} places free` }) }
  for (const m of w.teams) {
    const d = m.status !== 'offline' && districtAt(m); if (!d) continue
    const x = get(d.id), free = m.status === 'free'; x.teams!.all++; if (free) x.teams!.free++; if (m.kind !== 'foot') x.vehicles!++
    spots.push({ id: m.id, kind: 'team', icon: m.kind, lat: m.lat, lng: m.lng, busy: !free, bn: `${m.name}: ${free ? 'খালি' : 'কাজে'}`, en: `${m.name}: ${free ? 'free' : 'on a task'}` })
  }
  for (const r of w.resources) {
    if (r.status !== 'ready' || r.qty <= 0) continue
    // Supplies with a team are where the team is. The store of ResQNet is in Feni.
    const m = r.team_id ? w.teams.find((x) => x.id === r.team_id) : null, own = r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : null, at = m ?? own, d = at ? districtAt(at)?.id : HOME
    if (!d) continue
    const x = get(d); if (r.kind === 'vehicle') x.vehicles! += r.qty; else x.supplies! += r.qty
    if (own && !m) spots.push({ id: r.id, kind: 'supply', icon: 'kit', ...own, bn: `${r.name}: ${r.qty}`, en: `${r.name}: ${r.qty}` })
  }
  return { by, unions, cases, spots }
}
