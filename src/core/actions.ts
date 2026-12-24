import { CONFIG } from './config'
import { areaAt } from './districts'
import { distanceM, unionById } from './geo'
import { newId } from './id'
import { isActive, makePlan, medkits, pickShelter } from './allocate'
import { applyPatch, attach, attachNew, blankReport, context, detach, queueFor, recalc, refresh, type Ctx } from './pipeline'
import { Router } from './roads'
import { readSilence } from './silence'
import { matchScore } from './score'
import { smsId } from './smstrail'
import { phoneKey, readSms } from './text'
import type { Assignment, Checkin, FloodMark, Household, Incident, LatLng, Offer, Organization, Patch, PublicAlert, Report, Resource, RoadBlock, Shelter, Sms, Team, Water, WaterLevel, World } from './types'

/** A citizen has an account but no right to decide anything. A volunteer who waits for approval is a citizen. */
export type Role = 'admin' | 'operator' | 'responder' | 'volunteer' | 'citizen'
export type Actor = { name: string; role: Role; team_id: string | null }
type Row<T> = Partial<T> & { id?: string }
export type Action =
  | { type: 'approve'; incident_id: string; team_id: string; shelter_id: string | null; people: number }
  | { type: 'move_team'; assignment_id: string; incident_id: string }
  | { type: 'progress'; assignment_id: string; status: 'on_way' | 'arrived' | 'done' | 'cancelled'; people_rescued?: number; note?: string }
  | { type: 'accept'; assignment_id: string }
  | { type: 'decline'; assignment_id: string; reason: DeclineReason }
  | { type: 'duty'; team_id: string; on: boolean }
  | { type: 'offer'; incident_id: string; team_id: string }
  | { type: 'take'; incident_id: string; team_id: string }
  | { type: 'share'; team_id: string; on: boolean }
  | { type: 'flood'; row: Row<FloodMark> }
  | { type: 'end_flood'; mark_id: string }
  | { type: 'issue'; resource_id: string; team_id: string; qty: number }
  | { type: 'org'; row: Row<Organization> }
  | { type: 'alert'; level: PublicAlert['level']; bn: string; en: string | null; union_ids: string[]; hours: number; source: string | null; title_bn?: string | null; title_en?: string | null; verified?: boolean; source_url?: string | null; steps_bn?: string | null; steps_en?: string | null }
  | { type: 'end_alert'; alert_id: string }
  | { type: 'here'; team_id: string; lat: number; lng: number }
  | { type: 'road_blocked'; block_id?: string; assignment_id: string; lat: number; lng: number; affects: RoadBlock['affects']; label?: string }
  | { type: 'verify'; incident_id: string; result: 'confirmed' | 'no_answer' | 'disputed' | 'false'; note?: string }
  | { type: 'correct'; incident_id: string; change: Partial<Pick<Report, 'people' | 'children' | 'elderly' | 'sick' | 'water_level' | 'danger' | 'lat' | 'lng' | 'radius_m' | 'place_text'>> }
  | { type: 'merge'; report_id: string; accept: boolean }
  | { type: 'unlink'; report_id: string }
  | { type: 'reopen'; incident_id: string }
  | { type: 'block'; lat: number; lng: number; radius_m: number; affects: RoadBlock['affects']; label: string }
  | { type: 'clear_block'; block_id: string }
  | { type: 'team'; row: Row<Team> }
  | { type: 'resource'; row: Row<Resource> }
  | { type: 'shelter'; row: Row<Shelter> }
  | { type: 'water'; station: string; lat: number; lng: number; level_m: number; danger_m: number; measured_at: string; source_url: string | null }
  | { type: 'report'; report: Partial<Report> & { channel: Report['channel'] } }
  | { type: 'paste_sms'; sender: string; body: string }
  | { type: 'sms_place'; sms_id: string; union_id: string; people: number | null }
  | { type: 'sms_reply'; sms_id: string; state: 'sent' | 'failed' }
  | { type: 'person_report'; report_id: string; union_id?: string; lat?: number; lng?: number; reject?: boolean }
  | { type: 'ask_round'; union_ids: string[] }
  | { type: 'step'; checkin_id: string; step: number; note?: string }

export const DECLINE = { broken: { bn: 'নৌকা বা গাড়ি নষ্ট', en: 'Boat or vehicle is broken' }, crew: { bn: 'লোক কম বা অসুস্থ', en: 'Not enough crew, or somebody is ill' }, unsafe: { bn: 'যাওয়া নিরাপদ নয়', en: 'It is not safe to go' }, other_job: { bn: 'আরেকটি উদ্ধারে আছি', en: 'We are on another rescue' } } as const
export type DeclineReason = keyof typeof DECLINE
export class Refused extends Error {
  constructor(readonly bn: string, readonly en: string) { super(en) }
}
const no = (bn: string, en: string): never => { throw new Refused(bn, en) }

const FIELD: Action['type'][] = ['progress', 'road_blocked', 'block', 'here', 'accept', 'decline', 'duty', 'offer', 'take', 'share']
export function allowed(a: Action, who: Actor): boolean {
  if (who.role === 'admin') return true
  // Only an admin decides which organisation is trusted.
  if (who.role === 'operator') return a.type !== 'org'
  if (who.role === 'responder') return FIELD.includes(a.type) || a.type === 'report'
  return who.role === 'volunteer' && (a.type === 'report' || a.type === 'step')
}

function release(c: Ctx, a: Assignment, back = true) {
  const { d } = c
  const t = d.get('teams', a.team_id)
  if (t) d.edit('teams', t.id, { status: t.status === 'offline' ? 'offline' : 'free' })
  const s = d.get('shelters', a.shelter_id)
  if (s && back) d.edit('shelters', s.id, { reserved: Math.max(0, s.reserved - a.people_planned) })
  if (back && a.medkits_reserved) {
    const r = d.all('resources').find((r) => r.kind === 'medkit' && r.team_id === a.team_id)
    if (r) d.edit('resources', r.id, { qty: r.qty + a.medkits_reserved, status: 'ready' })
  }
}
const reopenIfNeeded = (c: Ctx, id: string) => {
  const i = c.d.get('incidents', id)
  if (i && i.status === 'assigned' && !c.d.all('assignments').some((a) => a.incident_id === id && isActive(a))) c.d.edit('incidents', id, { status: 'open' })
}

