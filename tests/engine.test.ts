import { describe, expect, it } from 'vitest'
import { analyse } from '@/core/pipeline'
import { answerCheckin, applyPatch, makePlan, takeSms } from '@/core/actions'
import { context } from '@/core/pipeline'
import { bestPairs, pickShelter } from '@/core/allocate'
import { distanceM } from '@/core/geo'
import { EDGES, Router } from '@/core/roads'
import { readSilence } from '@/core/silence'
import { emptyWorld } from '@/core/types'
import { Lab, U, admin, at, gps, near } from './helpers'

const F = U('fulgazi')
describe('duplicates', () => {
  it('links the same spot and keeps both reports', () => {
    const l = new Lab()
    const a = l.add({ ...gps(F), phone: '01700000001', people: 6, danger: 'trapped' })
    const b = l.add({ ...gps(near(F, 60)), phone: '01700000002', people: 6, danger: 'trapped' }, 9)
    expect(b.incident_id).toBe(a.incident_id); expect(l.w.reports).toHaveLength(2); expect(l.inc(a).source_count).toBe(2)
  })
  it('asks a person when it is only likely, and still opens an incident', () => {
    const l = new Lab()
    l.add({ ...gps(F), phone: '01700000001', danger: 'trapped' })
    const b = l.add({ ...gps(near(F, 330)), phone: '01700000002', danger: 'trapped' }, 5)
    expect(b.status).toBe('review'); expect(l.open()).toHaveLength(2)
    l.do({ type: 'merge', report_id: b.id, accept: true }, 6)
    expect(l.open()).toHaveLength(1); expect(l.w.reports).toHaveLength(2)
  })
  it('never joins two registered homes, even next door', () => {
    const l = new Lab()
    l.home({ code: 'RQ1000', phone: '01700000001', lat: F.lat, lng: F.lng }); l.home({ code: 'RQ1001', phone: '01700000002', ...near(F, 40) })
    l.add({ household_code: 'RQ1000', danger: 'trapped' }); l.add({ household_code: 'RQ1001', danger: 'trapped' }, 2)
    expect(l.open()).toHaveLength(2)
  })
  it('does not join two vague locations by itself', () => {
    const l = new Lab()
    l.add({ raw_text: 'Fulgazi te 5 jon atka porse amader bachan', phone: '01700000001' }); l.add({ raw_text: 'Fulgazi te 5 jon atka porse amader bachan bhai', phone: '01700000002' }, 3)
    expect(l.open()).toHaveLength(2); expect(l.w.reports[1].status).toBe('review')
  })
  it('a wrong link can be undone', () => {
    const l = new Lab()
    const a = l.add({ ...gps(F), phone: '01700000001', people: 4 }), b = l.add({ ...gps(near(F, 30)), phone: '01700000002', people: 5 }, 3)
    expect(l.inc(a).id).toBe(l.inc(b).id)
    l.do({ type: 'unlink', report_id: b.id }, 4)
    expect(l.inc(a).id).not.toBe(l.inc(b).id); expect(l.inc(a).report_count).toBe(1)
    expect(l.w.incident_reports.filter((x) => x.removed_at)).toHaveLength(1)
  })
  it('the same report twice counts once', () => {
    const l = new Lab(), a = l.add({ ...gps(F) })
    l.w = applyPatch(l.w, analyse(l.w, [a.id], at(1)))
    expect(l.open()).toHaveLength(1); expect(l.w.incident_reports).toHaveLength(1)
  })
})

