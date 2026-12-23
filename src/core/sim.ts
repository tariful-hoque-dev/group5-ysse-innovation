import { act, answerCheckin, takeSms } from './actions'
import { isActive } from './allocate'
import { CONFIG } from './config'
import { distanceM } from './geo'
import { analyse, applyPatch, blankReport, context, queueFor, refresh } from './pipeline'
import { DRILL_STORY, drillBase, type Event } from './scenario'
import { readSilence } from './silence'
import type { Actor } from './actions'
import type { Checkin, Report, World } from './types'

/** A Drill that runs with its own clock. Teams move by themselves; every decision is still made by a person. */
export type Drill = { world: World; start: number; now: number; fired: number; tip: Event['tip'] | null }
const iso = (ms: number) => new Date(ms).toISOString()
const FIELD: Actor = { name: 'Drill team', role: 'operator', team_id: null }

export function newDrill(start = Date.now()): Drill {
  return { world: drillBase('drill', iso(start)), start, now: start, fired: 0, tip: null }
}
/** Where a team is now on its way. */
export function along(route: [number, number][], share: number) {
  const k = Math.max(0, Math.min(1, share)), seg = route.slice(1).map((p, i) => distanceM({ lat: route[i][0], lng: route[i][1] }, { lat: p[0], lng: p[1] }))
  let left = seg.reduce((a, b) => a + b, 0) * k
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) { const s = seg[i] ? Math.min(1, left / seg[i]) : 1; return { lat: route[i][0] + (route[i + 1][0] - route[i][0]) * s, lng: route[i][1] + (route[i + 1][1] - route[i][1]) * s } }
    left -= seg[i]
  }
  return { lat: route[0][0], lng: route[0][1] }
}
export function addReports(w: World, list: Report[]): World {
  return applyPatch(w, { reports: list, processing_queue: list.map(queueFor) })
}
export function readQueue(w: World, now: string, max = 60): World {
  const ids = w.processing_queue.filter((q) => q.state === 'waiting').sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.created_at.localeCompare(b.created_at)).slice(0, max).map((q) => q.report_id)
  return ids.length ? applyPatch(w, analyse(w, ids, now)) : w
}
/** Moves the clock forward. The same steps always give the same Drill. */
export function forward(d: Drill, ms: number): Drill {
  const now = d.now + ms, at = iso(now)
  let { world: w, fired, tip } = d
  while (fired < DRILL_STORY.length && d.start + DRILL_STORY[fired].min * 60e3 <= now) {
    const e = DRILL_STORY[fired++], when = iso(d.start + e.min * 60e3)
    if ('sms' in e) { const c = context(w, at, 'SMS'); takeSms(c, { ...e.sms, received_at: when, via: 'forwarder' }); w = applyPatch(w, c.d.patch) }
    else w = addReports(w, [blankReport({ ...e.report, mode: 'drill', created_at: when, received_at: at })])
    if (e.tip) tip = e.tip
  }
  w = readQueue(w, at)
  for (const a of w.assignments.filter(isActive)) {
    const t = w.teams.find((x) => x.id === a.team_id), spent = (now - Date.parse(a.updated_at)) / 60e3
    if (!t) continue
    if (a.status === 'approved' && spent >= 1) w = applyPatch(w, act(w, { type: 'progress', assignment_id: a.id, status: 'on_way' }, { ...FIELD, name: t.name }, at))
    else if (a.status === 'on_way') {
      if (spent >= a.minutes) w = applyPatch(w, act(w, { type: 'progress', assignment_id: a.id, status: 'arrived' }, { ...FIELD, name: t.name }, at))
      else if (a.route.length > 1) w = applyPatch(w, { teams: [{ ...t, ...along(a.route, spent / Math.max(1, a.minutes)) }] })
    } else if (a.status === 'arrived' && spent >= CONFIG.team.boardingMinutes) w = applyPatch(w, act(w, { type: 'progress', assignment_id: a.id, status: 'done', people_rescued: a.people_planned }, { ...FIELD, name: t.name }, at))
  }
  w = homesAnswer(w, now)
  // Waiting time makes a case more urgent, so look again every five minutes.
  if (Math.floor(now / 300e3) !== Math.floor(d.now / 300e3)) { const c = context(w, at, 'clock'); refresh(c); w = applyPatch(w, c.d.patch) }
  return { ...d, world: w, now, fired, tip }
}
/** Practice homes answer in a fixed way: the deepest area stays quiet. */
function homesAnswer(w: World, now: number): World {
  const at = iso(now), quiet = (u: string) => u === 'mirzanagar' || u === 'chithalia', changed: Checkin[] = []
  for (const k of w.checkins) {
    const m = (now - Date.parse(k.step_at)) / 60e3, h = w.households.findIndex((x) => x.id === k.household_id)
    if (k.answer || k.step > 1 || h < 0) continue
    if (k.delivery === 'unknown' && m >= 1) changed.push({ ...k, delivery: !w.households[h].has_push ? 'unknown' : quiet(k.union_id) && h % 4 !== 0 ? 'undelivered' : 'delivered', note: k.note ?? 'sent' })
  }
  const fresh = changed.filter((k) => w.checkins.find((x) => x.id === k.id)!.note !== k.note || k.delivery !== 'unknown')
  if (fresh.length) { const next = { ...w, checkins: w.checkins.map((k) => fresh.find((x) => x.id === k.id) ?? k) }; w = applyPatch(w, { checkins: fresh, area_status: readSilence(next, at) }) }
  for (const k of w.checkins) {
    const m = (now - Date.parse(k.round_at)) / 60e3, h = w.households.findIndex((x) => x.id === k.household_id)
    if (!k.answer && k.delivery === 'delivered' && !quiet(k.union_id) && m >= 2 + (h % 5)) w = applyPatch(w, answerCheckin(w, w.households[h], h % 9 === 6 ? 'help' : 'safe', null, at))
  }
  return w
}