function send(c: Ctx, inc: Incident, team: Team, shelterId: string | null, people: number) {
  const { d, router } = c
  const trip = router.trip(team, inc as LatLng, team.kind, inc.water_level)
  if (!trip.ok && trip.why === 'too_far') return no('এই দল অনেক দূরে। কাছের দল যোগ করুন বা ৯৯৯-এ জানান', 'This team is too far away. Add a team nearby or tell 999')
  if (!trip.ok) return no('এই দল সেখানে পৌঁছাতে পারবে না', 'This team cannot reach that place')
  const planned = Math.max(1, Math.min(people, team.capacity))
  let shelter = d.get('shelters', shelterId) ?? null
  if (shelter && (shelter.status !== 'open' || shelter.capacity - shelter.occupied - shelter.reserved < planned))
    no('আশ্রয়কেন্দ্রে এখন আর এত জায়গা নেই', 'That shelter no longer has enough free places')
  const world = { ...d.w, resources: d.all('resources') }
  const medic = inc.sick > 0 || inc.danger === 'medical'
  const kit = medic && team.can_treat && medkits(world, team.id) > 0 ? 1 : 0
  if (kit) {
    const r = d.all('resources').find((r) => r.kind === 'medkit' && r.team_id === team.id && r.qty > 0)!
    d.edit('resources', r.id, { qty: r.qty - 1, status: r.qty - 1 > 0 ? 'ready' : 'out' })
  }
  if (shelter) shelter = d.edit('shelters', shelter.id, { reserved: shelter.reserved + planned }) as Shelter
  d.edit('teams', team.id, { status: 'busy' })
  d.edit('incidents', inc.id, { status: 'assigned' })
  const a: Assignment = {
    id: newId(), mode: d.w.mode, incident_id: inc.id, team_id: team.id, shelter_id: shelter?.id ?? null, people_planned: planned, people_rescued: null,
    status: 'approved', minutes: Math.round(trip.minutes), distance_m: trip.distance_m, route: trip.route, medkits_reserved: kit,
    reasons: inc.priority_reasons, approved_by: d.actor, approved_at: d.now, updated_at: d.now, note: null, version: 1, accepted_at: null,
  }
  d.put('assignments', a)
  for (const o of d.all('offers')) if (o.state === 'open' && (o.team_id === team.id || o.incident_id === inc.id)) d.put('offers', { ...o, state: o.team_id === team.id && o.incident_id === inc.id ? 'used' : 'gone' })
  return a
}