describe('reliability and priority stay separate', () => {
  it('a registered ID raises trust, a wrong phone lowers it', () => {
    const l = new Lab(); l.home()
    const good = l.inc(l.add({ channel: 'sms', household_code: 'RQ4821', phone: '01711111111', danger: 'trapped' })).reliability
    const m = new Lab(); m.home()
    const bad = m.inc(m.add({ channel: 'sms', household_code: 'RQ4821', phone: '01999999999', danger: 'trapped' })).reliability
    expect(good).toBeGreaterThan(60); expect(bad).toBeLessThan(45)
  })
  it('five messages from one phone are one source', () => {
    const l = new Lab()
    for (let i = 0; i < 5; i++) l.add({ ...gps(F), phone: '01700000001', people: 3 }, i)
    expect(l.open()).toHaveLength(1); expect(l.open()[0].source_count).toBe(1); expect(l.open()[0].report_count).toBe(5)
  })
  it('a copied post lowers trust', () => {
    const l = new Lab(), text = 'Fulgazi bazar er pashe 10 jon manush atka porse taratari nouka pathan'
    l.add({ channel: 'social', raw_text: text, device_id: 'a' }); const b = l.add({ channel: 'social', raw_text: text, device_id: 'b' }, 5)
    expect(b.flags).toContain('copied')
  })
  it('high danger with low trust is kept and marked for a call', () => {
    const l = new Lab(); l.team()
    const i = l.inc(l.add({ channel: 'social', raw_text: 'fulgazi dubte jacche', danger: 'drowning', ...gps(F), loc_source: 'landmark' }))
    expect(i.status).toBe('open'); expect(makePlan(l.w, at(1)).waiting[0].why.key).toBe('call_first')
    l.do({ type: 'verify', incident_id: i.id, result: 'confirmed' }, 2)
    expect(makePlan(l.w, at(3)).suggestions).toHaveLength(1)
  })
  it('shows the old score, the new score and what changed', () => {
    const l = new Lab(); l.team()
    const a = l.add({ ...gps(F), phone: '01700000001', people: 5, water_level: 3 }), before = l.inc(a).priority
    l.add({ ...gps(F), phone: '01700000001', people: 5, water_level: 5, danger: 'drowning' }, 10)
    const i = l.inc(a)
    expect(i.previous_priority).toBe(before); expect(i.priority).toBeGreaterThan(before); expect(JSON.parse(i.priority_change!).en).toMatch(/waist to roof/)
  })
  it('GPS far from the registered home is flagged, and the phone is believed', () => {
    const l = new Lab(); l.home()
    const r = l.add({ household_code: 'RQ4821', ...gps(U('dhalia')) })
    expect(r.flags).toContain('location_mismatch'); expect(l.inc(r).union_id).toBe('dhalia')
  })
  it('waiting raises the score', () => {
    const l = new Lab(); l.team(); const a = l.add({ ...gps(F), people: 5 }), p = l.inc(a).priority_raw
    l.do({ type: 'verify', incident_id: l.inc(a).id, result: 'no_answer' }, 180)
    expect(l.inc(a).priority_raw).toBeGreaterThan(p * 1.3)
  })
})

describe('one loud post', () => {
  it('200 people in an unchecked post rank below a family on a roof until somebody confirms', () => {
    const l = new Lab(); l.team()
    const rumour = l.inc(l.add({ channel: 'social', raw_text: 'fulgazi 200 people drowning share', people: 200, danger: 'drowning', ...gps(near(F, 4000)), loc_source: 'landmark' }))
    const roof = l.inc(l.add({ channel: 'volunteer', people: 6, water_level: 5, danger: 'trapped', ...gps(F) }))
    const p = (id: string) => l.w.incidents.find((i) => i.id === id)!.priority_raw
    expect(p(roof.id)).toBeGreaterThan(p(rumour.id))
    l.do({ type: 'verify', incident_id: rumour.id, result: 'confirmed' }, 1)
    expect(p(rumour.id)).toBeGreaterThan(p(roof.id))
  })
  it('a sick person is not left waiting only because the near boat has no first aid box', () => {
    const l = new Lab(); l.team({ capacity: 8 }); l.shelter()
    const sick = l.inc(l.add({ people: 5, sick: 1, water_level: 4, danger: 'medical', ...gps(near(F, 600)) })); l.add({ people: 5, water_level: 3, danger: 'trapped', ...gps(near(F, -600)) })
    const s = makePlan(l.w, at(1)); expect(s.suggestions[0].incident_id).toBe(sick.id); expect(s.waiting[0].why.key).toBe('needed_more')
  })
})
describe('roads', () => {
  const from = U('feni-municipality'), to = U('fulgazi')
  it('drives real roads and finds another way when one is blocked', () => {
    const free = new Router([]).trip(from, to, 'truck', 1)
    expect(free.ok).toBe(true); if (!free.ok) return
    expect(free.distance_m).toBeGreaterThan(14000); expect(free.distance_m).toBeLessThan(32000)
    const mid = free.route[Math.floor(free.route.length / 2)]
    const next = new Router([{ id: 'b', mode: 'drill', lat: mid[0], lng: mid[1], radius_m: 100, affects: 'road', label: '', marked_by: '', marked_at: '', cleared_at: null }]).trip(from, to, 'truck', 1)
    expect(next.ok).toBe(true); if (next.ok) expect(next.minutes).toBeGreaterThan(free.minutes)
  })
  it('respects water depth', () => {
    const r = new Router([])
    expect(r.trip(from, to, 'truck', 4)).toMatchObject({ ok: false, why: 'too_deep' })
    expect(r.trip(from, to, 'boat', 0)).toMatchObject({ ok: false, why: 'too_shallow' })
    expect(r.trip(from, to, 'boat', 5).ok).toBe(true)
  })
  it('has a connected road map', () => expect(EDGES.length).toBeGreaterThan(1000))
})

