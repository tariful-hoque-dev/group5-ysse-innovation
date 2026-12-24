import { CONFIG } from './config'
import { distanceM, findPlace, inServiceArea, unionAt, unionById } from './geo'
import { newId, textHash } from './id'
import { Router } from './roads'
import { matchScore, needsCall, priority, reliability, severity, sourceKey, DANGER_LABEL, WATER_LABEL, type Match } from './score'
import { banglaDigits, phoneKey, readText, type Details } from './text'
import type { Audit, Danger, Household, Incident, LatLng, Link, Patch, QueueItem, Reason, Report, Table, Water, World } from './types'

const KEY: Partial<Record<Table, string>> = { processing_queue: 'report_id' }
export const keyOf = (t: Table) => KEY[t] ?? 'id'

/** Puts a patch into a world in memory. The database does the same with one transaction. */
export function applyPatch(w: World, p: Patch): World {
  const out = { ...w } as World
  for (const t of Object.keys(p) as Table[]) {
    const k = keyOf(t), rows = p[t] as unknown as Record<string, unknown>[]
    if (!rows?.length) continue
    const fresh = new Map(rows.map((r) => [r[k], r]))
    const old = (w[t] ?? []) as unknown as Record<string, unknown>[]
    const kept = old.map((r) => { const n = fresh.get(r[k]); if (n) fresh.delete(r[k]); return n ?? r });
    (out as Record<string, unknown>)[t] = [...kept, ...fresh.values()]
  }
  return out
}

/** A working copy of a world that remembers what changed. */
export class Draft {
  readonly patch: Patch = {}
  private changed = new Map<Table, Map<string, object>>()
  private index = new Map<Table, Map<string, object>>()
  constructor(readonly w: World, readonly now: string, readonly actor: string) {}
  private table(t: Table) {
    let m = this.index.get(t)
    if (!m) this.index.set(t, (m = new Map(((this.w[t] ?? []) as unknown as Record<string, string>[]).map((r) => [r[keyOf(t)], r]))))
    return m
  }
  all<T extends Table>(t: T): World[T] { return [...this.table(t).values()] as unknown as World[T] }
  get<T extends Table>(t: T, id: string | null | undefined): World[T][number] | undefined {
    return id ? (this.table(t).get(id) as World[T][number] | undefined) : undefined
  }
  put<T extends Table>(t: T, row: World[T][number]) {
    const id = (row as unknown as Record<string, string>)[keyOf(t)]
    this.table(t).set(id, row)
    let c = this.changed.get(t)
    if (!c) this.changed.set(t, (c = new Map()))
    c.set(id, row);
    (this.patch as Record<string, unknown>)[t] = [...c.values()]
  }
  /** Adds one to the version the first time a row changes, so two people cannot overwrite each other. */
  edit<T extends 'incidents' | 'teams' | 'resources' | 'shelters' | 'assignments'>(t: T, id: string, change: Partial<World[T][number]>) {
    const old = this.get(t, id)!
    const first = !this.changed.get(t)?.has(id)
    const row = { ...old, ...change, version: old.version + (first ? 1 : 0) } as World[T][number]
    this.put(t, row)
    return row
  }
  log(action: string, target: string | null, detail: string | null = null) {
    this.put('audit_log', { id: newId(), mode: this.w.mode, at: this.now, actor: this.actor, action, target, detail } as Audit)
  }
}

export const blankReport = (r: Partial<Report> & Pick<Report, 'mode' | 'channel'>): Report => {
  const now = new Date().toISOString()
  return {
    id: newId(), raw_text: '', created_at: now, received_at: now, carried_by: null, sender_name: null, phone: null,
    household_code: null, people: null, children: null, elderly: null, sick: null, water_level: null, danger: null,
    lat: null, lng: null, radius_m: null, loc_source: 'none', union_id: null, place_text: null, status: 'saved',
    incident_id: null, suggested_incident_id: null, match_score: null, read_by: null, flags: [], text_key: null, device_id: null, org_id: null, photo_path: null, user_id: null,
    ...r,
  }
}
/** Ready one minute early: the database compares this with its own clock, and an SOS must not wait because two clocks differ. */
export const queueFor = (r: Report): QueueItem => ({
  report_id: r.id, mode: r.mode, attempts: 0, next_try_at: new Date(Date.parse(r.received_at) - 60000).toISOString(), state: 'waiting', last_error: null, created_at: r.received_at,
  urgent: looksUrgent(r),
})
/** Cheap check, done before the full analysis, so life-threatening reports jump the queue. */
export const looksUrgent = (r: Report) => {
  if (r.danger === 'drowning' || r.danger === 'building' || r.danger === 'medical' || (r.water_level ?? 0) >= 4) return true
  if (!r.raw_text) return false
  const d = readText(r.raw_text)
  return d.danger === 'drowning' || d.danger === 'building' || d.danger === 'medical' || (d.water_level ?? 0) >= 4
}