/** Every staff decision goes through here, in Live, in Drill and in the tests. */
export function act(w: World, a: Action, who: Actor, now: string): Patch {
  if (!allowed(a, who)) no('এই কাজের অনুমতি আপনার নেই', 'Your role does not allow this')
  const c = context(w, now, who.name)
  const { d } = c
  const incident = (id: string) => d.get('incidents', id) ?? no('ঘটনাটি পাওয়া যায়নি', 'Incident not found')
  const stillOpen = (i: Incident) => { if (i.status !== 'open' && i.status !== 'assigned') no('এই ঘটনা আগেই বন্ধ হয়েছে', 'This incident is already closed') }
  /** A crew that offered to go does not wait for a case that is over. */
  const endOffers = (id: string) => { for (const o of d.all('offers')) if (o.incident_id === id && o.state === 'open') d.put('offers', { ...o, state: 'gone' }) }
  const job = (id: string) => {
    const x = d.get('assignments', id) ?? no('কাজটি পাওয়া যায়নি', 'Task not found')
    if (who.role === 'responder' && x.team_id !== who.team_id) no('এটি অন্য দলের কাজ', 'This task belongs to another team')
    return x
  }
  switch (a.type) {
    case 'approve': {
      const i = incident(a.incident_id), t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found')
      stillOpen(i)
      if (i.lat == null) no('আগে জায়গাটি জেনে নিন', 'Find out the place first')
      if (t.status !== 'free') no('দলটি আর খালি নেই', 'That team is no longer free')
      send(c, i, t, a.shelter_id, a.people)
      d.log('approve', i.code, `${t.name}, ${a.people}`)
      break
    }
    case 'move_team': {
      const old = job(a.assignment_id), to = incident(a.incident_id), from = incident(old.incident_id)
      if (old.status !== 'approved' && old.status !== 'on_way') no('এই দলকে এখন সরানো যাবে না', 'This team cannot be moved now')
      stillOpen(to)
      if (to.id === from.id) no('দলটি এই ঘটনাতেই আছে', 'The team is already on this case')
      if (to.lat == null) no('আগে জায়গাটি জেনে নিন', 'Find out the place first')
      release(c, old)
      d.edit('assignments', old.id, { status: 'cancelled', updated_at: now, note: `→ ${to.code}` })
      reopenIfNeeded(c, old.incident_id)
      const t = d.get('teams', old.team_id)!, left = Math.max(1, to.people - to.rescued_count)
      send(c, to, t, pickShelter({ ...w, shelters: d.all('shelters') }, to as LatLng, Math.min(left, t.capacity), to.sick > 0)?.id ?? null, left)
      d.log('move_team', to.code, `${t.name}: ${from.code} → ${to.code}`)
      break
    }
    case 'progress': {
      const x = job(a.assignment_id), i = incident(x.incident_id)
      // An offline phone may send the same update twice. The second one changes nothing.
      if (x.status === a.status || (a.status === 'on_way' && x.status === 'arrived') || (x.status === 'done' && a.status !== 'cancelled')) return {}
      if (x.status === 'done' || x.status === 'cancelled') no('এই কাজ আগেই শেষ হয়েছে', 'This task is already finished')
      if (a.status === 'done') {
        const n = Math.max(0, Math.min(a.people_rescued ?? x.people_planned, 200))
        const t = d.get('teams', x.team_id), s = d.get('shelters', x.shelter_id)
        if (s) d.edit('shelters', s.id, { reserved: Math.max(0, s.reserved - x.people_planned), occupied: Math.min(s.capacity, s.occupied + n) })
        if (t) d.edit('teams', t.id, { status: 'free', ...(s ? { lat: s.lat, lng: s.lng } : i.lat != null ? { lat: i.lat, lng: i.lng! } : {}) })
        d.edit('assignments', x.id, { status: 'done', people_rescued: n, updated_at: now, note: a.note ?? null })
        const total = i.rescued_count + n
        const all = total >= i.people || (n > 0 && !i.people_known)
        d.edit('incidents', i.id, { rescued_count: total, ...(all ? { status: 'rescued' as const, closed_at: now } : {}) })
        if (all) endOffers(i.id); else reopenIfNeeded(c, i.id)
        d.log('rescued', i.code, `${n} / ${i.people}`)
      } else if (a.status === 'cancelled') {
        release(c, x)
        d.edit('assignments', x.id, { status: 'cancelled', updated_at: now, note: a.note ?? null })
        reopenIfNeeded(c, i.id)
        d.log('cancelled', i.code, a.note ?? null)
      } else {
        const t = d.get('teams', x.team_id)
        d.edit('assignments', x.id, { status: a.status, updated_at: now, accepted_at: x.accepted_at ?? now })
        if (a.status === 'arrived' && t && i.lat != null) d.edit('teams', t.id, { lat: i.lat, lng: i.lng! })
        d.log(a.status, i.code, t?.name ?? null)
      }
      break
    }
    case 'accept': {
      const x = job(a.assignment_id), i = incident(x.incident_id)
      if (x.accepted_at || x.status === 'on_way' || x.status === 'arrived') return {}
      if (!isActive(x)) no('এই কাজ আগেই শেষ হয়েছে', 'This task is already finished')
      d.edit('assignments', x.id, { accepted_at: now })
      d.log('accept', i.code, d.get('teams', x.team_id)?.name ?? null)
      break
    }
    case 'decline': {
      const x = job(a.assignment_id), i = incident(x.incident_id), why = DECLINE[a.reason] ?? no('কারণ বেছে নিন', 'Choose a reason')
      if (x.status === 'cancelled') return {}
      if (x.status !== 'approved') no('রওনা দেওয়ার পর না বলা যায় না। কন্ট্রোল রুমে ফোন করুন।', 'You have already left. Call the control room.')
      release(c, x)
      d.edit('assignments', x.id, { status: 'cancelled', updated_at: now, note: `declined:${a.reason}` })
      // A broken boat must not be suggested for the next case.
      if (a.reason === 'broken' || a.reason === 'crew') d.edit('teams', x.team_id, { status: 'offline' })
      reopenIfNeeded(c, i.id)
      d.log('decline', i.code, `${d.get('teams', x.team_id)?.name}: ${why.en}`)
      break
    }
    case 'duty': {
      if (who.role === 'responder' && a.team_id !== who.team_id) no('এটি অন্য দল', 'This is another team')
      const t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found'), to = a.on ? 'free' as const : 'offline' as const
      if (t.status === 'busy') no('আগে হাতের কাজ শেষ করুন', 'Finish your task first')
      if (t.status === to) return {}
      d.edit('teams', t.id, { status: to })
      refresh(c, { bn: `${t.name}-এর অবস্থা বদলেছে`, en: `${t.name} changed status` })
      d.log('duty', t.name, a.on ? 'on duty' : 'off duty')
      break
    }
    case 'offer': {
      if (who.role === 'responder' && a.team_id !== who.team_id) no('এটি অন্য দল', 'This is another team')
      const t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found'), i = incident(a.incident_id)
      if (i.status !== 'open') no('এই ঘটনায় এখন আর দল লাগবে না', 'This case does not need a team any more')
      if (t.status !== 'free') no('আগে নিজেদের খালি দেখান', 'Show your team as free first')
      if (d.all('offers').some((o) => o.team_id === t.id && o.incident_id === i.id && o.state === 'open')) return {}
      d.put('offers', { id: newId(), mode: w.mode, incident_id: i.id, team_id: t.id, by_name: who.name, at: now, state: 'open' } as Offer)
      d.log('offer', i.code, t.name)
      break
    }
    case 'take': {
      // The volunteer who presses first goes. The control room sees it at once and can still call them back.
      if (who.role === 'responder' && a.team_id !== who.team_id) no('এটি অন্য দল', 'This is another team')
      const t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found'), i = incident(a.incident_id)
      if (i.status === 'assigned') no('আরেকজন আগেই এই কাজ নিয়েছেন', 'Somebody else has already taken this case')
      stillOpen(i)
      if (i.lat == null) no('জায়গাটি এখনো জানা যায়নি। কন্ট্রোল রুম আগে ফোন করে জানবে।', 'The place is not known yet. The control room will find it out by phone first.')
      if (t.status === 'busy') no('আগে হাতের কাজ শেষ করুন', 'Finish your task first')
      if (t.status !== 'free') no('আগে নিজেকে খালি দেখান', 'Show yourself as available first')
      const left = Math.max(1, i.people - i.rescued_count), x = send(c, i, t, pickShelter({ ...w, shelters: d.all('shelters') }, i as LatLng, Math.min(left, t.capacity), i.sick > 0)?.id ?? null, left)
      d.put('assignments', { ...x, accepted_at: now })
      d.log('take', i.code, t.name)
      break
    }
    case 'share': {
      if (who.role === 'responder' && a.team_id !== who.team_id) no('এটি অন্য দল', 'This is another team')
      const t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found')
      if (!!t.share === a.on) return {}
      // Turning it off also takes back the time of the last place, so nobody can see "was here ten minutes ago".
      d.edit('teams', t.id, { share: a.on, seen_at: null })
      d.log('share', t.name, a.on ? 'location shared' : 'location not shared')
      break
    }
    case 'flood': {
      const old = d.get('flood_marks', a.row.id), r = { ...old, ...a.row }
      if (!r.name?.trim() || r.lat == null || r.lng == null || !r.radius_m) return no('নাম, জায়গা আর এলাকা লাগবে', 'Name, place and size are needed')
      if (!r.source?.trim()) return no('খবরের উৎস লিখুন', 'Write where this comes from')
      d.put('flood_marks', { id: old?.id ?? newId(), mode: w.mode, level: r.level === 'watch' ? 'watch' : 'flooded', verified: r.verified === true, name: r.name.trim().slice(0, 120), lat: r.lat, lng: r.lng, radius_m: Math.max(100, Math.min(30000, Math.round(r.radius_m))), union_id: r.union_id !== undefined && unionById(r.union_id) ? r.union_id : areaAt(r as LatLng)?.id ?? null, source: r.source.trim().slice(0, 160), source_url: r.source_url ?? null, note: r.note?.trim().slice(0, 300) || null, marked_by: old?.marked_by ?? who.name, marked_at: old?.marked_at ?? now, ended_at: null })
      d.log('flood', r.name.trim().slice(0, 120), r.verified ? 'verified' : 'not verified')
      break
    }
    case 'end_flood': {
      const x = d.get('flood_marks', a.mark_id) ?? no('এলাকাটি পাওয়া যায়নি', 'Area not found')
      if (x.ended_at) return {}
      d.put('flood_marks', { ...x, ended_at: now })
      d.log('end_flood', x.name)
      break
    }
    case 'issue': {
      const r = d.get('resources', a.resource_id) ?? no('সরঞ্জাম পাওয়া যায়নি', 'Supplies not found'), t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found'), q = Math.floor(a.qty)
      if (r.team_id) no('এটি গুদামের জিনিস নয়', 'This is not in the store')
      if (!(q >= 1) || q > r.qty) no(`গুদামে আছে ${r.qty}`, `The store has ${r.qty}`)
      d.edit('resources', r.id, { qty: r.qty - q, status: r.qty - q > 0 ? 'ready' : 'out' })
      const own = d.all('resources').find((x) => x.team_id === t.id && x.kind === r.kind)
      if (own) d.edit('resources', own.id, { qty: own.qty + q, status: 'ready' })
      else d.put('resources', { ...r, id: newId(), qty: q, team_id: t.id, lat: null, lng: null, status: 'ready', version: 1 })
      d.log('issue', t.name, `${r.name}: ${q}`)
      break
    }
    case 'org': {
      const old = d.get('organizations', a.row.id), name = (a.row.name ?? old?.name ?? '').trim().slice(0, 120)
      if (!name) no('নাম লাগবে', 'A name is needed')
      if (!old && d.all('organizations').some((o) => o.name.toLowerCase() === name.toLowerCase())) no('এই নামে আগেই একটি সংগঠন আছে', 'An organisation with this name already exists')
      d.put('organizations', { id: old?.id ?? newId(), mode: w.mode, name, kind: a.row.kind ?? old?.kind ?? 'other', phone: a.row.phone === undefined ? old?.phone ?? null : a.row.phone?.slice(0, 20) || null, verified: a.row.verified ?? old?.verified ?? false, created_at: old?.created_at ?? now })
      d.log('org', name, a.row.verified === undefined ? null : a.row.verified ? 'verified' : 'not verified')
      break
    }
    case 'alert': {
      const bn = a.bn.trim().slice(0, 300), hours = Math.max(1, Math.min(72, Math.round(a.hours) || 12))
      if (bn.length < 5) no('বার্তাটি লিখুন', 'Write the message')
      if (a.verified && !a.source?.trim()) no('যাচাই করা খবরের সূত্র লিখুন', 'Name the source of a verified alert')
      d.put('public_alerts', { id: newId(), mode: w.mode, level: ['info', 'watch', 'danger'].includes(a.level) ? a.level : 'info', bn, en: a.en?.trim().slice(0, 300) || null, union_ids: [...new Set(a.union_ids)].filter((u) => unionById(u)).slice(0, 60), source: a.source?.trim().slice(0, 160) || null, created_by: who.name, created_at: now, ends_at: new Date(Date.parse(now) + hours * 3600e3).toISOString(),
        title_bn: a.title_bn?.trim().slice(0, 120) || null, title_en: a.title_en?.trim().slice(0, 120) || null, verified: a.verified ?? null, source_url: a.source_url ?? null, steps_bn: a.steps_bn?.trim().slice(0, 300) || null, steps_en: a.steps_en?.trim().slice(0, 300) || null })
      d.log('alert', a.level, bn.slice(0, 120))
      break
    }
    case 'end_alert': {
      const x = d.get('public_alerts', a.alert_id) ?? no('সতর্কতাটি পাওয়া যায়নি', 'Alert not found')
      if (x.ends_at <= now) return {}
      d.put('public_alerts', { ...x, ends_at: now })
      d.log('end_alert', x.level, x.bn.slice(0, 120))
      break
    }
    case 'here': {
      if (who.role === 'responder' && a.team_id !== who.team_id) no('এটি অন্য দল', 'This is another team')
      const t = d.get('teams', a.team_id) ?? no('দলটি পাওয়া যায়নি', 'Team not found')
      // A volunteer who does not share, or who is off duty, is never followed, whatever the phone sends.
      if (t.person && (!t.share || t.status === 'offline')) return {}
      const old = !t.seen_at || Date.parse(now) - Date.parse(t.seen_at) > 240e3
      if (distanceM(t, a) < 60 && !(t.person && old)) return {}
      d.edit('teams', t.id, { lat: a.lat, lng: a.lng, ...(t.person ? { seen_at: now } : {}) })
      break
    }
    case 'road_blocked': {
      if (a.block_id && d.get('road_blocks', a.block_id)) return {}
      const x = job(a.assignment_id), i = incident(x.incident_id), t = d.get('teams', x.team_id)!
      if (!isActive(x)) no('এই কাজ আগেই শেষ হয়েছে', 'This task is already finished')
      const b: RoadBlock = { id: a.block_id ?? newId(), mode: w.mode, lat: a.lat, lng: a.lng, radius_m: 150, affects: a.affects, label: a.label || t.name, marked_by: who.name, marked_at: now, cleared_at: null }
      d.put('road_blocks', b)
      c.router = new Router(d.all('road_blocks'))
      d.edit('teams', t.id, { lat: a.lat, lng: a.lng })
      // The team is standing at the block, so look for a way around from just before it.
      const back = x.route.length ? x.route.reduce<[number, number] | null>((p, q) => (distanceM(a, { lat: q[0], lng: q[1] }) > 250 && !p ? q : p), null) : null
      const from = back ? { lat: back[0], lng: back[1] } : t
      const trip = i.lat == null ? null : c.router.trip(from, i as LatLng, t.kind, i.water_level)
      if (trip?.ok) {
        d.edit('assignments', x.id, { status: 'on_way', minutes: Math.round(trip.minutes), distance_m: trip.distance_m, route: trip.route, updated_at: now, note: 'new_route' })
      } else {
        release(c, x)
        d.edit('assignments', x.id, { status: 'cancelled', updated_at: now, note: 'blocked' })
        reopenIfNeeded(c, i.id)
      }
      refresh(c, { bn: 'একটি রাস্তা বন্ধ হয়েছে', en: 'A road was blocked' })
      d.log('road_blocked', i.code, trip?.ok ? `new route, ${Math.round(trip.minutes)} min` : 'no way through, team released')
      break
    }
    case 'verify': {
      const i = incident(a.incident_id)
      stillOpen(i)
      if (a.result === 'false') {
        if (d.all('assignments').some((x) => x.incident_id === i.id && isActive(x))) no('আগে দলকে ফিরিয়ে আনুন', 'Call the team back first')
        d.edit('incidents', i.id, { status: 'false', verify: 'none', verified_by: who.name, verified_at: now, closed_at: now })
        endOffers(i.id)
      } else {
        d.edit('incidents', i.id, { verify: a.result, verified_by: who.name, verified_at: now })
        recalc(c, i.id)
      }
      d.put('verifications', { id: newId(), mode: w.mode, incident_id: i.id, result: a.result, by_name: who.name, at: now, note: a.note?.trim().slice(0, 300) || null })
      d.log(`verify_${a.result}`, i.code, a.note?.trim().slice(0, 120) || null)
      break
    }
    case 'correct': {
      const i = incident(a.incident_id), k = a.change
      stillOpen(i)
      const u = k.lat != null && k.lng != null ? areaAt(k as LatLng) : undefined
      const r = blankReport({
        mode: w.mode, channel: 'call', created_at: now, received_at: now, sender_name: who.name, read_by: 'person', raw_text: '', device_id: `staff:${who.name}`,
        people: k.people ?? null, children: k.children ?? null, elderly: k.elderly ?? null, sick: k.sick ?? null, water_level: k.water_level ?? null, danger: k.danger ?? null,
        ...(k.lat != null ? { lat: k.lat, lng: k.lng, radius_m: k.radius_m ?? 100, loc_source: (k.radius_m ?? 100) > 800 ? 'union' as const : 'landmark' as const, union_id: u?.id ?? i.union_id, place_text: k.place_text ?? null } : {}),
      })
      attach(c, r, i, null)
      if (k.lat != null) {
        // Now that the place is known, it may turn out to be a case we already have.
        const inc = d.get('incidents', i.id)!, probe: Report = { ...r, danger: inc.danger, people: inc.people_known ? inc.people : null, created_at: inc.last_report_at }
        const best = d.all('incidents').filter((o) => o.id !== i.id && (o.status === 'open' || o.status === 'assigned')).map((o) => ({ o, m: matchScore(probe, o, c.byIncident.get(o.id) ?? []) })).sort((x, y) => y.m.score - x.m.score)[0]
        if (best && best.m.score >= CONFIG.duplicate.reviewAt) d.put('reports', { ...d.get('reports', r.id)!, status: 'review', suggested_incident_id: best.o.id, match_score: best.m.score })
      }
      d.log('correct', i.code, Object.entries(k).filter(([, v]) => v != null).map(([x, v]) => `${x}: ${v}`).join(', '))
      break
    }
    case 'merge': {
      const r = d.get('reports', a.report_id) ?? no('রিপোর্টটি পাওয়া যায়নি', 'Report not found')
      if (r.status !== 'review') no('এটি আগেই ঠিক করা হয়েছে', 'This was already decided')
      const own = incident(r.incident_id!), target = d.get('incidents', r.suggested_incident_id)
      if (a.accept) {
        if (!target || (target.status !== 'open' && target.status !== 'assigned')) return no('অন্য ঘটনাটি আর খোলা নেই', 'The other incident is no longer open')
        if (d.all('assignments').some((x) => x.incident_id === own.id && isActive(x))) no('এই ঘটনায় একটি দল কাজ করছে', 'A team is already working on this incident')
        const all = [...(c.byIncident.get(own.id) ?? [])]
        for (const x of all) { detach(c, x); attach(c, x, d.get('incidents', target.id)!, x.id === r.id ? r.match_score : null, { suggested_incident_id: null }) }
        d.edit('incidents', own.id, { status: 'merged', merged_into: target.id, closed_at: now })
        endOffers(own.id)
        d.log('merge', own.code, `→ ${target.code}`)
      } else {
        d.put('reports', { ...r, status: 'linked', suggested_incident_id: null })
        d.log('keep_apart', own.code, target?.code ?? null)
      }
      break
    }
    case 'unlink': {
      const r = d.get('reports', a.report_id) ?? no('রিপোর্টটি পাওয়া যায়নি', 'Report not found')
      const i = incident(r.incident_id!)
      if ((c.byIncident.get(i.id) ?? []).length < 2) no('এই ঘটনায় একটিই রিপোর্ট আছে', 'This incident has only one report')
      detach(c, r)
      recalc(c, i.id, { bn: 'একটি রিপোর্ট আলাদা করা হয়েছে', en: 'One report was separated' })
      const fresh = attachNew(c, r)
      d.log('unlink', i.code, `→ ${fresh.code}`)
      break
    }
    case 'reopen': {
      const i = incident(a.incident_id)
      if (i.status !== 'false' && i.status !== 'rescued') no('এটি এখনো খোলা আছে', 'This incident is still open')
      d.edit('incidents', i.id, { status: 'open', closed_at: null, rescued_count: i.status === 'false' ? i.rescued_count : 0 })
      recalc(c, i.id)
      d.log('reopen', i.code)
      break
    }
    case 'block': {
      d.put('road_blocks', { id: newId(), mode: w.mode, lat: a.lat, lng: a.lng, radius_m: Math.max(50, Math.min(2000, a.radius_m)), affects: a.affects, label: a.label.slice(0, 120), marked_by: who.name, marked_at: now, cleared_at: null })
      afterRoadChange(c, { bn: `রাস্তা বন্ধ: ${a.label}`, en: `Road blocked: ${a.label}` })
      d.log('block', a.label)
      break
    }
    case 'clear_block': {
      const b = d.get('road_blocks', a.block_id) ?? no('বাধাটি পাওয়া যায়নি', 'Block not found')
      d.put('road_blocks', { ...b, cleared_at: now })
      afterRoadChange(c, { bn: `রাস্তা খুলেছে: ${b.label}`, en: `Road open again: ${b.label}` })
      d.log('clear_block', b.label)
      break
    }
    case 'team': {
      const old = d.get('teams', a.row.id)
      if (old) {
        const { id: _, mode: _m, version: _v, ...change } = a.row
        if (change.status && change.status !== old.status && old.status === 'busy') {
          const x = d.all('assignments').find((x) => x.team_id === old.id && isActive(x))
          if (x && change.status === 'offline') {
            release(c, x)
            d.edit('assignments', x.id, { status: 'cancelled', updated_at: now, note: 'team_offline' })
            reopenIfNeeded(c, x.incident_id)
          } else if (x) no('দলটি এখন কাজে আছে', 'That team is on a task')
        }
        if (change.name !== undefined && !change.name.trim()) no('নাম লাগবে', 'A name is needed')
        if (change.capacity !== undefined && !(change.capacity >= 1 && change.capacity <= 200)) no('ধারণক্ষমতা ১ থেকে ২০০ হতে হবে', 'Capacity must be between 1 and 200')
        d.edit('teams', old.id, change)
        if (change.status || change.capacity !== undefined || change.lat !== undefined) refresh(c, { bn: `${old.name}-এর অবস্থা বদলেছে`, en: `${old.name} changed status` })
      } else {
        const r = a.row
        if (!r.name || r.lat == null || r.lng == null || !r.capacity) return no('নাম, জায়গা আর ধারণক্ষমতা লাগবে', 'Name, place and capacity are needed')
        d.put('teams', { id: newId(), mode: w.mode, name: r.name.slice(0, 80), kind: r.kind ?? 'boat', capacity: Math.max(1, Math.min(200, r.capacity)), lat: r.lat, lng: r.lng, status: 'free', phone: r.phone ?? null, can_treat: !!r.can_treat, version: 1, person: null, share: null, seen_at: null })
        refresh(c)
      }
      d.log('team', a.row.name ?? old?.name ?? null, a.row.status ?? null)
      break
    }
    case 'resource': {
      const old = d.get('resources', a.row.id)
      if (old) { const { id: _, mode: _m, version: _v, ...change } = a.row; const qty = Math.max(0, change.qty ?? old.qty); d.edit('resources', old.id, { ...change, qty, status: qty > 0 ? 'ready' : 'out' }) }
      else {
        const r = a.row
        if (!r.name || r.qty == null) return no('নাম আর পরিমাণ লাগবে', 'Name and amount are needed')
        d.put('resources', { id: newId(), mode: w.mode, kind: r.kind ?? 'medkit', name: r.name.slice(0, 80), qty: Math.max(0, r.qty), team_id: r.team_id ?? null, lat: r.lat ?? null, lng: r.lng ?? null, status: r.qty > 0 ? 'ready' : 'out', version: 1 })
      }
      d.log('resource', a.row.name ?? old?.name ?? null, String(a.row.qty ?? ''))
      break
    }
    case 'shelter': {
      const old = d.get('shelters', a.row.id)
      if (old) { const { id: _, mode: _m, version: _v, reserved: _r, ...change } = a.row
        const capacity = change.capacity ?? old.capacity, occupied = change.occupied ?? old.occupied
        if (!(capacity >= 1) || !(occupied >= 0)) no('সংখ্যা ঠিক নেই', 'The numbers are not correct')
        if (occupied + old.reserved > capacity && (change.capacity !== undefined || change.occupied !== undefined)) no(`জায়গা কম: ${occupied} জন আছেন, ${old.reserved} জন আসছেন`, `Not enough places: ${occupied} are inside and ${old.reserved} are coming`)
        d.edit('shelters', old.id, change)
        if (change.status === 'closed' && old.status === 'open') moveArrivals(c, old.id)
      }
      else {
        const r = a.row
        if (!r.name || r.lat == null || r.lng == null || !r.capacity) return no('নাম, জায়গা আর ধারণক্ষমতা লাগবে', 'Name, place and capacity are needed')
        d.put('shelters', { id: newId(), mode: w.mode, name: r.name.slice(0, 120), lat: r.lat, lng: r.lng, capacity: r.capacity, occupied: r.occupied ?? 0, reserved: 0, status: 'open', has_medical: !!r.has_medical, version: 1 })
      }
      d.log('shelter', a.row.name ?? old?.name ?? null)
      break
    }
    case 'water': {
      d.put('water_levels', { id: newId(), mode: w.mode, station: a.station.slice(0, 80), lat: a.lat, lng: a.lng, level_m: a.level_m, danger_m: a.danger_m, measured_at: a.measured_at, source_url: a.source_url, entered_by: who.name })
      for (const i of d.all('incidents')) if ((i.status === 'open' || i.status === 'assigned') && i.lat != null && distanceM(i as LatLng, a) < 12000) recalc(c, i.id, { bn: `${a.station}-এর নতুন পানির মাপ`, en: `New water level at ${a.station}` })
      d.log('water', a.station, `${a.level_m} m`)
      break
    }
    case 'report': {
      const org = a.report.channel === 'org' ? d.get('organizations', a.report.org_id) ?? no('সংগঠন বেছে নিন', 'Choose the organisation') : null
      const r = blankReport({ ...a.report, org_id: org?.id ?? null, photo_path: null, flags: org?.verified ? ['org_verified'] : [], mode: w.mode, received_at: now, status: 'saved', incident_id: null, suggested_incident_id: null, 
        // Two different posts typed in by one operator are two sources; a call or a crew's own report belongs to the person who wrote it.
        device_id: a.report.device_id ?? (a.report.channel === 'social' ? null : `staff:${who.name}`) })
      if (d.get('reports', r.id)) return {}
      d.put('reports', r); d.put('processing_queue', queueFor(r))
      d.log('report', r.channel)
      break
    }
    case 'paste_sms': takeSms(c, { sender: a.sender, body: a.body, received_at: now, via: 'pasted' }); d.log('paste_sms', null); break
    case 'sms_place': {
      const s = d.get('sms_messages', a.sms_id) ?? no('বার্তাটি পাওয়া যায়নি', 'Message not found')
      if (s.status !== 'person') no('এটি আগেই ঠিক করা হয়েছে', 'This was already decided')
      const u = unionById(a.union_id) ?? no('ইউনিয়ন বেছে নিন', 'Choose a union')
      const r = blankReport({ mode: w.mode, channel: 'sms', raw_text: s.body, created_at: s.received_at, received_at: now, phone: s.sender, union_id: u.id, place_text: u.en, people: a.people, read_by: 'person', danger: 'trapped' })
      d.put('reports', r); d.put('processing_queue', queueFor(r))
      d.put('sms_messages', { ...s, status: 'read', report_id: r.id })
      d.log('sms_place', u.en)
      break
    }
    case 'sms_reply': {
      const s = d.get('sms_messages', a.sms_id) ?? no('বার্তাটি পাওয়া যায়নি', 'Message not found')
      d.log(a.state === 'failed' ? 'sms_reply_failed' : 'sms_reply_sent', smsId(s))
      break
    }
    case 'person_report': {
      const r = d.get('reports', a.report_id) ?? no('রিপোর্টটি পাওয়া যায়নি', 'Report not found')
      if (r.status !== 'person') no('এটি আগেই ঠিক করা হয়েছে', 'This was already decided')
      if (a.reject) d.put('reports', { ...r, status: 'rejected' })
      else {
        const u = unionById(a.union_id)
        const spot = a.lat != null ? { lat: a.lat, lng: a.lng!, radius_m: 150, loc_source: 'landmark' as const, union_id: areaAt(a as LatLng)?.id ?? null } : u ? { lat: u.lat, lng: u.lng, radius_m: u.r, loc_source: 'union' as const, union_id: u.id } : no('ইউনিয়ন বেছে নিন', 'Choose a union')
        attachNew(c, { ...r, ...spot, danger: r.danger ?? 'other' })
      }
      d.log('person_report', r.id.slice(0, 8), a.reject ? 'rejected' : null)
      break
    }
    case 'ask_round': {
      const homes = d.all('households').filter((h) => a.union_ids.includes(h.union_id))
      if (!homes.length) no('এই এলাকায় কোনো নিবন্ধিত পরিবার নেই', 'No registered household in this area')
      for (const h of homes) d.put('checkins', { id: newId(), mode: w.mode, household_id: h.id, union_id: h.union_id, round_at: now, delivery: 'unknown', answer: null, water_level: null, answered_at: null, step: 0, step_at: now, note: null } as Checkin)
      d.log('ask_round', a.union_ids.map((u) => unionById(u)?.en).join(', '), String(homes.length))
      break
    }
    case 'step': {
      const k = d.get('checkins', a.checkin_id) ?? no('পাওয়া যায়নি', 'Not found')
      if (a.step < k.step || a.step > 4) no('ধাপ পেছানো যাবে না', 'A step cannot go backwards')
      d.put('checkins', { ...k, step: a.step, step_at: now, note: a.note ?? k.note })
      d.log('step', d.get('households', k.household_id)?.code ?? null, String(a.step))
      break
    }
  }
  if (a.type === 'ask_round' || a.type === 'step' || a.type === 'water') for (const s of readSilence({ ...d.w, checkins: d.all('checkins'), water_levels: d.all('water_levels') }, now)) d.put('area_status', s)
  return d.patch
}