describe('allocation', () => {
  it('pairs for the best total', () => expect(bestPairs([[10, 9], [9, 1]])).toEqual([1, 0]))
  it('sends a team with medicine to a sick person, and uses the stock', () => {
    const l = new Lab(); l.shelter(); const plain = l.team({ name: 'A' }), medic = l.team({ name: 'B', can_treat: true, ...near(F, 800) })
    l.do({ type: 'resource', row: { name: 'Kit', kind: 'medkit', qty: 1, team_id: medic.id } })
    const i = l.inc(l.add({ ...gps(F), people: 3, sick: 1, water_level: 4 }))
    const s = makePlan(l.w, at(1)).suggestions[0]
    expect(s.team_id).toBe(medic.id); expect(s.medkit).toBe(true); expect(plain.id).not.toBe(s.team_id)
    l.do({ type: 'approve', incident_id: i.id, team_id: medic.id, shelter_id: s.shelter_id, people: 3 }, 1)
    expect(l.w.resources[0]).toMatchObject({ qty: 0, status: 'out' })
  })
  it('says so when medicine is out of stock', () => {
    const l = new Lab(); l.shelter(); l.team({ can_treat: true }); l.add({ ...gps(F), sick: 1, water_level: 4 })
    expect(makePlan(l.w, at(1)).suggestions[0].warnings.map((x) => x.key)).toContain('no_kit')
  })
  it('never overfills a shelter', () => {
    const l = new Lab(); const s1 = l.shelter({ capacity: 5 }), s2 = l.shelter({ capacity: 50, ...near(F, 3000) })
    l.team({ name: 'A' }); l.team({ name: 'B' })
    l.add({ ...gps(F), people: 4, water_level: 4, phone: '01700000001' }); l.add({ ...gps(near(F, 4000)), people: 4, water_level: 4, phone: '01700000002' }, 1)
    const p = makePlan(l.w, at(2)).suggestions
    expect(new Set(p.map((x) => x.shelter_id))).toEqual(new Set([s1.id, s2.id]))
    for (const x of p) l.do({ type: 'approve', incident_id: x.incident_id, team_id: x.team_id, shelter_id: x.shelter_id, people: x.people }, 3)
    for (const s of l.w.shelters) expect(s.reserved + s.occupied).toBeLessThanOrEqual(s.capacity)
  })
  it('finds the nearest open shelter that has room', () => {
    const l = new Lab(); l.shelter({ ...near(F, 300), capacity: 10, occupied: 8 }); l.shelter({ ...near(F, 600), status: 'closed' }); const far = l.shelter({ ...near(F, 2500) })
    expect(pickShelter(l.w, F, 5, false)?.id).toBe(far.id); expect(pickShelter(l.w, F, 500, false)).toBeNull()
  })
  it('refuses a full shelter', () => {
    const l = new Lab(), s = l.shelter({ capacity: 2 }), t = l.team(), i = l.inc(l.add({ ...gps(F), people: 6, water_level: 4 }))
    expect(() => l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: s.id, people: 6 })).toThrow(/free places/)
  })
  it('sends two boats when one is too small', () => {
    const l = new Lab(); l.shelter(); l.team({ capacity: 6 }); l.team({ capacity: 6 }); l.add({ ...gps(F), people: 11, water_level: 5 })
    expect(makePlan(l.w, at(1)).suggestions.map((s) => s.people)).toEqual([6, 5])
  })
  it('keeps the incident and says why when nothing is free', () => {
    const l = new Lab(); l.team({ status: 'busy' }); l.add({ ...gps(F), water_level: 5 })
    expect(makePlan(l.w, at(1)).waiting[0].why.key).toBe('all_busy')
    const m = new Lab(); m.team({ kind: 'truck' }); m.add({ ...gps(F), water_level: 5 })
    expect(makePlan(m.w, at(1)).waiting[0].why.en).toMatch(/too deep/)
  })
  it('asks one question when the location is vague', () => {
    const l = new Lab(); l.team(); l.add({ channel: 'call', raw_text: 'Fulgazi te 6 jon atka' })
    expect(makePlan(l.w, at(1)).waiting[0].why.key).toBe('ask_place')
  })
  it('suggests moving a team only for a much larger benefit', () => {
    const l = new Lab(); l.shelter(); const t = l.team()
    const small = l.inc(l.add({ ...gps(near(F, 5000)), people: 2, danger: 'food', phone: '01700000001', water_level: 2 }))
    l.do({ type: 'approve', incident_id: small.id, team_id: t.id, shelter_id: null, people: 2 }, 1)
    l.add({ ...gps(near(F, -3000)), people: 2, danger: 'food', phone: '01700000002', water_level: 2 }, 2)
    expect(makePlan(l.w, at(3)).moves).toHaveLength(0)
    const big = l.inc(l.add({ ...gps(near(F, -4200)), people: 8, children: 4, danger: 'drowning', phone: '01700000003', water_level: 5 }, 4))
    const mv = makePlan(l.w, at(5)).moves[0]
    expect(mv.to).toBe(big.id)
    l.do({ type: 'move_team', assignment_id: mv.assignment_id, incident_id: mv.to }, 6)
    expect(l.w.incidents.find((i) => i.id === small.id)!.status).toBe('open'); expect(l.w.incidents.find((i) => i.id === big.id)!.status).toBe('assigned')
  })
})

