import { unionById } from './geo'
import { isActive } from './allocate'
import { band, needsCall, type Band } from './score'
import type { Channel, Danger, World } from './types'

export type Stats = ReturnType<typeof stats>
const count = <K extends string>(xs: K[]) => { const m = new Map<K, number>(); for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]) as [K, number][] }
const middle = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.floor((s.length - 1) / 2)]) }
/** The numbers on the overview. Every one is counted from the records, nothing is stored or guessed. */
export function stats(w: World) {
  const cases = w.incidents.filter((i) => i.status !== 'merged'), open = cases.filter((i) => i.status === 'open'), going = cases.filter((i) => i.status === 'assigned'), live = [...open, ...going]
  const first = new Map<string, string>()
  for (const a of [...w.assignments].sort((x, y) => x.approved_at.localeCompare(y.approved_at))) if (!first.has(a.incident_id)) first.set(a.incident_id, a.approved_at)
  const min = (a: string, b: string) => Math.max(0, (Date.parse(b) - Date.parse(a)) / 60e3)
  return {
    total: cases.length, pending: open.length, active: going.length, resolved: cases.filter((i) => i.status === 'rescued').length, false: cases.filter((i) => i.status === 'false').length,
    unchecked: live.filter(needsCall).length, disputed: live.filter((i) => i.verify === 'disputed').length,
    reports: cases.reduce((s, i) => s + i.report_count, 0), joined: w.incidents.filter((i) => i.status === 'merged').length + cases.reduce((s, i) => s + Math.max(0, i.report_count - 1), 0),
    teams: { free: w.teams.filter((t) => t.status === 'free').length, busy: w.teams.filter((t) => t.status === 'busy').length, off: w.teams.filter((t) => t.status === 'offline').length },
    notYetAccepted: w.assignments.filter((a) => isActive(a) && a.status === 'approved' && !a.accepted_at).length,
    danger: count<Danger>(live.map((i) => i.danger)), bands: (['critical', 'high', 'medium', 'low'] as Band[]).map((b) => [b, live.filter((i) => band(i) === b).length] as [Band, number]),
    upazilas: count(live.map((i) => unionById(i.union_id)?.upazila ?? '?')), channels: count<Channel>(w.reports.map((r) => r.channel)),
    /** Half of the cases got a team faster than this. */
    minutesToTeam: middle(cases.flatMap((i) => (first.has(i.id) ? [min(i.first_report_at, first.get(i.id)!)] : []))),
    minutesToRescue: middle(cases.flatMap((i) => (i.status === 'rescued' && i.closed_at ? [min(i.first_report_at, i.closed_at)] : []))),
  }
}