/** A shelter closed while people are on their way to it: every crew gets the next open one, or hears that there is none. */
function moveArrivals(c: Ctx, id: string) {
  const { d } = c
  for (const x of d.all('assignments')) {
    if (x.shelter_id !== id || !isActive(x)) continue
    const s = d.get('shelters', id)!, i = d.get('incidents', x.incident_id), t = d.get('teams', x.team_id), at = i?.lat != null ? (i as LatLng) : t
    d.edit('shelters', id, { reserved: Math.max(0, s.reserved - x.people_planned) })
    const to = at ? pickShelter({ ...d.w, shelters: d.all('shelters') }, at, x.people_planned, (i?.sick ?? 0) > 0) : null
    if (to) d.edit('shelters', to.id, { reserved: to.reserved + x.people_planned })
    d.edit('assignments', x.id, { shelter_id: to?.id ?? null, note: to ? 'new_shelter' : 'no_shelter' })
  }
}

/**
 * The person who sent an SOS says that no help is needed any more. The case closes only when nobody else reported it.
 * A boat that is already there finishes its work, because the people on the spot see more than a button does.
 */
export function withdraw(w: World, reportId: string, now: string): { patch: Patch; result: 'closed' | 'kept' | 'over' } {
  const c = context(w, now, 'sender'), { d } = c, r = d.get('reports', reportId)
  if (!r) return { patch: {}, result: 'over' }
  if (r.flags.includes('withdrawn')) return { patch: {}, result: 'over' }
  const i = d.get('incidents', r.incident_id)
  d.put('reports', { ...r, flags: [...r.flags, 'withdrawn'], ...(i ? {} : { status: 'rejected' as const }) })
  if (!i) { const q = d.get('processing_queue', r.id); if (q) d.put('processing_queue', { ...q, state: 'done' }); d.log('withdraw', null, 'before it became a case'); return { patch: d.patch, result: 'closed' } }
  if (i.status !== 'open' && i.status !== 'assigned') return { patch: d.patch, result: 'over' }
  const others = (c.byIncident.get(i.id) ?? []).some((x) => x.id !== r.id && !x.flags.includes('withdrawn')), jobs = d.all('assignments').filter((x) => x.incident_id === i.id && isActive(x))
  if (others || jobs.some((x) => x.status === 'arrived')) { d.log('withdraw', i.code, others ? 'others still need help' : 'the team is already there'); return { patch: d.patch, result: 'kept' } }
  for (const x of jobs) { release(c, x); d.edit('assignments', x.id, { status: 'cancelled', updated_at: now, note: 'withdrawn' }) }
  for (const o of d.all('offers')) if (o.incident_id === i.id && o.state === 'open') d.put('offers', { ...o, state: 'gone' })
  d.edit('incidents', i.id, { status: 'false', closed_at: now })
  d.log('withdraw', i.code, 'the sender no longer needs help')
  return { patch: d.patch, result: 'closed' }
}
/** An approved volunteer becomes a team of one, so the same rules, screens and rights work for them. */
export function volunteerTeam(w: World, v: { id: string | null; name: string; kind: Team['kind']; phone: string | null; lat: number; lng: number; can_treat: boolean }, by: string, now: string): { patch: Patch; team_id: string } {
  const c = context(w, now, by), { d } = c, old = d.get('teams', v.id), row = { name: v.name.slice(0, 80), kind: v.kind, phone: v.phone, can_treat: v.can_treat }
  const id = old?.id ?? newId()
  if (old) d.edit('teams', id, { ...row, status: old.status === 'busy' ? 'busy' : 'offline' })
  // Off duty and not shared: the volunteer turns both on themselves.
  else d.put('teams', { id, mode: w.mode, ...row, capacity: { boat: 6, truck: 8, ambulance: 3, foot: 2 }[v.kind], lat: v.lat, lng: v.lng, status: 'offline', org_id: null, version: 1, person: true, share: false, seen_at: null })
  d.log('volunteer', v.name, 'approved')
  return { patch: d.patch, team_id: id }
}

