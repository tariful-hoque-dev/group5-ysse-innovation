import { describe, expect, it } from 'vitest'
import { act, photoArrived, Refused, type Actor } from '@/core/actions'
import { makePlan } from '@/core/allocate'
import { alertsFor, areaNotices } from '@/core/citizen'
import { rainWord, readForecast } from '@/core/forecast'
import { applyPatch } from '@/core/pipeline'
import { band } from '@/core/score'
import { stats } from '@/core/stats'
import { loadFor, needsOf, stockCheck } from '@/core/supplies'
import { newId } from '@/core/id'
import { cleanJpeg } from '@/lib/jpeg'
import { at, gps, Lab, near, U } from './helpers'

const sos = (l: Lab, x = {}, min = 0) => l.inc(l.add({ ...gps(U('fulgazi')), people: 5, water_level: 4, danger: 'trapped', phone: '01711000001', ...x }, min))
const crewOf = (id: string): Actor => ({ name: 'Crew', role: 'responder', team_id: id })
const ready = () => { const l = new Lab(), t = l.team({ can_treat: true }), i = sos(l); l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: null, people: 5 }); return { l, t, i, job: () => l.w.assignments.at(-1)!, inc: () => l.w.incidents.find((x) => x.id === i.id)!, team: () => l.w.teams.find((x) => x.id === t.id)! } }

