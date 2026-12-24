import { CONFIG } from './config'
import type { Incident, Resource, World } from './types'

export type Kind = 'water' | 'food' | 'ors' | 'medkit' | 'lifejacket'
export const KIND_LABEL: Record<Resource['kind'], { bn: string; en: string }> = {
  water: { bn: 'খাবার পানি (লিটার)', en: 'Drinking water (litres)' }, food: { bn: 'শুকনা খাবার (প্যাকেট)', en: 'Dry food (packs)' }, ors: { bn: 'স্যালাইন (প্যাকেট)', en: 'ORS (packets)' },
  medkit: { bn: 'ফার্স্ট এইড বাক্স', en: 'First aid boxes' }, lifejacket: { bn: 'লাইফ জ্যাকেট', en: 'Life jackets' }, vehicle: { bn: 'গাড়ি', en: 'Vehicles' },
}
const KINDS: Kind[] = ['medkit', 'lifejacket', 'water', 'food', 'ors']
export type Needs = Record<Kind, number>
const zero = (): Needs => ({ water: 0, food: 0, ors: 0, medkit: 0, lifejacket: 0 })

/** What the people of one case need for the first day. The rates are in CONFIG.supply. */
export function needsOf(i: Incident, people = Math.max(0, i.people - i.rescued_count)): Needs {
  const S = CONFIG.supply, share = i.people ? people / i.people : 1, up = (x: number) => Math.ceil(x - 1e-9)
  return {
    water: people * S.waterLitres, food: people * S.foodPacks, ors: up((i.sick * S.orsPerSick + i.children * S.orsPerChild) * share),
    medkit: people > 0 && (i.sick > 0 || i.danger === 'medical') ? 1 : 0, lifejacket: (i.water_level ?? 0) >= S.jacketFromWater ? people : 0,
  }
}
export type Load = { kind: Kind; need: number; has: number; from: Resource | null; give: number; short: number }
/** What a team should take from the store before it leaves for a case. The operator confirms each line. */
export function loadFor(w: World, i: Incident, teamId: string, people: number): Load[] {
  const need = needsOf(i, people)
  return KINDS.filter((k) => need[k] > 0).map((kind) => {
    const has = w.resources.filter((r) => r.team_id === teamId && r.kind === kind).reduce((s, r) => s + r.qty, 0) + (kind === 'medkit' ? w.assignments.filter((a) => a.team_id === teamId && a.incident_id === i.id && a.status === 'approved').reduce((s, a) => s + a.medkits_reserved, 0) : 0)
    const from = w.resources.filter((r) => !r.team_id && r.kind === kind && r.qty > 0).sort((a, b) => b.qty - a.qty)[0] ?? null
    const gap = Math.max(0, need[kind] - has), give = Math.min(gap, from?.qty ?? 0)
    return { kind, need: need[kind], has, from, give, short: gap - give }
  })
}
export type Stock = { kind: Kind; need: number; have: number; short: number }
/** Everything that is needed for one day against everything there is: open cases, and people already in shelters. */
export function stockCheck(w: World): Stock[] {
  const need = zero()
  for (const i of w.incidents) if (i.status === 'open' || i.status === 'assigned') { const x = needsOf(i); for (const k of KINDS) need[k] += x[k] }
  const inside = w.shelters.reduce((s, x) => s + (x.status === 'open' ? x.occupied : 0), 0)
  need.water += inside * CONFIG.supply.waterLitres; need.food += inside * CONFIG.supply.foodPacks
  return KINDS.map((kind) => { const have = w.resources.filter((r) => r.kind === kind).reduce((s, r) => s + r.qty, 0); return { kind, need: need[kind], have, short: Math.max(0, need[kind] - have) } })
}
