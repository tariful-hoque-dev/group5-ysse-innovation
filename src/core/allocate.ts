import { CONFIG } from './config'
import { distanceM } from './geo'
import { isGrave, needsCall } from './pipeline'
import { Router, type Trip } from './roads'
import { rawPriority } from './score'
import { banglaDigits as bd } from './text'
import type { Assignment, Incident, LatLng, Reason, Shelter, Team, World } from './types'

export type Plan = {
  suggestions: Suggestion[]
  waiting: Waiting[]
  moves: Move[]
}
export type Suggestion = {
  incident_id: string; team_id: string; shelter_id: string | null
  people: number; minutes: number; distance_m: number; route: [number, number][]
  value: number; medkit: boolean; reasons: Reason[]; warnings: Reason[]
}
export type Waiting = { incident_id: string; why: Reason }
export type Move = { assignment_id: string; team_id: string; from: string; to: string; gain: number; minutes: number; reason: Reason }

export const isActive = (a: Assignment) => a.status === 'approved' || a.status === 'on_way' || a.status === 'arrived' || a.status === 'blocked'
export const medkits = (w: World, team: string) =>
  w.resources.filter((r) => r.kind === 'medkit' && r.team_id === team).reduce((s, r) => s + r.qty, 0)
export const freePlaces = (s: Shelter) => (s.status === 'open' ? Math.max(0, s.capacity - s.occupied - s.reserved) : 0)
export const peopleLeft = (w: World, i: Incident) =>
  Math.max(0, i.people - i.rescued_count - w.assignments.filter((a) => a.incident_id === i.id && isActive(a)).reduce((s, a) => s + a.people_planned, 0))
const needsMedic = (i: Incident) => i.sick > 0 || i.danger === 'medical'

/** Best total pairing of teams and incidents (Hungarian method). Rows must not outnumber columns. */
export function bestPairs(value: number[][]): number[] {
  const n = value.length, m = value[0]?.length ?? 0
  if (!n || !m) return []
  const INF = 1e18, u = Array(n + 1).fill(0), v = Array(m + 1).fill(0), p = Array(m + 1).fill(0), way = Array(m + 1).fill(0)
  for (let i = 1; i <= n; i++) {
    p[0] = i
    let j0 = 0
    const minv = Array(m + 1).fill(INF), used = Array(m + 1).fill(false)
    do {
      used[j0] = true
      const i0 = p[j0]
      let delta = INF, j1 = 0
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = -value[i0 - 1][j - 1] - u[i0] - v[j]
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0 }
        if (minv[j] < delta) { delta = minv[j]; j1 = j }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta } else minv[j] -= delta
      j0 = j1
    } while (p[j0] !== 0)
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1 } while (j0)
  }
  const out = Array(n).fill(-1)
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1
  return out
}

const WHY = {
  too_deep: { bn: 'পানি এই গাড়ির জন্য বেশি গভীর', en: 'The water is too deep for it' },
  too_shallow: { bn: 'নৌকা চলার মতো পানি নেই', en: 'Not enough water for a boat' },
  no_road: { bn: 'কাছে গাড়ির রাস্তা নেই', en: 'No road close enough' },
  blocked: { bn: 'রাস্তা বন্ধ', en: 'The road is blocked' },
  too_far: { bn: 'সব দল অনেক দূরে', en: 'Every team is too far away' },
} as const

export function pickShelter(w: World, from: LatLng, people: number, medical: boolean, taken: Map<string, number> = new Map()) {
  return w.shelters
    .map((s) => ({ s, free: freePlaces(s) - (taken.get(s.id) ?? 0), far: distanceM(s, from), d: distanceM(s, from) - (medical && s.has_medical ? 6000 : 0) }))
    .filter((x) => x.free >= people && x.far <= CONFIG.team.maxReachM)
    .sort((a, b) => a.d - b.d)[0]?.s ?? null
}

/** What one team is worth to one incident. */
export function pairValue(w: World, i: Incident, left: number, t: Team, trip: Extract<Trip, { ok: true }>, now: string, kits: number) {
  const carried = Math.min(left, t.capacity)
  let v = rawPriority(i, trip.minutes, now, carried)
  if (needsMedic(i) && !(t.can_treat && kits > 0)) v *= CONFIG.allocation.noMedkit
  // Do not spend a large boat on two people when a small one is free.
  v *= 1 - 0.08 * Math.min(1, Math.max(0, t.capacity - left) / 12)
  return v
}

