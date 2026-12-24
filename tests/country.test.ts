import { describe, expect, it, vi } from 'vitest'
import { makePlan, pickShelter } from '@/core/allocate'
import { alertsFor } from '@/core/citizen'
import { areaAt, DISTRICTS, districtOf, HOME } from '@/core/districts'
import { distanceM, unionAt, UNIONS, unionById, WIDE } from '@/core/geo'
import { knownFromFacts, knownFromWorld } from '@/core/tally'
import { readSms } from '@/core/text'
import { cleanReport } from '@/lib/clean'
import { at, Lab, near, U } from './helpers'

vi.mock('server-only', () => ({}))
const SUNAMGANJ = { lat: 25.0658, lng: 91.395 }, DHAKA = { lat: 23.7639, lng: 90.3889 }
const sos = (more = {}) => cleanReport({ radius_m: 20, loc_source: 'gps', danger: 'trapped', people: 4, water_level: 4, ...more }, 'drill', 'app', at(0))

describe('an SOS from anywhere in Bangladesh', () => {
  it('is taken from each of the 64 districts, with the exact point and the right district', () => {
    expect(WIDE).toHaveLength(63)
    for (const d of DISTRICTS) {
      const l = new Lab(), p = { lat: d.at[0], lng: d.at[1] }, i = l.inc(l.add(sos(p)))
      expect(distanceM(i as typeof p, p), d.en).toBeLessThan(1); expect(i.status, d.en).toBe('open'); expect(districtOf(i.union_id!), d.en).toBe(d.id)
      if (d.id !== HOME) { expect(unionById(i.union_id)!.bn).toBe(`${d.bn} জেলা`); expect(i.code).toMatch(/^[A-Z]{3}-\d{3}$/) }
    }
  })
  it('never loses a place inside the country box, and keeps the unions of Feni as they were', () => {
    for (const u of UNIONS) expect(areaAt(u)?.id).toBe(unionAt(u)!.id)
    expect(areaAt({ lat: 22.5726, lng: 88.3639 })).toBeUndefined()
    expect(sos({ lat: 22.5726, lng: 88.3639 })).toMatchObject({ lat: 22.5726, lng: 88.3639, union_id: null })
    expect(sos({ lat: 51.5, lng: 0 }).lat).toBeNull()
  })
  it('does not send a team of Feni across the country, and says why', () => {
    const l = new Lab(); l.team(); l.team({ kind: 'truck' }); l.shelter(); const i = l.inc(l.add(sos(SUNAMGANJ))), plan = makePlan(l.w, at(1))
    expect(plan.suggestions).toHaveLength(0); expect(plan.waiting.find((x) => x.incident_id === i.id)!.why.en).toContain('too far away')
    expect(pickShelter(l.w, SUNAMGANJ, 2, false)).toBeNull()
    expect(() => l.do({ type: 'approve', incident_id: i.id, team_id: l.w.teams[0].id, shelter_id: null, people: 4 }, 2)).toThrow()
  })
  it('sends a team that is near, in any district, and calls the time of a car an estimate', () => {
    const l = new Lab(); l.team(); const boat = l.team({ name: 'Haor boat', ...near(SUNAMGANJ, 3000) }), i = l.inc(l.add(sos(SUNAMGANJ))), s = makePlan(l.w, at(1)).suggestions[0]
    expect(s).toMatchObject({ incident_id: i.id, team_id: boat.id }); expect(s.minutes).toBeLessThan(40)
    const m = new Lab(); m.team({ kind: 'truck', ...near(DHAKA, 4000) }); m.add(sos({ ...DHAKA, water_level: 2 })); const c = makePlan(m.w, at(1)).suggestions[0]
    expect(c.warnings.map((x) => x.key)).toContain('guess')
  })
  it('is not moved to Feni by a village name that exists there too', () => {
    const l = new Lab(), a = l.add(sos({ ...DHAKA, raw_text: 'Rajapur, Ramnagar er pashe' })), b = l.add(sos({ union_id: 'd1042', place_text: 'রাজাপুর বাজার', phone: '01711000009' }))
    expect(a.flags).not.toContain('location_mismatch'); expect(l.inc(a).lat).toBe(DHAKA.lat)
    expect(l.inc(b)).toMatchObject({ union_id: 'd1042', place_text: 'রাজাপুর বাজার' }); expect(distanceM(l.inc(b) as typeof DHAKA, unionById('d1042')!)).toBeLessThan(1)
  })
  it('with only the name of a district asks for the place before a boat goes', () => {
    const l = new Lab(); l.team({ ...near(unionById('d6090')!, 1000) }); const i = l.inc(l.add(sos({ union_id: 'd6090', phone: '01711000010' })))
    const plan = makePlan(l.w, at(1)); expect(plan.suggestions).toHaveLength(0); expect(['ask_place', 'call_first']).toContain(plan.waiting.find((x) => x.incident_id === i.id)!.why.key)
  })
  it('does not hold back another family because somebody gave only the same district', () => {
    const l = new Lab(), a = l.add(sos({ union_id: 'd3026', phone: '01711000011' })), b = l.add(sos({ ...DHAKA, phone: '01711000012' }), 2), c = l.add(sos({ ...near(DHAKA, 200), phone: '01711000011' }), 3)
    expect(b.status).toBe('linked'); expect(l.inc(b).id).not.toBe(l.inc(a).id); expect(l.inc(c).id).toBe(l.inc(a).id)
  })
  it('is counted in its own district for the public and for the control room', () => {
    const f = knownFromFacts({ areas: [{ union_id: 'd6090', count: 2, sure: 1 }, { union_id: 'fulgazi', count: 3 }], shelters: [] } as never)
    expect(f.by.get('6090')).toMatchObject({ open: 2, sure: 1 }); expect(f.by.get(HOME)).toMatchObject({ open: 3 })
    const l = new Lab(); l.add(sos(SUNAMGANJ)); l.add(sos({ ...U('fulgazi') })); const k = knownFromWorld(l.w); expect([k.by.get('6090')!.open, k.by.get(HOME)!.open]).toEqual([1, 1])
  })
  it('gets no warning that was written for all of Feni', () => {
    const a = (union_ids: string[]) => [{ id: '1', level: 'danger' as const, bn: 'x', en: null, union_ids, source: null, created_at: at(0), ends_at: at(60) }], now = Date.parse(at(1))
    expect([alertsFor(a([]), 'd3026', now).length, alertsFor(a([]), 'fulgazi', now).length, alertsFor(a([]), null, now).length]).toEqual([0, 1, 1])
  })
  it('is read from an SMS with a point in any district', () => {
    expect(readSms('SOS 4P CHEST 25.0658,91.3950').place).toMatchObject({ ...SUNAMGANJ, source: 'gps' }); expect(readSms('SOS 4P 23.7639, 90.3889').place).toMatchObject(DHAKA); expect(readSms('SOS 4P 28.6139, 77.2090').place).toBeNull()
  })
})
