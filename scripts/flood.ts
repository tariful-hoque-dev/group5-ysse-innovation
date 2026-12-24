/** A made-up flood with a known answer, and three ways of running the rescue. */
import { act, type Actor } from '../src/core/actions'
import { makePlan, peopleLeft } from '../src/core/allocate'
import { trust } from '../src/core/explain'
import { CONFIG } from '../src/core/config'
import { crowd, seeded, type Crowd, type Truth } from '../src/core/crowd'
import { distanceM, unionById, UNIONS } from '../src/core/geo'
import { analyse, applyPatch, needsCall, queueFor } from '../src/core/pipeline'
import { band } from '../src/core/score'
import { Router } from '../src/core/roads'
import { findPlace } from '../src/core/geo'
import { emptyWorld, type Incident, type LatLng, type Report, type Shelter, type Team, type TeamKind, type Water, type World } from '../src/core/types'

const WHO: Actor = { name: 'test', role: 'admin', team_id: null }, T0 = Date.parse('2026-08-21T00:00:00Z'), iso = (m: number) => new Date(T0 + m * 60e3).toISOString()
export const SETUP = { reports: 260, reportHours: 3, watchHours: 10, boats: 9, trucks: 2, ambulances: 2, callers: 2, minutesPerCall: 3, vagueAboveM: 800 }
export type Way = 'fcfs_reports' | 'fcfs_incidents' | 'nearest' | 'resqnet'
export type Out = { meanWaitAll: number; meanWaitGrave: number; p90Grave: number; graveIn60: number; wasted: number; trips: number; never: number; incidents: number; people60: number; people120: number; people: number; busy: number; perTrip: number }

function teamsFor(seed: number): Team[] {
  const g = seeded(seed + 9000), hub = [...UNIONS].sort((a, b) => b.lat - a.lat).slice(0, 26), out: Team[] = []
  const add = (kind: TeamKind, k: number, cap: number) => { const u = g.pick(hub); out.push({ id: g.id(), mode: 'drill', name: `${kind} ${k}`, kind, capacity: cap, lat: u.lat, lng: u.lng, status: 'free', phone: null, can_treat: kind === 'ambulance' || k % 3 === 0, version: 1 }) }
  for (let k = 0; k < SETUP.boats; k++) add('boat', k, g.pick([6, 8, 8, 10, 12]))
  for (let k = 0; k < SETUP.trucks; k++) add('truck', k, 20)
  for (let k = 0; k < SETUP.ambulances; k++) add('ambulance', k, 3)
  return out
}
const shelters = (): Shelter[] => ['fulgazi', 'munshirhat', 'parshuram-municipality', 'chithalia', 'feni-municipality', 'chhagalnaiya-municipality', 'anandapur', 'subhapur'].map((u, k) => ({ id: seeded(500 + k).id(), mode: 'drill', name: u, lat: unionById(u)!.lat, lng: unionById(u)!.lng, capacity: 2500, occupied: 0, reserved: 0, status: 'open', has_medical: k % 3 === 0, version: 1 }))
const isGraveTruth = (t: Truth) => t.danger === 'drowning' || t.danger === 'building' || t.danger === 'medical' || (t.water ?? 0) >= 4