const SOURCE_ORDER = { home: 0, gps: 1, landmark: 2, union: 3, none: 4 } as const
const CODES: Record<string, string> = { 'Feni Sadar': 'FEN', Parshuram: 'PAR', Fulgazi: 'FUL', Chhagalnaiya: 'CHH', Daganbhuiyan: 'DAG', Sonagazi: 'SON' }

/** Fills the gaps in a report from its text and from the registered household. */
function complete(r: Report, home: Household | undefined, read: Details | null, flags: string[]): Report {
  const n = { ...r, flags: [...r.flags, ...flags.filter((f) => !r.flags.includes(f))] }
  if (read) {
    n.people ??= read.people; n.children ??= read.children; n.elderly ??= read.elderly; n.sick ??= read.sick
    n.water_level ??= read.water_level; n.danger ??= read.danger
  }
  if (home) {
    n.people ??= home.people; n.children ??= home.children; n.elderly ??= home.elderly; n.sick ??= home.sick
  }
  // The phone's own place, or the point that the person has marked on the map. An address made from that point is no second place.
  const gps = n.lat != null && (n.loc_source === 'gps' || (n.loc_source === 'landmark' && (n.radius_m ?? 999) <= 100)) ? { lat: n.lat, lng: n.lng! } : null
  // Our list of place names is for Feni. The same names exist in other districts (Rajapur, Ramnagar), so elsewhere a name in the text says nothing.
  const away = gps ? !inServiceArea(gps) : !!unionById(n.union_id ?? home?.union_id)?.wide
  const place = away ? null : read?.place ?? (n.place_text && !gps ? findPlace(n.place_text) : null)
  const homeAt = home?.lat != null ? { lat: home.lat, lng: home.lng! } : null
  const claim = gps ?? (place && place.source !== 'none' ? place : null)
  if (homeAt && claim && distanceM(homeAt, claim) > 3000 + (gps ? 0 : (place?.radius_m ?? 0))) n.flags.push('location_mismatch')
  else if (gps && place && distanceM(gps, place) > 3000 + place.radius_m) n.flags.push('location_mismatch')
  // The person may have left home. When GPS is clearly somewhere else, even allowing for its error, believe the phone.
  if (homeAt && !(gps && distanceM(homeAt, gps) > CONFIG.homeM + (n.radius_m ?? 60) + (home!.radius_m ?? 60))) {
    n.lat = homeAt.lat; n.lng = homeAt.lng; n.radius_m = home!.radius_m ?? 60; n.loc_source = 'home'
  } else if (gps) n.radius_m ??= 60
  else if (n.lat == null && place) {
    n.lat = place.lat; n.lng = place.lng; n.radius_m = place.radius_m; n.loc_source = place.source; n.place_text ??= place.name || null
  } else if (n.lat == null && (n.union_id || home)) {
    const u = unionById(n.union_id ?? home!.union_id)
    if (u) { n.lat = u.lat; n.lng = u.lng; n.radius_m = u.r; n.loc_source = 'union' }
  }
  if (n.lat != null) n.union_id = unionAt(n as LatLng)?.id ?? n.union_id ?? home?.union_id ?? null
  n.flags = [...new Set(n.flags)]
  return n
}

const worst = (rs: Report[]): Danger => {
  // Start from nothing, not from "other": hunger weighs less than "other" and would never be named.
  let best: Danger | null = null
  for (const r of rs) if (r.danger && (!best || CONFIG.priority.severity[r.danger] > CONFIG.priority.severity[best])) best = r.danger
  return best ?? 'other'
}

export type Ctx = { d: Draft; router: Router; homes: Map<string, Household>; byIncident: Map<string, Report[]> }
export function context(w: World, now: string, actor: string): Ctx {
  const d = new Draft(w, now, actor)
  const byIncident = new Map<string, Report[]>()
  for (const r of w.reports) if (r.incident_id) (byIncident.get(r.incident_id) ?? byIncident.set(r.incident_id, []).get(r.incident_id)!).push(r)
  return { d, router: new Router(w.road_blocks), homes: new Map(w.households.map((h) => [h.code, h])), byIncident }
}