describe('a crew answers for itself', () => {
  it('accepts, then leaves; the time of the yes is kept', () => {
    const s = ready(); s.l.do({ type: 'accept', assignment_id: s.job().id }, 1, crewOf(s.t.id)); expect(s.job()).toMatchObject({ status: 'approved', accepted_at: at(1) })
    s.l.do({ type: 'progress', assignment_id: s.job().id, status: 'on_way' }, 3, crewOf(s.t.id)); expect(s.job()).toMatchObject({ status: 'on_way', accepted_at: at(1) })
  })
  it('says no: the case is open again and the same crew is not suggested for it', () => {
    const s = ready(); s.l.do({ type: 'decline', assignment_id: s.job().id, reason: 'unsafe' }, 1, crewOf(s.t.id))
    expect(s.inc().status).toBe('open'); expect(s.team().status).toBe('free'); expect(makePlan(s.l.w, at(2)).suggestions).toHaveLength(0)
    const other = s.l.team({ name: 'Second' }); expect(makePlan(s.l.w, at(2)).suggestions[0].team_id).toBe(other.id)
  })
  it('a broken boat goes off duty, so nobody sends it again', () => { const s = ready(); s.l.do({ type: 'decline', assignment_id: s.job().id, reason: 'broken' }, 1, crewOf(s.t.id)); expect(s.team().status).toBe('offline') })
  it('a no gives back the shelter places and the first aid box', () => {
    const l = new Lab(), t = l.team({ can_treat: true }), h = l.shelter(), i = sos(l, { sick: 1, danger: 'medical' }); l.do({ type: 'resource', row: { name: 'Kit', kind: 'medkit', qty: 1, team_id: t.id } })
    l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: h.id, people: 5 }); expect(l.w.resources[0].qty).toBe(0); expect(l.w.shelters[0].reserved).toBe(5)
    l.do({ type: 'decline', assignment_id: l.w.assignments[0].id, reason: 'crew' }, 1, crewOf(t.id)); expect(l.w.resources[0].qty).toBe(1); expect(l.w.shelters[0].reserved).toBe(0)
  })
  it('cannot answer for another crew, or say no after leaving', () => {
    const s = ready(); expect(() => s.l.do({ type: 'accept', assignment_id: s.job().id }, 1, crewOf(newId()))).toThrow(Refused)
    s.l.do({ type: 'progress', assignment_id: s.job().id, status: 'on_way' }, 1, crewOf(s.t.id)); expect(() => s.l.do({ type: 'decline', assignment_id: s.job().id, reason: 'crew' }, 2, crewOf(s.t.id))).toThrow(Refused)
  })
  it('the same answer sent twice by an offline phone changes nothing', () => {
    const s = ready(), a = { type: 'accept', assignment_id: s.job().id } as const; s.l.do(a, 1, crewOf(s.t.id)); expect(act(s.l.w, a, crewOf(s.t.id), at(2))).toEqual({})
  })
  it('goes off duty only without a task', () => {
    const s = ready(); expect(() => s.l.do({ type: 'duty', team_id: s.t.id, on: false }, 1, crewOf(s.t.id))).toThrow(Refused)
    const l = new Lab(), t = l.team(); l.do({ type: 'duty', team_id: t.id, on: false }, 1, crewOf(t.id)); expect(l.w.teams[0].status).toBe('offline'); expect(() => l.do({ type: 'duty', team_id: t.id, on: true }, 1, crewOf(newId()))).toThrow(Refused)
  })
  it('an offer never sends anybody; a sent team closes the other offers', () => {
    const l = new Lab(), a = l.team(), b = l.team({ name: 'B' }), i = sos(l); l.do({ type: 'offer', incident_id: i.id, team_id: a.id }, 1, crewOf(a.id)).do({ type: 'offer', incident_id: i.id, team_id: b.id }, 1, crewOf(b.id))
    expect(l.w.assignments).toHaveLength(0); expect(l.inc(l.w.reports[0]).status).toBe('open')
    l.do({ type: 'approve', incident_id: i.id, team_id: b.id, shelter_id: null, people: 5 }, 2); expect(l.w.offers.map((o) => o.state).sort()).toEqual(['gone', 'used'])
  })
})
describe('a crew reports what it sees', () => {
  it('is saved as a field report with its own source, and once even when sent twice', () => {
    const l = new Lab(), t = l.team(), id = newId(), a = { type: 'report', report: { id, channel: 'volunteer', people: 3, danger: 'trapped', ...gps(U('fulgazi')) } } as const
    l.do(a, 1, crewOf(t.id)); expect(l.w.reports[0]).toMatchObject({ id, channel: 'volunteer', people: 3, device_id: 'staff:Crew' }); expect(act(l.w, a, crewOf(t.id), at(2))).toEqual({}); l.run(2); expect(l.w.incidents).toHaveLength(1)
  })
})
describe('who may do what', () => {
  const l = new Lab(), t = l.team(), i = sos(l), crew = crewOf(t.id), operator: Actor = { name: 'O', role: 'operator', team_id: null }, vol: Actor = { name: 'V', role: 'volunteer', team_id: null }
  it.each([['a crew', crew, { type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: null, people: 1 }], ['a crew', crew, { type: 'verify', incident_id: i.id, result: 'confirmed' }], ['a crew', crew, { type: 'alert', level: 'info', bn: 'test message', en: null, union_ids: [], hours: 1, source: null }], ['a crew', crew, { type: 'issue', resource_id: 'x', team_id: t.id, qty: 1 }],
    ['a volunteer', vol, { type: 'offer', incident_id: i.id, team_id: t.id }], ['a volunteer', vol, { type: 'duty', team_id: t.id, on: false }], ['an operator', operator, { type: 'org', row: { name: 'X', verified: true } }]] as const)('%s cannot do this (%#)', (_n, who, a) => { expect(() => act(l.w, a as never, who, at(1))).toThrow(Refused) })
})
describe('checking a report', () => {
  it('disputed lowers the trust, keeps the case on the list and stays in the history', () => {
    const l = new Lab(); l.team(); const i = sos(l), before = i.reliability; l.do({ type: 'verify', incident_id: i.id, result: 'disputed', note: 'two stories' }, 1).do({ type: 'verify', incident_id: i.id, result: 'confirmed' }, 5)
    expect(l.w.verifications.map((v) => v.result)).toEqual(['disputed', 'confirmed']); expect(l.inc(l.w.reports[0]).status).toBe('open')
    const m = new Lab(), j = sos(m); m.do({ type: 'verify', incident_id: j.id, result: 'disputed' }, 1); expect(m.inc(m.w.reports[0]).reliability).toBeLessThan(before); expect(m.inc(m.w.reports[0]).status).toBe('open')
  })
  it('a photo adds a little trust, with the reason, and only once', () => {
    const l = new Lab(), i = sos(l), r = l.w.reports[0]; l.w = applyPatch(l.w, photoArrived(l.w, r.id, 'drill/a.jpg', at(1))); const n = l.inc(r)
    expect(n.reliability).toBe(i.reliability + 6); expect(n.reliability_reasons.some((x) => x.key === 'photo')).toBe(true); expect(photoArrived(l.w, r.id, 'drill/b.jpg', at(2))).toEqual({})
  })
  it('an organisation counts as trusted only after an admin has checked it', () => {
    const run = (verified: boolean) => { const l = new Lab(); l.do({ type: 'org', row: { name: 'Helpers', kind: 'ngo', verified } }); l.do({ type: 'report', report: { channel: 'org', org_id: l.w.organizations[0].id, ...gps(U('fulgazi')), people: 4, danger: 'trapped' } }).run(); return l.inc(l.w.reports[0]) }
    expect(run(true).reliability - run(false).reliability).toBe(14)
  })
  it('a report cannot claim an organisation that does not exist', () => { expect(() => new Lab().do({ type: 'report', report: { channel: 'org', org_id: newId(), people: 4 } })).toThrow(Refused) })
})
describe('priority names', () => {
  const b = (priority: number, danger = 'trapped', water_level: number | null = 1) => band({ priority, danger, water_level } as never)
  it('follow the number', () => { expect([b(80), b(60), b(59), b(40), b(20), b(19)]).toEqual(['critical', 'critical', 'high', 'high', 'medium', 'low']) })
  it('danger to life is never below high', () => { expect([b(5, 'drowning'), b(5, 'building'), b(5, 'medical'), b(5, 'other', 4), b(5, 'food')]).toEqual(['high', 'high', 'high', 'high', 'low']) })
})
describe('supplies', () => {
  it('works out what a crew should carry and what the store lacks', () => {
    const l = new Lab(), t = l.team(), i = sos(l, { sick: 1, children: 2 }); l.do({ type: 'resource', row: { name: 'Water', kind: 'water', qty: 10 } }).do({ type: 'resource', row: { name: 'Jackets', kind: 'lifejacket', qty: 20 } })
    expect(needsOf(i, 5)).toEqual({ water: 15, food: 10, ors: 10, medkit: 1, lifejacket: 5 })
    const w = loadFor(l.w, i, t.id, 5).find((x) => x.kind === 'water')!; expect(w).toMatchObject({ need: 15, has: 0, give: 10, short: 5 }); expect(stockCheck(l.w).find((x) => x.kind === 'water')).toMatchObject({ need: 15, have: 10, short: 5 })
  })
  it('hands out from the store without losing or inventing anything', () => {
    const l = new Lab(), t = l.team(); l.do({ type: 'resource', row: { name: 'Water', kind: 'water', qty: 10 } }); const id = l.w.resources[0].id
    l.do({ type: 'issue', resource_id: id, team_id: t.id, qty: 4 }).do({ type: 'issue', resource_id: id, team_id: t.id, qty: 3 }); expect(l.w.resources.map((r) => [r.team_id, r.qty])).toEqual([[null, 3], [t.id, 7]])
    for (const qty of [4, 0, -2, NaN]) expect(() => l.do({ type: 'issue', resource_id: id, team_id: t.id, qty })).toThrow(Refused)
  })
})
describe('public alerts', () => {
  const make = (union_ids: string[], hours = 6) => { const l = new Lab(); l.do({ type: 'alert', level: 'danger', bn: 'পানি বাড়ছে, সরে যান', en: 'Water is rising', union_ids, hours, source: 'FFWC' }); return l }
  it('reach the right unions, end by themselves and can be ended early', () => {
    const l = make(['fulgazi']), a = l.w.public_alerts, t = Date.parse(at(1)); expect([alertsFor(a, 'fulgazi', t).length, alertsFor(a, 'lemua', t).length, alertsFor(a, null, t).length]).toEqual([1, 0, 1]); expect(alertsFor(a, 'fulgazi', t + 7 * 3600e3)).toHaveLength(0)
    l.do({ type: 'end_alert', alert_id: a[0].id }, 5); expect(alertsFor(l.w.public_alerts, 'fulgazi', Date.parse(at(6)))).toHaveLength(0)
  })
  it('become a notification with the source, and never run longer than 3 days', () => {
    const l = make([], 9999), a = l.w.public_alerts[0]; expect(Date.parse(a.ends_at) - Date.parse(a.created_at)).toBe(72 * 3600e3)
    expect(areaNotices({ shelters: [], road_blocks: [], water_levels: [], areas: [], alerts: [a] }, 'live')[0]).toMatchObject({ kind: 'alert', bad: true, en: 'Water is rising', subEn: 'Source: FFWC' })
  })
  it('an empty message is refused', () => { expect(() => new Lab().do({ type: 'alert', level: 'info', bn: '  ', en: null, union_ids: [], hours: 1, source: null })).toThrow(Refused) })
})
describe('the overview', () => {
  it('counts every case once, from the records', () => {
    const l = new Lab(), t = l.team(); sos(l); l.add({ ...gps(near(U('fulgazi'), 20)), people: 5, water_level: 4, danger: 'trapped', phone: '01711000002' }, 1); const b = sos(l, { ...gps(U('chithalia')), phone: '01711000003', danger: 'medical' }); l.do({ type: 'approve', incident_id: b.id, team_id: t.id, shelter_id: null, people: 5 }, 10)
    const s = stats(l.w); expect(s).toMatchObject({ total: 2, pending: 1, active: 1, resolved: 0, reports: 3, notYetAccepted: 1, minutesToTeam: 10 }); expect(s.bands.reduce((x, [, n]) => x + n, 0)).toBe(2); expect(s.danger.reduce((x, [, n]) => x + n, 0)).toBe(2)
  })
})
describe('outside forecast', () => {
  const rain = [0, 1, 2].map(() => ({ daily: { time: ['2026-12-23', '2026-12-24', '2026-12-25'], precipitation_sum: [200, 50, null] } })), river = [0, 1, 2].map((k) => ({ daily: { time: ['2026-12-24', '2026-12-25'], river_discharge: k ? [1, 2] : [10, 40] } }))
  it('uses today and later only, with the words of the weather office', () => { const f = readForecast(rain, river, '2026-12-24', at(0))!; expect(f.places[0]).toMatchObject({ wettest: 50, rain: 'heavy', rising: true }); expect(f.places[1].rising).toBe(false); expect([rainWord(0), rainWord(10), rainWord(44), rainWord(89)]).toEqual(['none', 'some', 'heavy', 'very_heavy']) })
  it('an empty or broken answer gives nothing instead of made-up numbers', () => { for (const x of [null, {}, [], 'x', [{ daily: null }]]) expect(readForecast(x, null, '2026-12-24', at(0))).toBeNull() })
})
describe('photo files', () => {
  const seg = (m: number, data: number[]) => [0xff, m, (data.length + 2) >> 8, (data.length + 2) & 255, ...data], text = (s: string) => [...s].map((c) => c.charCodeAt(0))
  const jpeg = (extra: number[] = [], tail: number[] = [], w = 100) => new Uint8Array([0xff, 0xd8, ...extra, ...seg(0xdb, Array(65).fill(1)), ...seg(0xc0, [8, 0, 80, w >> 8, w & 255, 1, 1, 17, 0]), ...seg(0xda, [1, 1, 0, 0, 63, 0]), ...Array(200).fill(7), 0xff, 0xd9, ...tail])
  it('the hidden place and phone details are taken out', () => { const out = cleanJpeg(jpeg([...seg(0xe1, text('Exif GPS 23.02 91.39 SM-A145F')), ...seg(0xfe, text('my name'))]))!; expect(new TextDecoder('latin1').decode(out)).not.toMatch(/Exif|GPS|my name/); expect(out.length).toBe(jpeg().length) })
  it('anything glued on after the picture is cut off', () => { expect(cleanJpeg(jpeg([], text('<script>alert(1)</script>')))!.length).toBe(jpeg().length) })
  it('other files are refused', () => { for (const x of [new Uint8Array(0), new TextEncoder().encode('<html>'.repeat(100)), new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...Array(300).fill(0)]), new Uint8Array([0xff, 0xd8, ...Array(300).fill(0)]), jpeg().subarray(0, 120), jpeg([], [], 9000)]) expect(cleanJpeg(x)).toBeNull() })
})