export function simulate(seed: number, way: Way, setup = SETUP): Out {
  const c = crowd(seed, setup.reports, iso(0), 'drill', setup.reportHours), truth = new Map(c.truth.map((t) => [t.id, { ...t, left: t.people, doneAt: null as number | null }])), router = new Router([]), g = seeded(seed + 77)
  // Whether a caller answers does not depend on the method we test.
  const answers = new Map(c.reports.map((r) => [r.id, !!r.phone && g.r() < 0.75]))
  const teams = teamsFor(seed), sh = shelters(), minuteOf = (r: Report) => (Date.parse(r.received_at!) - T0) / 60e3
  let w: World = { ...emptyWorld('drill'), teams, shelters: sh }
  let next = 0, wasted = 0, trips = 0, busyMinutes = 0
  // 'nearest' has our scores and calls, but sends the nearest team to the top case instead of planning all teams together.
  const smart = way === 'resqnet' || way === 'nearest'
  const callers = Array(setup.callers).fill(0) as number[]
  const waits: number[] = [], saved: [number, number][] = []
  // One place for the physical world, the same for every method.
  const findPeople = (spot: LatLng, ids: string[], cap: number, arrive: number) => {
    const here = ids.map((id) => truth.get(id)!).filter((t) => t && t.left > 0).sort((a, b) => distanceM(a, spot) - distanceM(b, spot))[0]
    if (!here) return { got: 0, end: arrive + 15, t: null }
    const off = distanceM(here, spot), search = off > 300 ? Math.min(60, (off / 1000 / 4) * 60) : 0, pick = arrive + search + CONFIG.team.boardingMinutes, got = Math.min(cap, here.left)
    here.left -= got; saved.push([pick, got])
    if (here.left === 0) here.doneAt = pick
    return { got, end: pick, t: here }
  }
  const toShelter = (t: { kind: TeamKind; lat: number; lng: number }) => { const s = [...sh].sort((a, b) => distanceM(a, t) - distanceM(b, t))[0], r = router.trip(t, s, t.kind === 'boat' ? 'boat' : t.kind, null); return { s, min: r.ok ? r.minutes : 45 } }

  if (way === 'fcfs_reports') {
    // How a plain call list works: every report is a separate line, served in order.
    type Line = { r: Report; spot: LatLng | null; radius: number; water: Water; from: number; off?: boolean }
    const lines: Line[] = [], crew = teams.map((t) => ({ ...t, freeAt: 0 }))
    for (let m = 0; m < setup.watchHours * 60; m++) {
      busyMinutes += crew.filter((t) => t.freeAt > m).length
      while (next < c.reports.length && minuteOf(c.reports[next]) <= m) {
        const r = c.reports[next++], p = r.lat != null ? { lat: r.lat, lng: r.lng!, radius: r.radius_m ?? 100 } : (() => { const f = findPlace(r.raw_text); return f ? { lat: f.lat, lng: f.lng, radius: f.radius_m } : null })()
        lines.push({ r, spot: p, radius: p?.radius ?? 9999, water: r.water_level, from: m })
      }
      callers.forEach((busy, k) => { if (busy > m) return; const x = lines.find((l) => !l.off && !('called' in l) && (l.radius > setup.vagueAboveM || !l.spot)); if (!x) return; callers[k] = m + setup.minutesPerCall; Object.assign(x, { called: true }); const t = truth.get(c.of.get(x.r.id) ?? ''); if (answers.get(x.r.id)) { if (t && t.left > 0) { x.spot = { lat: t.lat, lng: t.lng }; x.radius = 100 } else x.off = true } })
      for (const l of [...lines].sort((a, b) => a.from - b.from)) {
        if (l.off || !l.spot || (l.radius > setup.vagueAboveM && !('called' in l))) continue
        const best = crew.filter((t) => t.freeAt <= m).map((t) => ({ t, r: router.trip(t, l.spot!, t.kind, l.water) })).filter((x) => x.r.ok).sort((a, b) => (a.r as { minutes: number }).minutes - (b.r as { minutes: number }).minutes)[0]
        if (!best) { if (!crew.some((t) => t.freeAt <= m)) break; continue }
        trips++
        const id = c.of.get(l.r.id), f = findPeople(l.spot, id ? [id] : [], best.t.capacity, m + (best.r as { minutes: number }).minutes)
        if (!f.got) { wasted++; l.off = true; best.t.lat = l.spot.lat; best.t.lng = l.spot.lng; best.t.freeAt = f.end; continue }
        if (f.t!.left === 0) l.off = true
        const s = toShelter({ kind: best.t.kind, ...l.spot }); best.t.lat = s.s.lat; best.t.lng = s.s.lng; best.t.freeAt = f.end + s.min
      }
    }
  } else {
    const jobs = new Map<string, { arrive: number; end?: number; got?: number }>(), called = new Set<string>()
    for (let m = 0; m < setup.watchHours * 60; m++) {
      const now = iso(m), fresh: Report[] = []
      busyMinutes += w.teams.filter((t) => t.status !== 'free').length
      while (next < c.reports.length && minuteOf(c.reports[next]) <= m) fresh.push(c.reports[next++])
      if (fresh.length) { w = applyPatch(w, { reports: fresh, processing_queue: fresh.map(queueFor) }); w = applyPatch(w, analyse(w, fresh.map((r) => r.id), now)) }
      const linked = (id: string) => w.reports.filter((r) => r.incident_id === id), truths = (id: string) => [...new Set(linked(id).map((r) => c.of.get(r.id)).filter((x): x is string => !!x))]
      const run = (a: Parameters<typeof act>[1]) => { try { w = applyPatch(w, act(w, a, WHO, now)); return true } catch { return false } }
      const order = (l: Incident[]) => (smart ? l.sort((a, b) => b.priority_raw - a.priority_raw) : l.sort((a, b) => a.first_report_at.localeCompare(b.first_report_at)))
      callers.forEach((busy, k) => {
        if (busy > m) return
        const plan = smart ? new Set(makeNeeds(w, now)) : null
        const x = order(w.incidents.filter((i) => i.status === 'open' && !called.has(i.id) && (plan ? plan.has(i.id) : i.lat == null || (i.radius_m ?? 0) > setup.vagueAboveM)))[0]
        if (!x) return
        callers[k] = m + setup.minutesPerCall; called.add(x.id)
        const who = linked(x.id).find((r) => answers.get(r.id))
        if (!who) return void run({ type: 'verify', incident_id: x.id, result: 'no_answer' })
        const t = truth.get(c.of.get(who.id) ?? '')
        // The caller also says so when they are already safe.
        if (!t || t.left <= 0) return void run({ type: 'verify', incident_id: x.id, result: 'false' })
        run({ type: 'verify', incident_id: x.id, result: 'confirmed' })
        if (x.lat == null || (x.radius_m ?? 0) > 300) run({ type: 'correct', incident_id: x.id, change: { lat: t.lat, lng: t.lng } })
        const twin = linked(x.id).find((r) => r.status === 'review' && r.read_by === 'person')
        if (twin) run({ type: 'merge', report_id: twin.id, accept: true })
      })
      for (const a of w.assignments) {
        if (a.status === 'done' || a.status === 'cancelled') continue
        const j = jobs.get(a.id)!, i = w.incidents.find((x) => x.id === a.incident_id)!
        if (j.end == null && m >= j.arrive) {
          const team = w.teams.find((t) => t.id === a.team_id)!, f = findPeople(i as LatLng, truths(i.id), team.capacity, j.arrive), s = toShelter({ kind: team.kind, lat: i.lat!, lng: i.lng! })
          j.got = f.got; j.end = f.got ? f.end + s.min : f.end; if (!f.got) wasted++
          run({ type: 'progress', assignment_id: a.id, status: 'arrived' })
        }
        if (j.end != null && m >= j.end) { run({ type: 'progress', assignment_id: a.id, status: 'done', people_rescued: j.got! }); const after = w.incidents.find((x) => x.id === i.id)!; if (!j.got && after.status === 'open') run({ type: 'verify', incident_id: i.id, result: 'false' })
          // The crew can see who is still there, so a case is closed or kept open by what they saw.
          else if (j.got) { const still = truths(i.id).some((x) => truth.get(x)!.left > 0 && truth.get(x)!.left < truth.get(x)!.people); if (still && after.status === 'rescued') { run({ type: 'reopen', incident_id: i.id }) } } }
      }
      const send = (iid: string, tid: string, sid: string | null, people: number, minutes: number) => { const before = new Set(w.assignments.map((a) => a.id)); if (run({ type: 'approve', incident_id: iid, team_id: tid, shelter_id: sid, people })) { trips++; jobs.set(w.assignments.find((a) => !before.has(a.id))!.id, { arrive: m + minutes }) } }
      if (!w.teams.some((t) => t.status === 'free')) continue
      if (way === 'resqnet') for (const s of makePlan(w, now, router).suggestions) send(s.incident_id, s.team_id, s.shelter_id, s.people, s.minutes)
      else if (way === 'nearest') for (const i of order(w.incidents.filter((i) => (i.status === 'open' || i.status === 'assigned') && i.lat != null && !needsCall(i) && (i.radius_m ?? 0) <= setup.vagueAboveM))) {
        for (let left = peopleLeft(w, i); left > 0;) {
          const best = w.teams.filter((t) => t.status === 'free').map((t) => ({ t, r: router.trip(t, i as LatLng, t.kind, i.water_level) })).filter((x) => x.r.ok).sort((a, b) => (a.r as { minutes: number }).minutes - (b.r as { minutes: number }).minutes)[0]
          if (!best) break
          const n = Math.min(left, best.t.capacity); send(i.id, best.t.id, null, n, (best.r as { minutes: number }).minutes); left -= n
        }
      } else for (const i of order(w.incidents.filter((i) => i.status === 'open' && i.lat != null && ((i.radius_m ?? 0) <= setup.vagueAboveM || called.has(i.id))))) {
        const best = w.teams.filter((t) => t.status === 'free').map((t) => ({ t, r: router.trip(t, i as LatLng, t.kind, i.water_level) })).filter((x) => x.r.ok).sort((a, b) => (a.r as { minutes: number }).minutes - (b.r as { minutes: number }).minutes)[0]
        if (best) send(i.id, best.t.id, null, i.people, (best.r as { minutes: number }).minutes)
      }
    }
  }
  const all = [...truth.values()], end = setup.watchHours * 60, wait = (t: (typeof all)[number]) => (t.doneAt ?? end) - (t.at - T0) / 60e3
  const grave = all.filter(isGraveTruth), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length); void waits
  const weighted = (l: typeof all) => l.reduce((s, t) => s + wait(t) * t.people, 0) / l.reduce((s, t) => s + t.people, 0), sorted = grave.map(wait).sort((a, b) => a - b)
  const by = (min: number) => saved.filter(([at]) => at <= min).reduce((s, [, n]) => s + n, 0)
  return { meanWaitAll: weighted(all), meanWaitGrave: weighted(grave), p90Grave: sorted[Math.floor(sorted.length * 0.9)], graveIn60: mean(grave.map((t) => Number(wait(t) <= 60))) * 100, wasted, trips, never: all.filter((t) => t.left > 0).length, incidents: all.length, people60: by(180), people120: by(360), people: all.reduce((s, t) => s + t.people, 0), busy: (busyMinutes / (teams.length * end)) * 100, perTrip: saved.reduce((s, [, n]) => s + n, 0) / Math.max(1, trips) }
}
const makeNeeds = (w: World, now: string) => makePlan({ ...w, teams: [] }, now).waiting.filter((x) => ['no_place', 'call_first', 'ask_place'].includes(x.why.key)).map((x) => x.incident_id)