describe('from SOS to rescued', () => {
  const setup = () => {
    const l = new Lab(); const s = l.shelter(), t = l.team(), i = l.inc(l.add({ ...gps(F), people: 6, water_level: 4 }))
    l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: s.id, people: 6 }, 2)
    return { l, i, a: l.w.assignments[0] }
  }
  it('runs the normal path', () => {
    const { l, i, a } = setup()
    l.do({ type: 'progress', assignment_id: a.id, status: 'on_way' }, 3).do({ type: 'progress', assignment_id: a.id, status: 'arrived' }, 20)
    l.do({ type: 'progress', assignment_id: a.id, status: 'done', people_rescued: 6 }, 40)
    expect(l.w.incidents.find((x) => x.id === i.id)).toMatchObject({ status: 'rescued', rescued_count: 6 })
    expect(l.w.shelters[0]).toMatchObject({ reserved: 0, occupied: 6 }); expect(l.w.teams[0].status).toBe('free')
    expect(l.w.audit_log.map((x) => x.action)).toEqual(['approve', 'on_way', 'arrived', 'rescued'])
  })
  it('a late copy of an offline update changes nothing', () => {
    const { l, a } = setup()
    l.do({ type: 'progress', assignment_id: a.id, status: 'done', people_rescued: 6 }, 40).do({ type: 'progress', assignment_id: a.id, status: 'done', people_rescued: 6 }, 41)
    expect(l.w.shelters[0].occupied).toBe(6)
  })
  it('people left behind stay on the list', () => {
    const { l, i, a } = setup()
    l.do({ type: 'progress', assignment_id: a.id, status: 'done', people_rescued: 4 }, 40)
    expect(l.w.incidents.find((x) => x.id === i.id)!.status).toBe('open'); expect(makePlan(l.w, at(41)).suggestions[0].people).toBe(2)
  })
  it('a responder cannot touch another team or approve', () => {
    const { l, i, a } = setup(), who = { name: 'R', role: 'responder' as const, team_id: 'x' }
    expect(() => l.do({ type: 'progress', assignment_id: a.id, status: 'on_way' }, 3, who)).toThrow(/another team/)
    expect(() => l.do({ type: 'verify', incident_id: i.id, result: 'false' }, 3, who)).toThrow(/role/)
  })
  it('a team that goes offline gives its work back', () => {
    const { l, i } = setup(); l.do({ type: 'team', row: { id: l.w.teams[0].id, status: 'offline' } }, 5)
    expect(l.w.incidents.find((x) => x.id === i.id)!.status).toBe('open'); expect(l.w.shelters[0].reserved).toBe(0)
  })
})