/** Works out an incident again from its reports. Old and new scores are both kept. */
export function recalc(c: Ctx, id: string, why?: { bn: string; en: string }): Incident {
  const { d, router, homes } = c
  const old = d.get('incidents', id)!
  const rs = [...(c.byIncident.get(id) ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const next: Incident = { ...old }
  if (rs.length) {
    // A person who spoke to the family knows more than a guess, and newer beats older.
    const spoken = rs.filter((r) => r.channel === 'call' && r.read_by === 'person').reverse()
    const pick = (k: 'people' | 'children' | 'elderly' | 'sick') => {
      const s = spoken.find((r) => r[k] != null)
      if (s) return s[k]
      const all = rs.map((r) => r[k]).filter((n): n is number => n != null)
      return all.length ? Math.max(...all) : null
    }
    const people = pick('people')
    next.people_known = people != null && people > 0
    next.children = pick('children') ?? 0; next.elderly = pick('elderly') ?? 0; next.sick = pick('sick') ?? 0
    // Three children and two elderly people are at least five. A smaller total would send too small a boat.
    next.people = people && spoken.some((r) => r.people) ? people : Math.max(people || CONFIG.priority.defaultPeople, next.children + next.elderly, next.sick)
    const wl = [...rs].reverse().find((r) => r.water_level != null)
    const saidWater = spoken.find((r) => r.water_level != null)
    next.water_level = (saidWater ?? wl)?.water_level ?? null
    // Two people disagree a lot about the water: plan for the worse one until somebody has checked.
    const each = new Map(rs.filter((r) => r.water_level != null).map((r) => [sourceKey(r), r.water_level!])), seen = [...each.values()]
    if (!saidWater && next.verify !== 'confirmed' && seen.length > 1 && Math.max(...seen) - Math.min(...seen) >= 3) next.water_level = Math.max(...seen) as Water
    const said = spoken.find((r) => r.danger)
    next.danger = said?.danger ?? worst(rs)
    if (next.sick > 0 && CONFIG.priority.severity[next.danger] < CONFIG.priority.severity.medical) next.danger = 'medical'
    const spot = spoken.find((r) => r.lat != null && r.loc_source !== 'union')
      ?? [...rs].filter((r) => r.lat != null).sort((a, b) => SOURCE_ORDER[a.loc_source] - SOURCE_ORDER[b.loc_source] || (a.radius_m ?? 0) - (b.radius_m ?? 0) || b.created_at.localeCompare(a.created_at))[0]
    // An address belongs to its point. One from another report counts only when that report is from the same spot.
    const told = (r: Report) => !!r.place_text && r.lat != null && distanceM(r as LatLng, spot as LatLng) <= 150
    if (spot) Object.assign(next, { lat: spot.lat, lng: spot.lng, radius_m: spot.radius_m, loc_source: spot.loc_source, union_id: spot.union_id, place_text: spot.place_text ?? rs.filter(told).pop()?.place_text ?? null })
    next.report_count = rs.length
    next.first_report_at = rs[0].created_at
    next.last_report_at = rs[rs.length - 1].created_at
    // Only the reports of the last three days are loaded. A case that is older keeps what the earlier ones said.
    if (Date.parse(old.first_report_at) < Date.parse(d.now) - 3 * 864e5 && rs[0].created_at > old.first_report_at) {
      next.first_report_at = old.first_report_at; next.report_count = Math.max(old.report_count, rs.length)
      for (const k of ['people', 'children', 'elderly', 'sick'] as const) if (!spoken.some((r) => r[k] != null)) next[k] = rs.some((r) => r[k]) ? Math.max(old[k], next[k]) : old[k]
      next.people_known ||= old.people_known
    }
  }
  const rel = reliability(next, rs, homes, d.all('water_levels'), d.now)
  next.reliability = rel.value; next.reliability_reasons = rel.reasons; next.source_count = rel.sources
  const p = priority(next, router, d.all('teams'), d.now)
  const changes: { bn: string; en: string }[] = why ? [why] : []
  const first = old.report_count === 0
  if (!first) {
    if (old.water_level !== next.water_level && next.water_level != null)
      changes.push({
        bn: `পানি ${old.water_level == null ? 'অজানা' : WATER_LABEL[old.water_level].bn} থেকে ${WATER_LABEL[next.water_level].bn}`,
        en: `Water ${old.water_level == null ? 'unknown' : WATER_LABEL[old.water_level].en.toLowerCase()} to ${WATER_LABEL[next.water_level].en.toLowerCase()}`,
      })
    if (old.danger !== next.danger) changes.push({ bn: `বিপদ এখন: ${DANGER_LABEL[next.danger].bn}`, en: `Danger is now: ${DANGER_LABEL[next.danger].en.toLowerCase()}` })
    if (old.people !== next.people) changes.push({ bn: `মানুষ ${banglaDigits(old.people)} থেকে ${banglaDigits(next.people)}`, en: `People ${old.people} to ${next.people}` })
    if (old.source_count !== next.source_count) changes.push({ bn: `আলাদা উৎস ${banglaDigits(next.source_count)}টি`, en: `${next.source_count} separate sources` })
    if (old.verify !== next.verify && next.verify === 'confirmed') changes.push({ bn: 'কন্ট্রোল রুম নিশ্চিত করেছে', en: 'Confirmed by the control room' })
  }
  if (!first && Math.abs(p.value - old.priority) >= 2) {
    next.previous_priority = old.priority
    if (!changes.length) changes.push(old.reliability !== next.reliability ? { bn: 'নির্ভরযোগ্যতা বদলেছে', en: 'Reliability changed' } : { bn: 'অপেক্ষার বা যাওয়ার সময় বদলেছে', en: 'Waiting or travel time changed' })
  }
  if (changes.length) next.priority_change = JSON.stringify({ bn: changes.map((x) => x.bn).join('; '), en: changes.map((x) => x.en).join('; ') })
  next.priority = p.value; next.priority_raw = p.raw; next.priority_reasons = p.reasons
  return d.edit('incidents', id, next)
}

function openIncident(c: Ctx, r: Report): Incident {
  const { d } = c
  const u = unionById(r.union_id)
  const inc: Incident = {
    id: newId(), mode: d.w.mode, code: `${CODES[u?.upazila ?? ''] ?? (u?.wide ? u.en.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() : 'FNI')}-${String(d.all('incidents').length + 1).padStart(3, '0')}`,
    disaster_type: 'flood', status: 'open', lat: null, lng: null, radius_m: null, loc_source: 'none', union_id: r.union_id, place_text: r.place_text,
    people: CONFIG.priority.defaultPeople, people_known: false, children: 0, elderly: 0, sick: 0, water_level: null, danger: r.danger ?? 'other',
    reliability: 0, reliability_reasons: [], verify: 'none', verified_by: null, verified_at: null, priority: 0, priority_raw: 0, priority_reasons: [],
    previous_priority: null, priority_change: null, report_count: 0, source_count: 0, rescued_count: 0,
    first_report_at: r.created_at, last_report_at: r.created_at, closed_at: null, merged_into: null, version: 0,
  }
  d.put('incidents', inc)
  return inc
}

export function attach(c: Ctx, r: Report, inc: Incident, score: number | null, extra: Partial<Report> = {}): Incident {
  const { d } = c
  const link: Link = { id: newId(), mode: d.w.mode, incident_id: inc.id, report_id: r.id, score, linked_by: d.actor, linked_at: d.now, removed_at: null, removed_by: null }
  d.put('incident_reports', link)
  const row: Report = { ...r, status: 'linked', incident_id: inc.id, match_score: score, ...extra }
  d.put('reports', row)
  const list = (c.byIncident.get(inc.id) ?? []).filter((x) => x.id !== r.id)
  c.byIncident.set(inc.id, [...list, row])
  return recalc(c, inc.id)
}
export function attachNew(c: Ctx, r: Report, extra: Partial<Report> = {}) {
  return attach(c, r, openIncident(c, r), null, extra)
}
/** Takes a report off an incident. The report and the old link are kept. */
export function detach(c: Ctx, r: Report) {
  const { d } = c
  const link = d.all('incident_reports').find((l) => l.report_id === r.id && !l.removed_at)
  if (link) d.put('incident_reports', { ...link, removed_at: d.now, removed_by: d.actor })
  if (r.incident_id) c.byIncident.set(r.incident_id, (c.byIncident.get(r.incident_id) ?? []).filter((x) => x.id !== r.id))
}

export type ReadResult = { id: string; details: Details; by: 'gemini' | 'rules' }

/**
 * Turns saved reports into incidents. Pure: it reads a world and returns only changes,
 * so the server, the Drill in a browser and the tests all run exactly this code.
 */
export function analyse(w: World, ids: string[], now: string, reads: ReadResult[] = []): Patch {
  const c = context(w, now, 'ResQNet')
  const { d, homes } = c
  const given = new Map(reads.map((r) => [r.id, r]))
  const seen = new Map<string, Report[]>()
  for (const r of w.reports) if (r.text_key) (seen.get(r.text_key) ?? seen.set(r.text_key, []).get(r.text_key)!).push(r)
  for (const id of ids) {
    const saved = d.get('reports', id), q = d.get('processing_queue', id)
    if (!saved || saved.status !== 'saved') { if (q && q.state === 'waiting') d.put('processing_queue', { ...q, state: 'done' }); continue }
    const home = saved.household_code ? homes.get(saved.household_code) : undefined
    const read = given.get(id) ?? (saved.raw_text ? { id, details: readText(saved.raw_text), by: 'rules' as const } : null)
    const flags: string[] = []
    const key = saved.raw_text.length >= 30 && saved.channel !== 'sms' ? textHash(saved.raw_text.toLowerCase().replace(/\s+/g, ' ').trim()) : null
    if (key && (seen.get(key) ?? []).some((o) => o.id !== id && (phoneKey(o.phone) ?? o.device_id ?? o.id) !== (phoneKey(saved.phone) ?? saved.device_id ?? id))) flags.push('copied')
    const r: Report = { ...complete(saved, home, read?.details ?? null, flags), text_key: key, read_by: saved.read_by ?? read?.by ?? 'form' }
    if (key) (seen.get(key) ?? seen.set(key, []).get(key)!).push(r)
    if (q) d.put('processing_queue', { ...q, state: 'done', attempts: q.attempts + 1, last_error: null })

    // No place at all: keep it, and let a person ask where they are.
    if (r.lat == null && !r.danger) { d.put('reports', { ...r, status: 'person' }); continue }

    let best: { inc: Incident; m: Match } | null = null, second = 0
    for (const inc of d.all('incidents')) {
      if (inc.status === 'merged' || inc.status === 'false' || inc.status === 'rescued') continue
      const near = r.lat == null || inc.lat == null || distanceM(r as LatLng, inc as LatLng) <= CONFIG.duplicate.maxDistanceM + (r.radius_m ?? 0) + ((inc.radius_m ?? 0) > CONFIG.duplicate.wideM ? inc.radius_m! : 0)
      const recent = Math.abs(Date.parse(r.created_at) - Date.parse(inc.last_report_at)) <= CONFIG.duplicate.maxHours * 3600e3
      const list = c.byIncident.get(inc.id) ?? []
      const sameHome = !!r.household_code && list.some((x) => x.household_code === r.household_code)
      if (!sameHome && (!near || !recent)) continue
      const m = matchScore(r, inc, list)
      if (!best || m.score > best.m.score) { second = best?.m.score ?? 0; best = { inc, m } } else if (m.score > second) second = m.score
    }
    if (best && best.m.score >= CONFIG.duplicate.linkAt) attach(c, r, best.inc, best.m.score)
    else {
      // With a vague place several cases may fit equally well. Asking "is it this one?" would only be
      // a guess, so then the caller is asked for the place instead.
      const guess = best?.m.vague && best.m.score - second < CONFIG.duplicate.clearLead
      const maybe = best && !guess && best.m.score >= CONFIG.duplicate.reviewAt ? best : null
      // A possible duplicate still becomes its own incident, so nobody waits for the review.
      attachNew(c, r, maybe ? { status: 'review', suggested_incident_id: maybe.inc.id, match_score: maybe.m.score } : {})
    }
  }
  return d.patch
}

/** Refreshes scores that changed only because time passed, a road closed or a team moved. */
export function refresh(c: Ctx, why?: { bn: string; en: string }) {
  for (const i of c.d.all('incidents')) if (i.status === 'open' || i.status === 'assigned') {
    const p = priority(i, c.router, c.d.all('teams'), c.d.now)
    if (Math.abs(p.value - i.priority) < 3) continue
    c.d.edit('incidents', i.id, {
      previous_priority: i.priority, priority: p.value, priority_raw: p.raw, priority_reasons: p.reasons,
      ...(why ? { priority_change: JSON.stringify(why) } : {}),
    })
  }
}
export { needsCall }
export const isGrave = (i: Incident) => severity(i) >= 8
export type { Reason, Water }