/** How well reports are put together, counted over pairs of reports. */
export function duplicates(seed: number, reports = 400, simpleM = 150) {
  const c: Crowd = crowd(seed, reports, iso(0), 'drill', 4)
  let w: World = { ...emptyWorld('drill'), teams: teamsFor(seed), shelters: shelters() }
  for (let k = 0; k < c.reports.length; k += 20) { const part = c.reports.slice(k, k + 20), now = part.at(-1)!.received_at!; w = applyPatch(w, { reports: part, processing_queue: part.map(queueFor) }); w = applyPatch(w, analyse(w, part.map((r) => r.id), now)) }
  const inc = new Map(w.reports.map((r) => [r.id, r.incident_id])), ids = c.reports.map((r) => r.id)
  let tp = 0, fp = 0, fn = 0, asked = 0, askedRight = 0, exact = 0, exactFound = 0
  // The simple rule to compare with: anything closer than `simpleM` metres is the same incident.
  const at = new Map(w.reports.map((r) => [r.id, r])), root = new Map(ids.map((i) => [i, i])), find = (x: string): string => { while (root.get(x) !== x) x = root.get(x)!; return x }
  for (let a = 0; a < ids.length; a++) for (let b = 0; b < a; b++) { const x = at.get(ids[a])!, y = at.get(ids[b])!; if (x.lat != null && y.lat != null && distanceM(x as LatLng, y as LatLng) <= simpleM) root.set(find(ids[a]), find(ids[b])) }
  let stp = 0, sfp = 0, sfn = 0
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    const same = !!c.of.get(ids[a]) && c.of.get(ids[a]) === c.of.get(ids[b]), us = !!inc.get(ids[a]) && inc.get(ids[a]) === inc.get(ids[b])
    if (same && us) tp++; else if (us) fp++; else if (same) fn++
    const s = find(ids[a]) === find(ids[b]); if (same && s) stp++; else if (s) sfp++; else if (same) sfn++
    if (same && [a, b].every((k) => { const r = at.get(ids[k])!; return r.lat != null && (r.radius_m ?? 9999) <= CONFIG.duplicate.vagueRadiusM })) { exact++; if (us) exactFound++ }
  }
  for (const r of w.reports) if (r.status === 'review') { asked++; const other = w.reports.filter((x) => x.incident_id === r.suggested_incident_id).map((x) => c.of.get(x.id)); if (c.of.get(r.id) && other.includes(c.of.get(r.id)!)) askedRight++ }
  return { tp, fp, fn, stp, sfp, sfn, exact, exactFound, asked, askedRight, reports: ids.length, truth: c.truth.length, incidents: w.incidents.filter((i) => i.status !== 'merged').length }
}
export function speed(count: number, seed = 42) {
  const c = crowd(seed, count, iso(0), 'drill', 0.2); let w: World = { ...emptyWorld('drill'), teams: teamsFor(seed), shelters: shelters() }
  const t0 = performance.now(); w = applyPatch(w, { reports: c.reports, processing_queue: c.reports.map(queueFor) })
  for (let k = 0; k < count; k += CONFIG.queue.batch) w = applyPatch(w, analyse(w, c.reports.slice(k, k + CONFIG.queue.batch).map((r) => r.id), iso(15)))
  const read = performance.now() - t0, t1 = performance.now(); makePlan(w, iso(15)); return { readMs: Math.round(read), planMs: Math.round(performance.now() - t1), incidents: w.incidents.length }
}