describe('a blocked road changes the plan', () => {
  it('reroutes a truck, or frees it when there is no way', () => {
    const l = new Lab(); l.shelter(); const from = U('feni-municipality'), t = l.team({ kind: 'truck', lat: from.lat, lng: from.lng, capacity: 20 })
    const i = l.inc(l.add({ ...gps(U('munshirhat')), people: 6, water_level: 2 }))
    l.do({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: null, people: 6 }, 1)
    const a = l.w.assignments[0], mid = a.route[Math.floor(a.route.length / 2)]
    l.do({ type: 'block', lat: mid[0], lng: mid[1], radius_m: 100, affects: 'road', label: 'Bridge under water' }, 2)
    expect(l.w.assignments[0]).toMatchObject({ note: 'new_route' }); expect(l.w.assignments[0].minutes).toBeGreaterThan(a.minutes)
    l.do({ type: 'block', lat: i.lat!, lng: i.lng!, radius_m: 2000, affects: 'road', label: 'Everything' }, 3)
    expect(l.w.assignments[0].status).toBe('cancelled'); expect(l.w.teams[0].status).toBe('free'); expect(l.open()[0].status).toBe('open')
    expect(makePlan(l.w, at(4)).waiting[0].why.en).toMatch(/blocked/)
    l.team({ name: 'Boat', kind: 'boat' })
    expect(makePlan(l.w, at(5)).suggestions[0].team_id).toBe(l.w.teams[1].id)
  })
  it('draws the boat line around blocked water, from every side', () => {
    const from = U('fulgazi')
    for (const [n, e] of [[3000, 0], [-2500, 1800], [0, -4000], [2000, 2000]]) for (const shift of [-120, 0, 120]) {
      const to = near(from, n, e), mid = near(from, n / 2 + shift, e / 2 - shift), block = { id: 'b', mode: 'drill' as const, ...mid, radius_m: 200, affects: 'water' as const, label: 'x', marked_by: 'x', marked_at: at(0), cleared_at: null }
      const open = new Router([]).trip(from, to, 'boat', 4), shut = new Router([block]).trip(from, to, 'boat', 4)
      if (!open.ok || !shut.ok) throw new Error('no way')
      expect(shut.detour).toBe(true); expect(shut.minutes).toBeGreaterThan(open.minutes)
      expect(shut.route[0]).toEqual([from.lat, from.lng]); expect(shut.route.at(-1)).toEqual([to.lat, to.lng])
      for (let k = 0; k < shut.route.length - 1; k++) for (let s = 0; s <= 40; s++) {
        const [a, b] = [shut.route[k], shut.route[k + 1]], p = { lat: a[0] + ((b[0] - a[0]) * s) / 40, lng: a[1] + ((b[1] - a[1]) * s) / 40 }
        expect(distanceM(p, mid)).toBeGreaterThan(200)
      }
    }
  })
})

