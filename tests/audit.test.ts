/** Checks made after the engine was finished. The right answer is worked out here in another, slower way, and compared. */
import { trust } from '@/core/explain'
import { describe, expect, it } from 'vitest'
import { bestPairs, freePlaces, isActive, makePlan, medkits } from '@/core/allocate'
import { CONFIG } from '@/core/config'
import { crowd, seeded } from '@/core/crowd'
import { distanceM, UNIONS } from '@/core/geo'
import { analyse, applyPatch, queueFor } from '@/core/pipeline'
import { EDGES, NODES, Router } from '@/core/roads'
import { needsCall, rawPriority } from '@/core/score'
import type { Incident, RoadBlock, Water, World } from '@/core/types'
import { at, gps, Lab, near, U } from './helpers'

describe('the best pairing, against trying every pairing', () => {
  it('gives the same total in 1,500 random cases', () => {
    const g = seeded(77)
    for (let k = 0; k < 1500; k++) {
      const n = 1 + Math.floor(g.r() * 5), m = n + Math.floor(g.r() * 2)
      const v = Array.from({ length: n }, () => Array.from({ length: m }, () => (g.r() < 0.25 ? 0 : g.r() * 10)))
      let best = 0
      const walk = (i: number, used: number, sum: number) => { if (i === n) { best = Math.max(best, sum); return } for (let j = 0; j < m; j++) if (!(used & (1 << j))) walk(i + 1, used | (1 << j), sum + v[i][j]) }
      walk(0, 0, 0)
      const p = bestPairs(v)
      expect(new Set(p).size).toBe(n)
      expect(p.reduce((s, j, i) => s + v[i][j], 0)).toBeCloseTo(best, 6)
    }
  })
})

describe('the road search, against a second method', () => {
  // Bellman-Ford: slow and simple. Built only from the raw road list.
  const slow = (from: number, closed: Set<number>) => {
    const c = NODES.map(() => Infinity); c[from] = 0
    for (let more = true; more; ) { more = false; EDGES.forEach((e, i) => { if (closed.has(i)) return; const w = (e.len / 1000 / CONFIG.team.road.truck[e.cls]) * 60; if (c[e.a] + w < c[e.b] - 1e-9) { c[e.b] = c[e.a] + w; more = true } if (c[e.b] + w < c[e.a] - 1e-9) { c[e.a] = c[e.b] + w; more = true } }) }
    return c
  }
  const node = (n: number) => ({ lat: NODES[n][0], lng: NODES[n][1] })
  it('finds the same shortest time for 200 trips', () => {
    const g = seeded(5), r = new Router([])
    for (let k = 0; k < 10; k++) {
      const a = Math.floor(g.r() * NODES.length), c = slow(a, new Set())
      for (let q = 0; q < 20; q++) {
        const b = Math.floor(g.r() * NODES.length), t = r.trip(node(a), node(b), 'truck', 0)
        if (Number.isFinite(c[b])) { expect(t.ok).toBe(true); if (t.ok) expect(Math.abs(t.minutes - c[b])).toBeLessThan(0.05) } else expect(t.ok).toBe(false)
      }
    }
  })
  it('never drives through a closed place, and never gets faster because of one', () => {
    const g = seeded(9); let tried = 0
    for (let k = 0; k < 60; k++) {
      const a = node(Math.floor(g.r() * NODES.length)), b = node(Math.floor(g.r() * NODES.length)), t = new Router([]).trip(a, b, 'truck', 0)
      if (!t.ok || t.route.length < 12) continue
      const mid = t.route[Math.floor(t.route.length / 2)], block: RoadBlock = { id: 'x', mode: 'drill', lat: mid[0], lng: mid[1], radius_m: 150, affects: 'road', label: '', marked_by: '', marked_at: at(0), cleared_at: null } as unknown as RoadBlock
      const again = new Router([block]).trip(a, b, 'truck', 0)
      tried++
      if (!again.ok) { expect(again.why).toBe('blocked'); continue }
      expect(again.minutes).toBeGreaterThanOrEqual(t.minutes - 1e-6)
      // The first and last piece are walked or driven off the road, so only the road part is checked.
      for (const p of again.route.slice(2, -2)) expect(distanceM({ lat: p[0], lng: p[1] }, block)).toBeGreaterThan(149)
    }
    expect(tried).toBeGreaterThan(25)
  })
})

