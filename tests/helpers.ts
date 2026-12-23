import { act, applyPatch, type Action, type Actor } from '@/core/actions'
import { analyse, blankReport, queueFor } from '@/core/pipeline'
import { newId } from '@/core/id'
import { emptyWorld, type Household, type Report, type Shelter, type Team, type World } from '@/core/types'
import { UNIONS } from '@/core/geo'

export const T0 = Date.parse('2026-12-24T04:00:00Z')
export const at = (min: number) => new Date(T0 + min * 60e3).toISOString()
export const admin: Actor = { name: 'Operator', role: 'admin', team_id: null }
export const U = (id: string) => UNIONS.find((u) => u.id === id)!
export class Lab {
  w: World = emptyWorld('drill')
  add(r: Partial<Report>, min = 0, reads: Parameters<typeof analyse>[3] = []) {
    const rep = blankReport({ mode: 'drill', channel: 'app', created_at: at(min), received_at: at(min), ...r })
    this.w = applyPatch(this.w, { reports: [rep], processing_queue: [queueFor(rep)] })
    this.w = applyPatch(this.w, analyse(this.w, [rep.id], at(min), reads))
    return this.w.reports.find((x) => x.id === rep.id)!
  }
  do(a: Action, min = 0, who = admin) { this.w = applyPatch(this.w, act(this.w, a, who, at(min))); return this }
  run(min = 0) {
    const ids = this.w.processing_queue.filter((q) => q.state === 'waiting').map((q) => q.report_id)
    this.w = applyPatch(this.w, analyse(this.w, ids, at(min)))
  }
  team(t: Partial<Team> = {}) {
    const row: Team = { id: newId(), mode: 'drill', name: 'Team', kind: 'boat', capacity: 8, lat: U('fulgazi').lat, lng: U('fulgazi').lng, status: 'free', phone: null, can_treat: false, version: 1, ...t }
    this.w = applyPatch(this.w, { teams: [row] }); return row
  }
  shelter(s: Partial<Shelter> = {}) {
    const row: Shelter = { id: newId(), mode: 'drill', name: 'School', lat: U('fulgazi').lat, lng: U('fulgazi').lng, capacity: 100, occupied: 0, reserved: 0, status: 'open', has_medical: false, version: 1, ...s }
    this.w = applyPatch(this.w, { shelters: [row] }); return row
  }
  home(h: Partial<Household> = {}) {
    const u = U('fulgazi')
    const row: Household = { id: newId(), mode: 'drill', code: 'RQ4821', head_name: 'Karim', phone: '01711111111', email: null, contact_name: null, contact_phone: null, people: 6, children: 2, elderly: 0, sick: 0, lat: u.lat + 0.01, lng: u.lng, radius_m: 30, union_id: u.id, address: null, has_push: false, last_answer: null, last_answer_at: null, created_by: null, created_at: at(0), ...h }
    this.w = applyPatch(this.w, { households: [row] }); return row
  }
  inc(r: Report) { return this.w.incidents.find((i) => i.id === this.w.reports.find((x) => x.id === r.id)!.incident_id)! }
  open() { return this.w.incidents.filter((i) => i.status === 'open' || i.status === 'assigned') }
}
/** A point some metres north and east of another. */
export const near = (p: { lat: number; lng: number }, north: number, east = 0) => ({ lat: p.lat + north / 111320, lng: p.lng + east / 102500 })
export const gps = (p: { lat: number; lng: number }) => ({ lat: p.lat, lng: p.lng, radius_m: 30, loc_source: 'gps' as const })