/**
 * How well the two scores agree with the known answer.
 * Reliability: how often a real incident scores above a false alarm (AUC, 50% = guessing), and who is phoned first.
 * Priority: how many truly severe incidents are named Critical or High, and how many others are too.
 */
export function judge(seed: number, reports = 400) {
  const c: Crowd = crowd(seed, reports, iso(0), 'drill', 4), truth = new Map(c.truth.map((t) => [t.id, t]))
  let w: World = { ...emptyWorld('drill'), teams: teamsFor(seed), shelters: shelters() }
  for (let k = 0; k < c.reports.length; k += 20) { const part = c.reports.slice(k, k + 20), now = part.at(-1)!.received_at!; w = applyPatch(w, { reports: part, processing_queue: part.map(queueFor) }); w = applyPatch(w, analyse(w, part.map((r) => r.id), now)) }
  const o = { wins: 0, pairs: 0, real: 0, realCalled: 0, fake: 0, fakeCalled: 0, grave: 0, graveHigh: 0, rest: 0, restHigh: 0, fakeDoubted: 0, realDoubted: 0 }, real: number[] = [], fake: number[] = []
  for (const i of w.incidents.filter((x) => x.status !== 'merged')) {
    const ts = w.reports.filter((r) => r.incident_id === i.id).map((r) => c.of.get(r.id)).filter(Boolean).map((id) => truth.get(id!)!)
    if (!ts.length) { fake.push(i.reliability); o.fake++; if (needsCall(i)) o.fakeCalled++; if (trust(i) === 'misleading') o.fakeDoubted++; continue }
    real.push(i.reliability); o.real++; if (needsCall(i)) o.realCalled++; if (trust(i) === 'misleading') o.realDoubted++
    const top = ['critical', 'high'].includes(band(i)), grave = ts.some(isGraveTruth)
    if (grave) { o.grave++; if (top) o.graveHigh++ } else { o.rest++; if (top) o.restHigh++ }
  }
  for (const a of real) for (const b of fake) { o.pairs++; o.wins += a > b ? 1 : a === b ? 0.5 : 0 }
  return o
}