describe('priority moves in the right direction', () => {
  it('in 2,000 random cases more danger, people, trust or waiting never lowers it, and a nearer team never does', () => {
    const g = seeded(3), base = new Lab(), i0 = base.inc(base.add({ ...gps(U('fulgazi')), people: 4, water_level: 3, danger: 'trapped' }))
    const order = Object.entries(CONFIG.priority.severity).sort((a, b) => a[1] - b[1]).map((x) => x[0]) as Incident['danger'][]
    for (let k = 0; k < 2000; k++) {
      const i: Incident = { ...i0, people: 1 + Math.floor(g.r() * 30), children: Math.floor(g.r() * 4), elderly: Math.floor(g.r() * 3), sick: Math.floor(g.r() * 3), water_level: Math.floor(g.r() * 5) as Water, danger: order[Math.floor(g.r() * 5)], reliability: 5 + Math.floor(g.r() * 80) }
      const min = 5 + g.r() * 100, now = at(g.r() * 200), v = rawPriority(i, min, now), up = (x: Partial<Incident>, m = min, t = now) => expect(rawPriority({ ...i, ...x }, m, t)).toBeGreaterThanOrEqual(v - 1e-9)
      up({ water_level: ((i.water_level ?? 0) + 1) as Water }); up({ danger: order[order.indexOf(i.danger) + 1] }); up({ people: i.people + 1 }); up({ sick: i.sick + 1 }); up({ children: i.children + 1 }); up({ reliability: i.reliability + 10 })
      up({}, min * 0.7); up({}, min, new Date(Date.parse(now) + 30 * 60e3).toISOString())
    }
  })
})

describe('the plan never breaks a rule', () => {
  it('in 25 random floods with few teams, small shelters and closed ways', () => {
    let sent = 0
    for (let s = 0; s < 25; s++) {
      const g = seeded(900 + s), l = new Lab(), c = crowd(700 + s, 80, at(0), 'drill', 1)
      for (let k = 0; k < 7; k++) { const u = g.pick(UNIONS), t = l.team({ kind: g.pick(['boat', 'boat', 'truck', 'ambulance', 'foot']), capacity: g.pick([3, 6, 8, 12]), lat: u.lat, lng: u.lng, can_treat: g.r() < 0.5, status: g.r() < 0.2 ? 'offline' : 'free' }); if (g.r() < 0.4) l.w = applyPatch(l.w, { resources: [{ id: g.id(), mode: 'drill', kind: 'medkit', name: 'kit', qty: 1, team_id: t.id, lat: null, lng: null, status: 'ready', version: 1 }] }) }
      for (let k = 0; k < 4; k++) { const u = g.pick(UNIONS); l.shelter({ lat: u.lat, lng: u.lng, capacity: g.pick([5, 12, 40]), occupied: g.pick([0, 4]) }) }
      for (let k = 0; k < 3; k++) { const u = g.pick(UNIONS); l.do({ type: 'block', lat: u.lat, lng: u.lng, radius_m: 300, affects: 'both', label: 'Closed' } as never) }
      l.w = applyPatch(l.w, { reports: c.reports, processing_queue: c.reports.map(queueFor) }); l.w = applyPatch(l.w, analyse(l.w, c.reports.map((r) => r.id), at(60)))
      const w: World = l.w, p = makePlan(w, at(60)), r = new Router(w.road_blocks), into = new Map<string, number>(), kits = new Map<string, number>()
      expect(new Set(p.suggestions.map((x) => x.team_id)).size).toBe(p.suggestions.length)
      for (const x of p.suggestions) {
        sent++
        const i = w.incidents.find((q) => q.id === x.incident_id)!, t = w.teams.find((q) => q.id === x.team_id)!
        expect(t.status).toBe('free'); expect(x.people).toBeLessThanOrEqual(t.capacity); expect(x.people).toBeGreaterThan(0)
        expect(needsCall(i)).toBe(false); expect(i.radius_m!).toBeLessThanOrEqual(CONFIG.allocation.askLocationAboveM)
        if (i.water_level != null) { expect(i.water_level).toBeLessThanOrEqual(CONFIG.team.maxWater[t.kind]); if (t.kind === 'boat') expect(i.water_level).toBeGreaterThanOrEqual(2) }
        expect(r.trip(t, i as { lat: number; lng: number }, t.kind, i.water_level).ok).toBe(true)
        if (x.shelter_id) into.set(x.shelter_id, (into.get(x.shelter_id) ?? 0) + x.people)
        if (x.medkit) kits.set(t.id, (kits.get(t.id) ?? 0) + 1)
      }
      for (const [id, n] of into) expect(n).toBeLessThanOrEqual(freePlaces(w.shelters.find((x) => x.id === id)!))
      for (const [id, n] of kits) expect(n).toBeLessThanOrEqual(medkits(w, id))
      for (const i of w.incidents) expect(p.suggestions.filter((x) => x.incident_id === i.id).reduce((n, x) => n + x.people, 0)).toBeLessThanOrEqual(i.people)
      // Every open case has a team, or a reason why not.
      for (const i of w.incidents.filter((q) => q.status === 'open')) expect(p.suggestions.some((x) => x.incident_id === i.id) || p.waiting.some((x) => x.incident_id === i.id)).toBe(true)
      // Approving the whole plan works and keeps the books right.
      for (const x of p.suggestions) l.do({ type: 'approve', incident_id: x.incident_id, team_id: x.team_id, shelter_id: x.shelter_id, people: x.people, minutes: x.minutes, route: x.route } as never, 60)
      for (const h of l.w.shelters) { expect(h.occupied + h.reserved).toBeLessThanOrEqual(h.capacity); expect(h.reserved).toBe(l.w.assignments.filter((a) => a.shelter_id === h.id && isActive(a)).reduce((n, a) => n + a.people_planned, 0)) }
      expect(l.w.resources.every((q) => q.qty >= 0)).toBe(true)
    }
    expect(sent).toBeGreaterThan(60)
  })
})