/** Teams on the way get a new route, or are released when no way is left. */
function afterRoadChange(c: Ctx, why: { bn: string; en: string }) {
  const { d } = c
  c.router = new Router(d.all('road_blocks'))
  for (const x of d.all('assignments')) {
    if (x.status !== 'approved' && x.status !== 'on_way') continue
    const i = d.get('incidents', x.incident_id), t = d.get('teams', x.team_id)
    if (!i || !t || i.lat == null) continue
    const trip = c.router.trip(t, i as LatLng, t.kind, i.water_level)
    if (trip.ok) {
      if (Math.abs(trip.minutes - x.minutes) >= 1) d.edit('assignments', x.id, { minutes: Math.round(trip.minutes), distance_m: trip.distance_m, route: trip.route, updated_at: d.now, note: 'new_route' })
    } else {
      release(c, x)
      d.edit('assignments', x.id, { status: 'cancelled', updated_at: d.now, note: 'blocked' })
      reopenIfNeeded(c, i.id)
    }
  }
  refresh(c, why)
}

/** The photo of a report has arrived. The report may already belong to a case. */
export function photoArrived(w: World, reportId: string, path: string, now: string): Patch {
  const c = context(w, now, 'photo'), r = c.d.get('reports', reportId)
  if (!r || r.photo_path) return {}
  const row: Report = { ...r, photo_path: path }
  c.d.put('reports', row)
  const i = c.d.get('incidents', r.incident_id)
  if (i && (i.status === 'open' || i.status === 'assigned')) {
    c.byIncident.set(i.id, (c.byIncident.get(i.id) ?? []).map((x) => (x.id === r.id ? row : x)))
    recalc(c, i.id)
  }
  return c.d.patch
}

