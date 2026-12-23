import { describe, expect, it } from 'vitest'
import { makePlan } from '@/core/allocate'
import { applyPatch, takeSms } from '@/core/actions'
import { newId, sosId } from '@/core/id'
import { context } from '@/core/pipeline'
import { areaRisks, peopleAtRisk } from '@/core/risk'
import { smsReply, smsTrail } from '@/core/smstrail'
import { at, gps, Lab, near, U } from './helpers'
const F = U('fulgazi')

describe('SOS number', () => {
  it('is the same on every phone and in the control room', () => { const id = newId(); expect(sosId(id)).toBe(sosId(id)); expect(sosId(id)).toMatch(/^SOS-[2-9A-HJKMNP-Z]{6}$/) })
  it('stays different for 5,000 reports', () => { const s = new Set(Array.from({ length: 5000 }, () => sosId(newId()))); expect(s.size).toBeGreaterThan(4980) })
})
describe('people at risk', () => {
  it('counts who still waits, and keeps unchecked news apart', () => {
    const l = new Lab(); l.add({ ...gps(F), people: 6, children: 2, elderly: 1, sick: 1, water_level: 5, phone: '01700000001' })
    l.add({ ...gps(near(F, 5000)), channel: 'social', raw_text: 'copied', flags: ['copied'], people: 200, phone: null }, 1)
    const a = peopleAtRisk(l.w); expect(a).toMatchObject({ people: 6, children: 2, elderly: 1, sick: 1, severe: 6 }); expect(a.unchecked).toBe(200)
  })
  it('goes back to zero after the rescue', () => {
    const l = new Lab(), t = l.team(), s = l.shelter(), i = l.inc(l.add({ ...gps(F), people: 4, children: 4, water_level: 4 }))
    l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: s.id, people: 4 }, 1); const a = l.w.assignments[0].id
    l.do({ type: 'progress', assignment_id: a, status: 'on_way' }, 2).do({ type: 'progress', assignment_id: a, status: 'arrived' }, 3).do({ type: 'progress', assignment_id: a, status: 'done', people_rescued: 4 }, 4)
    expect(peopleAtRisk(l.w)).toMatchObject({ people: 0, children: 0 }); expect(areaRisks(l.w, at(5))).toHaveLength(0)
  })
})
describe('area risk', () => {
  it('puts the area with severe danger first and explains every point', () => {
    const l = new Lab(); l.add({ ...gps(F), people: 9, children: 3, water_level: 5, phone: '01700000001' }); l.add({ ...gps(U('anandapur')), people: 9, danger: 'food', water_level: 1, phone: '01700000002' })
    const a = areaRisks(l.w, at(5)); expect(a[0].union_id).toBe('fulgazi')
    for (const x of a) expect(Math.min(100, x.reasons.reduce((s, r) => s + r.points!, 0))).toBe(x.score)
  })
  it('a high river and a long wait raise it', () => {
    const l = new Lab(); l.add({ ...gps(F), people: 5, water_level: 3 }); const before = areaRisks(l.w, at(5))[0].score
    l.do({ type: 'water', station: 'Muhuri', lat: F.lat, lng: F.lng, level_m: 13.5, danger_m: 12.55, measured_at: at(0), source_url: null }, 6)
    expect(areaRisks(l.w, at(90))[0].score).toBe(before + 15)
  })
  it('a quiet area is listed but never gets a boat', () => {
    const l = new Lab(); l.team(); for (let k = 0; k < 6; k++) l.home({ code: `RQ30${10 + k}`, phone: `0170000002${k}` })
    l.do({ type: 'ask_round', union_ids: ['fulgazi'] }); l.w = applyPatch(l.w, { area_status: l.w.area_status.map((a) => ({ ...a, level: 'urgent' as const })) })
    expect(areaRisks(l.w, at(30))[0]).toMatchObject({ union_id: 'fulgazi', people: 0 }); expect(makePlan(l.w, at(30)).suggestions).toHaveLength(0)
  })
})
describe('where an SMS is now', () => {
  it('follows it from arrival to safety and answers only what is true', () => {
    const l = new Lab(); l.home(); const t = l.team(), s = l.shelter(), c = context(l.w, at(1), 'SMS'); takeSms(c, { sender: '01711111111', body: 'SOS RQ4821 6P 2C ROOF', received_at: at(0), via: 'forwarder' }); l.w = applyPatch(l.w, c.d.patch)
    const see = () => smsTrail(l.w, l.w.sms_messages[0]), say = () => smsReply(l.w, l.w.sms_messages[0])
    expect(see()).toMatchObject({ delay: 60, reply: null, done: { arrived: true, read: true, map: false } }); expect(say()).not.toMatch(/dol/i)
    l.run(1); expect(see().done).toMatchObject({ map: true, team: false }); expect(say()).toMatch(/Dol khoja/)
    l.do({ type: 'approve', incident_id: l.open()[0].id, team_id: t.id, shelter_id: s.id, people: 6 }, 2); expect(see().done.team).toBe(true); expect(say()).toMatch(/thik kora/)
    l.do({ type: 'sms_reply', sms_id: l.w.sms_messages[0].id, state: 'failed' }, 3); expect(see().reply?.state).toBe('failed')
    l.do({ type: 'sms_reply', sms_id: l.w.sms_messages[0].id, state: 'sent' }, 4); expect(see().reply?.state).toBe('sent')
    const a = l.w.assignments[0].id; for (const [k, st] of (['on_way', 'arrived', 'done'] as const).entries()) l.do({ type: 'progress', assignment_id: a, status: st, people_rescued: 6 }, 5 + k)
    expect(see().done.safe).toBe(true); expect(say()).toMatch(/nirapod/); expect(say().length).toBeLessThanOrEqual(160)
  })
  it('every answer fits in one SMS', () => {
    const l = new Lab(); l.do({ type: 'paste_sms', sender: '01700000009', body: 'SOS help koren bhai' }); const s = l.w.sms_messages[0]
    expect(smsReply(l.w, s).length).toBeLessThanOrEqual(160); expect(smsTrail(l.w, s).needsPerson).toBe(true)
  })
})
describe('wrong location', () => {
  it('an operator corrects it, and the plan follows the new place', () => {
    const l = new Lab(); l.shelter(); l.team(); const i = l.inc(l.add({ ...gps(near(F, 9000)), people: 4, water_level: 4 })), far = makePlan(l.w, at(1)).suggestions[0].minutes
    l.do({ type: 'correct', incident_id: i.id, change: { ...near(F, 700), radius_m: 80 } }, 2)
    expect(l.w.incidents[0].union_id).toBe('fulgazi'); expect(makePlan(l.w, at(3)).suggestions[0].minutes).toBeLessThan(far)
  })
})
describe('nothing is free', () => {
  it('with no team, no medicine and no shelter the SOS stays first in line, and moves as soon as a team comes', () => {
    const l = new Lab(); const i = l.inc(l.add({ ...gps(F), people: 5, sick: 1, water_level: 5 }))
    let p = makePlan(l.w, at(1)); expect(p.suggestions).toHaveLength(0); expect(p.waiting[0].incident_id).toBe(i.id); expect(l.w.incidents[0].status).toBe('open')
    l.team(); p = makePlan(l.w, at(2)); expect(p.suggestions[0].incident_id).toBe(i.id); expect(p.suggestions[0].warnings.length).toBeGreaterThan(0)
  })
})
describe('changing teams and shelters', () => {
  it('a bigger boat takes more people', () => {
    const l = new Lab(); l.shelter(); const t = l.team({ capacity: 4 }); l.add({ ...gps(F), people: 10, water_level: 5 }); l.do({ type: 'team', row: { id: t.id, capacity: 12 } }, 1)
    expect(makePlan(l.w, at(2)).suggestions[0].people).toBe(10); expect(() => l.do({ type: 'team', row: { id: t.id, capacity: 0 } })).toThrow(/Capacity/)
  })
  it('a shelter cannot be made smaller than the people inside and on the way', () => {
    const l = new Lab(), s = l.shelter({ capacity: 20, occupied: 10 }), t = l.team(), i = l.inc(l.add({ ...gps(F), people: 6, water_level: 4 })); l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: s.id, people: 6 }, 1)
    expect(() => l.do({ type: 'shelter', row: { id: s.id, capacity: 15 } })).toThrow(/Not enough/); l.do({ type: 'shelter', row: { id: s.id, occupied: 14 } }); expect(l.w.shelters[0].occupied).toBe(14)
  })
})