describe('reports that disagree, arrive late or lie', () => {
  const F = U('fulgazi')
  it('an old report that arrives late does not replace newer water news', () => {
    const l = new Lab(); l.add({ ...gps(F), people: 5, water_level: 2, danger: 'trapped', phone: '01711000001' }, 60)
    const late = l.add({ ...gps(F), people: 5, water_level: 4, danger: 'trapped', phone: '01711000002', created_at: at(10), received_at: at(65) }, 65)
    expect(l.open()).toHaveLength(1); expect(l.inc(late).water_level).toBe(2)
  })
  it('reports that contradict each other lower the trust and say so', () => {
    const l = new Lab(), a = l.add({ ...gps(F), people: 4, water_level: 1, danger: 'trapped', phone: '01711000001' }), before = l.inc(a).reliability
    const b = l.add({ ...gps(F), people: 5, water_level: 5, danger: 'trapped', phone: '01711000002', device_id: 'two' }, 5)
    expect(l.inc(b).id).toBe(l.inc(a).id); expect(l.inc(b).reliability_reasons.find((x) => x.key === 'conflict')?.points).toBeLessThan(0); void before; expect(l.inc(b).reliability_reasons.some((x) => x.key === 'conflict')).toBe(true)
  })
  it('the same words from 30 accounts are not 30 witnesses', () => {
    const l = new Lab(); let last
    for (let k = 0; k < 30; k++) last = l.add({ channel: 'social', raw_text: 'Fulgazi te onek manush chade atka, druto nouka pathan, share korun sobai', device_id: `fb-${k}` }, k)
    const i = l.inc(last!); expect(l.open()).toHaveLength(1); expect(i.report_count).toBe(30); expect(i.source_count).toBe(1); expect(needsCall(i)).toBe(true)
  })
  it('many new phones with no number at one spot cannot make a story certain', () => {
    const l = new Lab(); let last
    for (let k = 0; k < 20; k++) last = l.add({ ...gps(near(F, k)), people: 9, water_level: 4, danger: 'trapped', device_id: `new-${k}` }, k / 10)
    // 20 made-up phones must stay below one confirmed call.
    expect(l.inc(last!).reliability).toBeLessThan(85)
  })
  it('a closed case is not opened again by a late copy, but a new cry for help is heard', () => {
    const l = new Lab(), a = l.add({ ...gps(F), people: 4, water_level: 4, danger: 'trapped', phone: '01711000001' })
    l.do({ type: 'verify', incident_id: l.inc(a).id, result: 'false' } as never, 5); expect(l.open()).toHaveLength(0)
    l.add({ ...gps(F), people: 4, water_level: 5, danger: 'drowning', phone: '01711000001' }, 30); expect(l.open()).toHaveLength(1)
  })
})

