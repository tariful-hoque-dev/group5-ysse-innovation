import { DECLINE, type Action } from '@/core/actions'
import { unionById } from '@/core/geo'
import { plain, UUID } from './clean'

/**
 * Staff phones are phones too: every value of a decision is looked at before the rules see it.
 * The answer is a clean copy with only the known fields, or null when something in it cannot be true.
 */
type V = Record<string, unknown>
class Wrong extends Error {}
const wrong = (): never => { throw new Wrong() }
const KINDS = { team: ['boat', 'truck', 'ambulance', 'foot'], org: ['government', 'ngo', 'volunteer', 'fire', 'medical', 'other'], stock: ['medkit', 'ors', 'lifejacket', 'water', 'food', 'vehicle'], danger: ['drowning', 'building', 'medical', 'trapped', 'food', 'other'] }
const id = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : wrong())
const one = <T extends string>(v: unknown, of: readonly T[]): T => (of.includes(v as T) ? (v as T) : wrong())
const words = (v: unknown, max: number, min = 1) => { const s = typeof v === 'string' ? plain(v).trim() : wrong(); return s.length >= min ? plain(s.slice(0, max)) : wrong() }
const number = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : wrong())
const count = (v: unknown, min: number, max: number) => (Number.isInteger(v) ? number(v, min, max) : wrong())
const yes = (v: unknown) => (typeof v === 'boolean' ? v : wrong())
const maybe = <T>(v: unknown, f: (v: unknown) => T): T | null => (v == null || v === '' ? null : f(v))
/** Any point in Bangladesh. A team may start from outside Feni. */
const point = (v: V) => ({ lat: number(v.lat, 20, 27), lng: number(v.lng, 88, 93) })
const link = (v: unknown) => { const s = words(v, 500); return /^https?:\/\//i.test(s) ? s : wrong() }
const unions = (v: unknown) => (Array.isArray(v) && v.length <= 200 && v.every((u) => typeof u === 'string') ? (v as string[]).filter((u) => unionById(u)) : wrong())
/** Takes over only the fields that were really sent, so an edit never empties the others. */
const pick = (v: V, how: Record<string, (v: unknown) => unknown>) => Object.fromEntries(Object.entries(how).filter(([k]) => v[k] !== undefined).map(([k, f]) => [k, f(v[k])]))
const obj = (v: unknown): V => (v && typeof v === 'object' && !Array.isArray(v) ? (v as V) : wrong())

const HOW: { [K in Exclude<Action['type'], 'report'>]: (a: V, now: number) => object } = {
  approve: (a) => ({ incident_id: id(a.incident_id), team_id: id(a.team_id), shelter_id: maybe(a.shelter_id, id), people: count(a.people, 1, 5000) }),
  move_team: (a) => ({ assignment_id: id(a.assignment_id), incident_id: id(a.incident_id) }),
  progress: (a) => ({ assignment_id: id(a.assignment_id), status: one(a.status, ['on_way', 'arrived', 'done', 'cancelled']), ...pick(a, { people_rescued: (v) => count(v, 0, 500), note: (v) => maybe(v, (x) => words(x, 300)) }) }),
  accept: (a) => ({ assignment_id: id(a.assignment_id) }),
  decline: (a) => ({ assignment_id: id(a.assignment_id), reason: one(a.reason, Object.keys(DECLINE)) }),
  duty: (a) => ({ team_id: id(a.team_id), on: yes(a.on) }),
  offer: (a) => ({ incident_id: id(a.incident_id), team_id: id(a.team_id) }),
  take: (a) => ({ incident_id: id(a.incident_id), team_id: id(a.team_id) }),
  share: (a) => ({ team_id: id(a.team_id), on: yes(a.on) }),
  flood: (a) => { const r = obj(a.row); return { row: { ...pick(r, { id, level: (v) => one(v, ['flooded', 'watch']), verified: yes, name: (v) => words(v, 120), radius_m: (v) => number(v, 100, 30000), source: (v) => words(v, 160), source_url: (v) => maybe(v, link), note: (v) => maybe(v, (x) => words(x, 300)), union_id: (v) => maybe(v, (x) => words(x, 60)) }), ...(r.lat != null || r.lng != null ? point(r) : {}) } } },
  end_flood: (a) => ({ mark_id: id(a.mark_id) }),
  issue: (a) => ({ resource_id: id(a.resource_id), team_id: id(a.team_id), qty: count(a.qty, 1, 100000) }),
  org: (a) => ({ row: pick(obj(a.row), { id, name: (v) => words(v, 120), kind: (v) => one(v, KINDS.org), phone: (v) => maybe(v, (x) => words(x, 20)), verified: yes }) }),
  alert: (a) => ({ level: one(a.level, ['info', 'watch', 'danger']), bn: words(a.bn, 300), en: maybe(a.en, (v) => words(v, 300)), union_ids: unions(a.union_ids), hours: number(a.hours, 0, 1000), source: maybe(a.source, (v) => words(v, 160)), ...pick(a, { title_bn: (v) => maybe(v, (x) => words(x, 120)), title_en: (v) => maybe(v, (x) => words(x, 120)), verified: yes, source_url: (v) => maybe(v, link), steps_bn: (v) => maybe(v, (x) => words(x, 300)), steps_en: (v) => maybe(v, (x) => words(x, 300)) }) }),
  end_alert: (a) => ({ alert_id: id(a.alert_id) }),
  here: (a) => ({ team_id: id(a.team_id), ...point(a) }),
  road_blocked: (a) => ({ ...pick(a, { block_id: id }), assignment_id: id(a.assignment_id), ...point(a), affects: one(a.affects, ['road', 'water', 'both']), label: typeof a.label === 'string' ? plain(a.label.trim().slice(0, 120)) : '' }),
  verify: (a) => ({ incident_id: id(a.incident_id), result: one(a.result, ['confirmed', 'no_answer', 'disputed', 'false']), ...pick(a, { note: (v) => (typeof v === 'string' ? plain(v.slice(0, 300)) : wrong()) }) }),
  correct: (a) => {
    const k = obj(a.change), n = (v: unknown) => maybe(v, (x) => count(x, 0, 500))
    return { incident_id: id(a.incident_id), change: { ...pick(k, { people: n, children: n, elderly: n, sick: n, water_level: (v) => maybe(v, (x) => count(x, 0, 5)), danger: (v) => maybe(v, (x) => one(x, KINDS.danger)), radius_m: (v) => maybe(v, (x) => number(x, 1, 150000)), place_text: (v) => maybe(v, (x) => words(x, 160)) }), ...(k.lat != null || k.lng != null ? point(k) : {}) } }
  },
  merge: (a) => ({ report_id: id(a.report_id), accept: yes(a.accept) }),
  unlink: (a) => ({ report_id: id(a.report_id) }),
  reopen: (a) => ({ incident_id: id(a.incident_id) }),
  block: (a) => ({ ...point(a), radius_m: number(a.radius_m, 0, 100000), affects: one(a.affects, ['road', 'water', 'both']), label: words(a.label, 120) }),
  clear_block: (a) => ({ block_id: id(a.block_id) }),
  team: (a) => { const r = obj(a.row); return { row: { ...pick(r, { id, name: (v) => words(v, 80), kind: (v) => one(v, KINDS.team), capacity: (v) => count(v, 1, 200), phone: (v) => maybe(v, (x) => words(x, 20)), can_treat: yes, status: (v) => one(v, ['free', 'offline']), org_id: (v) => maybe(v, id) }), ...(r.lat != null || r.lng != null ? point(r) : {}) } } },
  resource: (a) => { const r = obj(a.row); return { row: { ...pick(r, { id, name: (v) => words(v, 80), kind: (v) => one(v, KINDS.stock), qty: (v) => count(v, 0, 1000000), team_id: (v) => maybe(v, id) }), ...(r.lat != null || r.lng != null ? point(r) : {}) } } },
  shelter: (a) => { const r = obj(a.row); return { row: { ...pick(r, { id, name: (v) => words(v, 120), capacity: (v) => count(v, 1, 100000), occupied: (v) => count(v, 0, 100000), has_medical: yes, status: (v) => one(v, ['open', 'closed']) }), ...(r.lat != null || r.lng != null ? point(r) : {}) } } },
  water: (a, now) => {
    const t = typeof a.measured_at === 'string' ? Date.parse(a.measured_at) : NaN
    // Ten minutes of grace, because two clocks are never the same.
    if (!Number.isFinite(t) || t > now + 600e3) wrong()
    return { station: words(a.station, 80), ...point(a), level_m: number(a.level_m, -5, 100), danger_m: number(a.danger_m, -5, 100), measured_at: new Date(t).toISOString(), source_url: maybe(a.source_url, link) }
  },
  paste_sms: (a) => ({ sender: words(a.sender, 40), body: words(a.body, 1000) }),
  sms_place: (a) => ({ sms_id: id(a.sms_id), union_id: words(a.union_id, 60), people: maybe(a.people, (v) => count(v, 1, 500)) }),
  sms_reply: (a) => ({ sms_id: id(a.sms_id), state: one(a.state, ['sent', 'failed']) }),
  person_report: (a) => ({ report_id: id(a.report_id), ...pick(a, { union_id: (v) => words(v, 60), reject: yes }), ...(a.lat != null || a.lng != null ? point(a) : {}) }),
  ask_round: (a) => ({ union_ids: unions(a.union_ids) }),
  step: (a) => ({ checkin_id: id(a.checkin_id), step: count(a.step, 0, 4), ...pick(a, { note: (v) => maybe(v, (x) => words(x, 300)) }) }),
}
export function cleanAction(v: unknown, now = Date.now()): Action | null {
  try {
    const a = obj(v), type = a.type as string
    // The report itself is cleaned by the same code that cleans the ones from citizens.
    if (type === 'report') return { type, report: obj(a.report) } as Action
    if (!Object.hasOwn(HOW, type)) return null
    return { type, ...HOW[type as keyof typeof HOW](a, now) } as Action
  } catch (e) { if (e instanceof Wrong) return null; throw e }
}