describe('silence', () => {
  const ask = (n: number) => { const l = new Lab(); for (let k = 0; k < n; k++) l.home({ code: `RQ20${10 + k}`, phone: `0170000001${k}` }); return l.do({ type: 'ask_round', union_ids: ['fulgazi'] }) }
  it('never creates an incident or a boat', () => {
    const l = ask(6); l.team()
    l.w = applyPatch(l.w, { checkins: l.w.checkins.map((c) => ({ ...c, delivery: 'undelivered' as const, step: 4 })) })
    expect(readSilence(l.w, at(60))[0].level).toBe('urgent')
    expect(l.w.incidents).toHaveLength(0); expect(makePlan(l.w, at(60)).suggestions).toHaveLength(0)
  })
  it('delivered but unanswered is a low risk, unknown stays unknown', () => {
    const l = ask(6); expect(l.w.area_status[0]).toMatchObject({ unknown: 6, undelivered: 0, level: 'calm' })
    l.w = applyPatch(l.w, { checkins: l.w.checkins.map((c) => ({ ...c, delivery: 'delivered' as const })) })
    expect(readSilence(l.w, at(9))[0].score).toBeLessThan(0.2)
  })
  it('two homes are too few to judge', () => expect(ask(2).w.area_status[0].level).toBe('too_few'))
  it('"help" becomes an SOS with the home details', () => {
    const l = ask(3), h = l.w.households[0]
    l.w = applyPatch(l.w, answerCheckin(l.w, h, 'help', 4, at(5))); l.run(6)
    expect(l.open()[0]).toMatchObject({ people: 6, children: 2, water_level: 4, loc_source: 'home' })
  })
})

describe('SMS intake', () => {
  const take = (l: Lab, sender: string, body: string, min = 0) => { const c = context(l.w, at(min), 'x'), r = takeSms(c, { sender, body, received_at: at(min), via: 'forwarder' }); l.w = applyPatch(l.w, c.d.patch); l.run(min); return r }
  it('puts a registered home on the map', () => {
    const l = new Lab(); l.home(); take(l, '+8801711111111', 'SOS RQ4821 6P 2C ROOF')
    expect(l.open()[0]).toMatchObject({ people: 6, children: 2, water_level: 5, loc_source: 'home' }); expect(l.open()[0].reliability).toBeGreaterThan(60)
  })
  it('ignores a repeat within ten minutes', () => {
    const l = new Lab(); l.home(); take(l, '01711111111', 'SOS RQ4821', 0); const r = take(l, '+8801711111111', 'sos  RQ4821', 9)
    expect(r.sms.status).toBe('repeat'); expect(l.w.sms_messages).toHaveLength(1)
  })
  it('gives unknown IDs and unreadable messages to a person', () => {
    const l = new Lab(); take(l, '01700000009', 'SOS RQ9999'); take(l, '01700000008', 'SOS help koren bhai')
    expect(l.w.sms_messages.map((m) => m.status)).toEqual(['person', 'person'])
    l.do({ type: 'sms_place', sms_id: l.w.sms_messages[0].id, union_id: 'fulgazi', people: 5 }); l.run()
    expect(l.open()[0]).toMatchObject({ people: 5, union_id: 'fulgazi' })
  })
})

it('handles 1,000 reports in small batches without losing one', () => {
  const l = new Lab(); l.team()
  const rs = Array.from({ length: 1000 }, (_, k) => {
    const u = U(['fulgazi', 'munshirhat', 'chithalia', 'mirzanagar', 'anandapur'][k % 5]), p = near(u, ((k * 37) % 40) * 90 - 1800, ((k * 53) % 40) * 90 - 1800)
    return { mode: 'drill' as const, channel: 'app' as const, ...gps(p), phone: `017${String(k).padStart(8, '0')}`, people: 1 + (k % 9), created_at: at(k / 20), received_at: at(k / 20) }
  })
  const base = new Lab(); for (const r of rs.slice(0, 1)) base.add(r)
  const t = performance.now()
  const full = rs.map((r) => ({ ...base.w.reports[0], ...r, id: crypto.randomUUID(), status: 'saved' as const, incident_id: null }))
  l.w = applyPatch(l.w, { reports: full })
  for (let k = 0; k < 1000; k += 40) l.w = applyPatch(l.w, analyse(l.w, full.slice(k, k + 40).map((r) => r.id), at(60)))
  const ms = performance.now() - t
  console.log(`1000 reports: ${Math.round(ms)} ms, ${l.open().length} incidents`)
  expect(l.w.reports.every((r) => r.incident_id)).toBe(true); expect(l.open().reduce((s, i) => s + i.report_count, 0)).toBe(1000); expect(ms).toBeLessThan(30000)
})
it('live and drill worlds start apart', () => { expect(emptyWorld('live').mode).toBe('live'); expect(admin.role).toBe('admin') })