describe('when the situation gets worse', () => {
  it('a rise from waist to roof moves the case to the top, at once, and shows why', () => {
    const l = new Lab(), F = U('fulgazi'); l.team({ ...near(F, 750) })
    const far = near(F, 1500), a = l.add({ ...gps(far), people: 3, water_level: 2, danger: 'trapped', phone: '01711000001' }), b = l.add({ ...gps(F), people: 4, water_level: 3, danger: 'trapped', phone: '01711000002' })
    expect(l.inc(b).priority_raw).toBeGreaterThan(l.inc(a).priority_raw)
    l.add({ ...gps(far), people: 3, water_level: 5, danger: 'drowning', phone: '01711000001' }, 10)
    expect(l.inc(a).priority_raw).toBeGreaterThan(l.inc(b).priority_raw); expect(l.inc(a).previous_priority).not.toBeNull(); expect(JSON.parse(l.inc(a).priority_change!).en).toMatch(/roof/)
    expect(makePlan(l.w, at(10)).suggestions[0].incident_id).toBe(l.inc(a).id)
  })
  it('a call for food is named as food, and the worst danger wins when there are more', () => {
    const l = new Lab(), F = U('fulgazi'), r = l.add({ ...gps(F), people: 5, water_level: 1, danger: 'food', device_id: 'a' }); expect(l.inc(r).danger).toBe('food')
    l.add({ ...gps(F), people: 5, water_level: 1, danger: 'trapped', device_id: 'b' }, 1); expect(l.inc(r).danger).toBe('trapped')
  })
  it('two different posts typed in by one operator are two sources, two calls without a number are one', () => {
    const l = new Lab(), F = U('fulgazi'), say = (channel: 'social' | 'call', raw_text: string) => l.do({ type: 'report', report: { channel, raw_text, ...gps(F), people: 6, danger: 'trapped', water_level: 4 } }).run()
    say('social', 'Six people on a roof beside the bazar, they need a boat'); say('social', 'My uncle and five others cannot leave the house, water is high'); expect(l.w.incidents[0].source_count).toBe(2)
    const k = new Lab(); for (const x of ['first call', 'second call']) k.do({ type: 'report', report: { channel: 'call', raw_text: x, ...gps(F), people: 6, danger: 'trapped', water_level: 4 } }).run(); expect(k.w.incidents[0].source_count).toBe(1)
  })
  it('when two people disagree a lot about the water, the worse one counts until somebody has checked', () => {
    const l = new Lab(), F = U('fulgazi'), r = l.add({ ...gps(F), people: 5, water_level: 5, danger: 'trapped', device_id: 'a' }), first = l.inc(r).priority
    l.add({ ...gps(F), people: 5, water_level: 1, danger: 'trapped', device_id: 'b' }, 1); expect(l.inc(r).water_level).toBe(5); expect(l.inc(r).priority).toBeGreaterThanOrEqual(first); expect(trust(l.inc(r))).toBe('conflicting')
    // The same phone saying the water went down is news, not a quarrel.
    const k = new Lab(), q = k.add({ ...gps(F), people: 5, water_level: 5, danger: 'trapped', device_id: 'a' }); k.add({ ...gps(F), people: 5, water_level: 1, danger: 'trapped', device_id: 'a' }, 30); expect(k.inc(q).water_level).toBe(1)
  })
  it('deeper water never lowers the priority, even when only a far boat can still go', () => {
    const l = new Lab(), g = seeded(12); l.team({ kind: 'truck', capacity: 20, ...{ lat: U('feni-municipality').lat, lng: U('feni-municipality').lng } }); l.team({ kind: 'boat', lat: U('mirzanagar').lat, lng: U('mirzanagar').lng })
    for (let k = 0; k < 40; k++) {
      const u = g.pick(UNIONS), id = `p-${k}`; let last = 0
      for (let water = 0; water <= 5; water++) { const r = l.add({ ...gps(u), radius_m: 30, people: 4, water_level: water as Water, danger: 'trapped', device_id: id, household_code: `RQ${1000 + k}` }, water), i = l.inc(r); expect(i.priority_raw).toBeGreaterThanOrEqual(last); last = i.priority_raw }
    }
  })
  it('the same phone telling of much deeper water is an update, not a contradiction', () => {
    const l = new Lab(), F = U('fulgazi'), a = l.add({ ...gps(F), people: 3, water_level: 1, danger: 'trapped', phone: '01711000001' }), before = l.inc(a).reliability
    l.add({ ...gps(F), people: 9, water_level: 5, danger: 'drowning', phone: '01711000001' }, 20)
    expect(l.inc(a).reliability).toBeGreaterThanOrEqual(before); expect(l.inc(a).reliability_reasons.some((x) => x.key === 'conflict')).toBe(false)
  })
  it('two decisions about one team: only one can win', () => {
    const l = new Lab(), t = l.team(), a = l.add({ ...gps(U('fulgazi')), people: 3, water_level: 4, danger: 'trapped' }), b = l.add({ ...gps(U('munshirhat')), people: 3, water_level: 4, danger: 'trapped' })
    const go = (id: string) => l.do({ type: 'approve', incident_id: id, team_id: t.id, shelter_id: null, people: 3, minutes: 10, route: [] } as never)
    go(l.inc(a).id); expect(() => go(l.inc(b).id)).toThrow()
  })
})