export type SmsIn = { sender: string; body: string; received_at: string; via: Sms['via'] }
/** Same sender and same words within 10 minutes are one message. */
export const smsKey = (s: SmsIn, mode: string) => `${mode}|${phoneKey(s.sender) ?? s.sender.trim().toLowerCase()}|${s.body.toUpperCase().replace(/\s+/g, ' ').trim()}|${Math.floor(Date.parse(s.received_at) / 600e3)}`

/** Saves one SMS and, when it can be read, the report made from it. Nothing is dropped. */
export function takeSms(c: Ctx, s: SmsIn): { sms: Sms; report: Report | null } {
  const { d } = c
  const key = smsKey(s, d.w.mode)
  const prev = smsKey({ ...s, received_at: new Date(Date.parse(s.received_at) - 600e3).toISOString() }, d.w.mode)
  const known = d.all('sms_messages').find((m) => m.dedupe_key === key || m.dedupe_key === prev)
  if (known) return { sms: { ...known, status: 'repeat' }, report: null }
  const m = readSms(s.body), home = m.code ? c.homes.get(m.code) : undefined
  const sms: Sms = { id: newId(), mode: d.w.mode, sender: s.sender.slice(0, 40), body: s.body.slice(0, 1000), received_at: s.received_at, via: s.via, status: 'person', report_id: null, dedupe_key: key }
  let report: Report | null = null
  if (m.ok && (m.place || home)) {
    const gps = m.place?.source === 'gps' ? m.place : null
    report = blankReport({
      mode: d.w.mode, channel: 'sms', raw_text: s.body.slice(0, 1000), created_at: s.received_at, received_at: d.now, phone: s.sender, household_code: m.code,
      people: m.people, children: m.children, elderly: m.elderly, sick: m.sick, water_level: m.water_level as Water, danger: m.danger, read_by: 'rules',
      ...(gps ? { lat: gps.lat, lng: gps.lng, radius_m: 60, loc_source: 'gps' as const, union_id: areaAt(gps)?.id ?? null }
        : m.place ? { lat: m.place.lat, lng: m.place.lng, radius_m: m.place.radius_m, loc_source: m.place.source, union_id: m.place.union_id, place_text: m.place.name } : {}),
    })
    d.put('reports', report); d.put('processing_queue', queueFor(report))
    sms.status = 'read'; sms.report_id = report.id
  } else if (!m.ok) sms.status = 'other'
  d.put('sms_messages', sms)
  return { sms, report }
}