/** Suggests who should go where. A person approves every line. */
export function makePlan(w: World, now: string, router = new Router(w.road_blocks)): Plan {
  const plan: Plan = { suggestions: [], waiting: [], moves: [] }
  const wait = (i: Incident, key: string, bn: string, en: string) => plan.waiting.push({ incident_id: i.id, why: { key, bn, en } })
  const left = new Map<string, number>()
  // A crew that said no is not asked about the same case again for an hour.
  const saidNo = new Set(w.assignments.filter((a) => a.status === 'cancelled' && a.note?.startsWith('declined') && Date.parse(now) - Date.parse(a.updated_at) < 3600e3).map((a) => a.team_id + a.incident_id))
  const ready: Incident[] = []
  for (const i of w.incidents) {
    if (i.status !== 'open' && i.status !== 'assigned') continue
    const n = peopleLeft(w, i)
    if (n <= 0) continue
    if (i.lat == null) wait(i, 'no_place', 'জায়গা জানা নেই, আগে ফোন করুন', 'Location unknown, call first')
    else if (needsCall(i)) wait(i, 'call_first', 'আগে ফোন করে নিশ্চিত হোন', 'Call to verify first')
    else if ((i.radius_m ?? 0) > CONFIG.allocation.askLocationAboveM) wait(i, 'ask_place', 'জায়গা অস্পষ্ট, একটি প্রশ্ন করুন', 'Location is vague, ask one question')
    else { left.set(i.id, n); ready.push(i) }
  }
  const free = w.teams.filter((t) => t.status === 'free')
  const kits = new Map(w.teams.map((t) => [t.id, medkits(w, t.id)]))
  const taken = new Map<string, number>()
  const trips = new Map<string, Trip>()
  const trip = (t: Team, i: Incident) => {
    const k = t.id + i.id
    let r = trips.get(k)
    if (!r) trips.set(k, (r = router.trip(t, i as LatLng, t.kind, i.water_level)))
    return r
  }
  let pool = [...free]
  while (pool.length) {
    const open = ready.filter((i) => left.get(i.id)! > 0).sort((a, b) => b.priority_raw - a.priority_raw).slice(0, 60)
    if (!open.length) break
    const cols = Math.max(open.length, pool.length)
    const value = pool.map((t) => Array.from({ length: cols }, (_, j) => {
      const i = open[j]
      if (!i || saidNo.has(t.id + i.id)) return 0
      const r = trip(t, i)
      return r.ok ? pairValue(w, i, left.get(i.id)!, t, r, now, kits.get(t.id)!) : 0
    }))
    const pairs = bestPairs(value)
    const round = pool
    let used = 0
    pairs.forEach((j, k) => {
      const i = open[j], t = round[k]
      if (!i || value[k][j] <= 0) return
      const r = trip(t, i)
      if (!r.ok) return
      used++
      const people = Math.min(left.get(i.id)!, t.capacity)
      const medic = needsMedic(i), kit = medic && t.can_treat && kits.get(t.id)! > 0
      const shelter = pickShelter(w, i as LatLng, people, medic, taken)
      if (shelter) taken.set(shelter.id, (taken.get(shelter.id) ?? 0) + people)
      const reasons: Reason[] = [
        { key: 'time', points: Math.round(r.minutes), bn: `প্রায় ${bd(Math.round(r.minutes))} মিনিটে পৌঁছাবে`, en: `Arrives in about ${Math.round(r.minutes)} minutes` },
        { key: 'space', bn: `${bd(t.capacity)} জনের জায়গা, দরকার ${bd(left.get(i.id)!)} জনের`, en: `Room for ${t.capacity}, needed for ${left.get(i.id)}` },
      ]
      if (kit) reasons.push({ key: 'kit', bn: 'চিকিৎসা সামগ্রী সাথে আছে', en: 'Carries medical supplies' })
      if (r.detour) reasons.push({ key: 'detour', bn: 'বন্ধ পথ এড়িয়ে ঘুরে যাবে', en: 'Goes around a blocked waterway' })
      // When a closer team stays behind, say why, so nobody has to guess.
      const closer = free.filter((x) => x.id !== t.id && !saidNo.has(x.id + i.id)).map((x) => ({ x, r: trip(x, i) })).filter((y) => y.r.ok && y.r.minutes < r.minutes - 1).sort((a, b) => (a.r as { minutes: number }).minutes - (b.r as { minutes: number }).minutes)[0]
      if (closer) {
        const m = Math.round((closer.r as { minutes: number }).minutes), busy = plan.suggestions.some((s) => s.team_id === closer.x.id) || pairs.some((jj, kk) => round[kk].id === closer.x.id && open[jj] && value[kk][jj] > 0)
        const why = kit && !(closer.x.can_treat && kits.get(closer.x.id)! > 0) ? { bn: 'তার কাছে চিকিৎসা সামগ্রী নেই', en: 'it has no medical supplies' }
          : closer.x.capacity < people ? { bn: `তার জায়গা মাত্র ${bd(closer.x.capacity)} জনের`, en: `it has room for only ${closer.x.capacity}` }
            : busy ? { bn: 'তাকে আরেক ঘটনায় বেশি দরকার', en: 'it is needed more at another case' } : { bn: 'সব মিলিয়ে এই ভাগে বেশি উপকার', en: 'this split helps more people in total' }
        reasons.push({ key: 'closer', bn: `${closer.x.name} আরও কাছে (${bd(m)} মিনিট), কিন্তু ${why.bn}`, en: `${closer.x.name} is closer (${m} min), but ${why.en}` })
      }
      const warnings: Reason[] = []
      if (medic && !kit) warnings.push({ key: 'no_kit', bn: 'রোগী আছে, কিন্তু ওষুধসহ কোনো দল খালি নেই', en: 'Someone is sick, but no free team has medical supplies' })
      if (!shelter) warnings.push({ key: 'no_shelter', bn: 'কাছের কোনো আশ্রয়কেন্দ্রে এতজনের জায়গা নেই', en: 'No shelter nearby has enough free places' })
      if (r.guess) warnings.push({ key: 'guess', bn: 'এখানকার রাস্তার ম্যাপ আমাদের নেই, তাই সময় আন্দাজে', en: 'We have no road map here, so the time is only an estimate' })
      if (people < left.get(i.id)!) warnings.push({ key: 'two_trips', bn: `আরও ${bd(left.get(i.id)! - people)} জনের জন্য আরেকটি দল লাগবে`, en: `Another team is needed for ${left.get(i.id)! - people} more` })
      if (i.verify === 'no_answer') warnings.push({ key: 'no_answer', bn: 'ফোনে পাওয়া যায়নি, তবু ঝুঁকি আছে', en: 'Nobody answered the call, but the risk remains' })
      plan.suggestions.push({
        incident_id: i.id, team_id: t.id, shelter_id: shelter?.id ?? null, people, minutes: Math.round(r.minutes),
        distance_m: r.distance_m, route: r.route, value: value[k][j], medkit: kit, reasons, warnings,
      })
      left.set(i.id, left.get(i.id)! - people)
      if (kit) kits.set(t.id, kits.get(t.id)! - 1)
      pool = pool.filter((x) => x.id !== t.id)
    })
    if (!used) break
  }
  plan.suggestions.sort((a, b) => b.value - a.value)
  const online = w.teams.filter((t) => t.status !== 'offline')
  for (const i of ready) {
    if (left.get(i.id)! <= 0) continue
    if (plan.suggestions.some((s) => s.incident_id === i.id)) continue
    const all = online.map((t) => trip(t, i))
    if (!online.length) wait(i, 'no_team', 'কোনো দল চালু নেই', 'No team is on duty')
    else if (!all.some((r) => r.ok)) {
      const bad = all.find((r): r is Extract<Trip, { ok: false }> => !r.ok && r.why === 'blocked') ?? (all[0] as Extract<Trip, { ok: false }>)
      wait(i, 'cannot_reach', `কোনো দল পৌঁছাতে পারবে না: ${WHY[bad.why].bn}`, `No team can reach it: ${WHY[bad.why].en.toLowerCase()}`)
    } else if (free.some((t) => trip(t, i).ok)) wait(i, 'needed_more', 'খালি দলগুলো আরও জরুরি কাজে দরকার। চাইলে নিজে দল বাছুন', 'The free teams are needed more elsewhere. You can still choose one yourself')
    else wait(i, 'all_busy', 'সব উপযুক্ত দল ব্যস্ত', 'Every suitable team is busy')
  }

  for (const a of w.assignments) {
    if (a.status !== 'approved' && a.status !== 'on_way') continue
    const t = w.teams.find((x) => x.id === a.team_id), cur = w.incidents.find((x) => x.id === a.incident_id)
    if (!t || !cur || cur.lat == null) continue
    const here = trip(t, cur)
    const now0 = here.ok ? pairValue(w, cur, a.people_planned, t, here, now, medkits(w, t.id) + a.medkits_reserved) : 0
    let best: { i: Incident; v: number; m: number } | null = null
    for (const i of ready) {
      if (i.id === cur.id || saidNo.has(t.id + i.id) || left.get(i.id)! <= 0 || plan.suggestions.some((s) => s.incident_id === i.id)) continue
      const r = trip(t, i)
      if (!r.ok) continue
      const v = pairValue(w, i, left.get(i.id)!, t, r, now, medkits(w, t.id) + a.medkits_reserved)
      if (!best || v > best.v) best = { i, v, m: r.minutes }
    }
    if (best && best.v > now0 * CONFIG.allocation.moveOnlyIfBetterBy) {
      const gain = now0 > 0 ? best.v / now0 : 99
      const times = gain > 20 ? null : gain.toFixed(1)
      plan.moves.push({
        assignment_id: a.id, team_id: t.id, from: cur.id, to: best.i.id, gain, minutes: Math.round(best.m),
        reason: {
          key: 'move',
          bn: times ? `${best.i.code}-এ গেলে উপকার প্রায় ${bd(times)} গুণ বেশি` : `${cur.code}-এ আর পৌঁছানো যাচ্ছে না`,
          en: times ? `Going to ${best.i.code} would help about ${times} times more` : `${cur.code} can no longer be reached`,
        },
      })
    }
  }
  plan.moves.sort((a, b) => b.gain - a.gain)
  return plan
}
export { isGrave, needsCall }