/** An answer from a registered home. "Help" also becomes an SOS. */
export function answerCheckin(w: World, home: Household, answer: 'safe' | 'help' | 'water', water: Water, now: string, spot?: LatLng | null, sosSent = false): Patch {
  const c = context(w, now, home.code), { d } = c
  const last = d.all('checkins').filter((k) => k.household_id === home.id).sort((a, b) => b.round_at.localeCompare(a.round_at))[0]
  const k: Checkin = last && !last.answer ? last : { id: newId(), mode: w.mode, household_id: home.id, union_id: home.union_id, round_at: now, delivery: 'delivered', answer: null, water_level: null, answered_at: null, step: 0, step_at: now, note: null }
  d.put('checkins', { ...k, delivery: 'delivered', answer, water_level: water, answered_at: now })
  d.put('households', { ...home, last_answer: answer, last_answer_at: now })
  // The phone sends the SOS itself, with a number it can follow. Older pages do not, and then it is written here.
  if (answer === 'help' && !sosSent) {
    const r = blankReport({ mode: w.mode, channel: 'app', created_at: now, received_at: now, phone: home.phone, household_code: home.code, water_level: water, danger: 'trapped', read_by: 'form', ...(spot ? { ...spot, radius_m: 60, loc_source: 'gps' as const } : {}) })
    d.put('reports', r); d.put('processing_queue', queueFor(r))
  }
  for (const s of readSilence({ ...w, checkins: d.all('checkins') }, now)) d.put('area_status', s)
  return d.patch
}
export { applyPatch, makePlan, CONFIG }
export type { WaterLevel }
