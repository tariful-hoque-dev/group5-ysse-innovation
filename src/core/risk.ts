import { CONFIG } from './config'
import { distanceM, unionById } from './geo'
import { needsCall, severity } from './score'
import { banglaDigits as bd } from './text'
import type { Incident, Reason, World } from './types'

export type AtRisk = { people: number; children: number; elderly: number; sick: number; severe: number; unchecked: number }
export type AreaRisk = AtRisk & { union_id: string; score: number; level: 'high' | 'medium' | 'low'; reasons: Reason[] }
const none = (): AtRisk => ({ people: 0, children: 0, elderly: 0, sick: 0, severe: 0, unchecked: 0 })
const isOpen = (i: Incident) => i.status === 'open' || i.status === 'assigned'
/** The people of one case who are not safe yet. Children and others can never be more than the people left. */
function add(a: AtRisk, i: Incident) {
  const left = Math.max(0, i.people - i.rescued_count), cap = (n: number) => Math.min(n, left)
  // An unchecked claim is counted on its own, so one loud post cannot change the picture.
  if (needsCall(i)) { a.unchecked += left; return }
  a.people += left; a.children += cap(i.children); a.elderly += cap(i.elderly); a.sick += cap(i.sick)
  if (severity(i) >= 8) a.severe += left
}
/** Everybody who still waits, in the whole area. */
export function peopleAtRisk(w: World): AtRisk {
  const a = none()
  for (const i of w.incidents) if (isOpen(i)) add(a, i)
  return a
}
/**
 * Which neighbourhood needs attention first. It is a sum of points with a reason for each one.
 * It helps people decide where to look. It never sends a boat.
 */
export function areaRisks(w: World, now: string): AreaRisk[] {
  const R = CONFIG.area, by = new Map<string, { a: AtRisk; oldest: number }>()
  for (const i of w.incidents) {
    if (!isOpen(i) || !i.union_id) continue
    const x = by.get(i.union_id) ?? { a: none(), oldest: Infinity }
    add(x.a, i); if (i.status === 'open') x.oldest = Math.min(x.oldest, Date.parse(i.first_report_at))
    by.set(i.union_id, x)
  }
  for (const s of w.area_status) if (!by.has(s.union_id) && (s.level === 'check' || s.level === 'urgent')) by.set(s.union_id, { a: none(), oldest: Infinity })
  return [...by].flatMap(([union_id, { a, oldest }]) => {
    const u = unionById(union_id)
    if (!u) return []
    const reasons: Reason[] = [], give = (key: string, points: number, bn: string, en: string) => { if (points > 0) reasons.push({ key, points: Math.round(points), bn, en }) }
    const weak = a.children + a.elderly + a.sick, quiet = w.area_status.find((s) => s.union_id === union_id)?.level
    const river = w.water_levels.find((l) => l.level_m >= l.danger_m && distanceM(l, u) < 12000 && Date.parse(now) - Date.parse(l.measured_at) < CONFIG.staleWaterHours * 3600e3)
    const waited = Number.isFinite(oldest) ? (Date.parse(now) - oldest) / 60e3 : 0
    give('severe', Math.min(R.severeMax, a.severe * R.severe), `${bd(a.severe)} জন মারাত্মক বিপদে`, `${a.severe} people in severe danger`)
    give('people', Math.min(R.peopleMax, a.people * R.people), `${bd(a.people)} জন অপেক্ষায়`, `${a.people} people waiting`)
    give('weak', Math.min(R.weakMax, weak * R.weak), `${bd(a.children)} শিশু, ${bd(a.elderly)} বয়স্ক, ${bd(a.sick)} অসুস্থ`, `${a.children} children, ${a.elderly} elderly, ${a.sick} sick`)
    give('unchecked', a.unchecked ? R.unchecked : 0, `${bd(a.unchecked)} জনের খবর যাচাই বাকি`, `News of ${a.unchecked} people is not checked yet`)
    give('river', river ? R.river : 0, `${river?.station}-এ নদী বিপদসীমার উপরে`, `River at ${river?.station} is above danger level`)
    give('quiet', quiet === 'urgent' ? R.quietUrgent : quiet === 'check' ? R.quietCheck : 0, 'বেশিরভাগ পরিবার উত্তর দেয়নি', 'Most homes did not answer')
    give('wait', waited >= 60 ? R.longWait : 0, `সবচেয়ে পুরোনো SOS ${bd(Math.round(waited))} মিনিট ধরে অপেক্ষায়`, `The oldest SOS has waited ${Math.round(waited)} minutes`)
    const score = Math.min(100, reasons.reduce((s, r) => s + (r.points ?? 0), 0))
    return [{ ...a, union_id, score, level: score >= R.high ? 'high' as const : score >= R.medium ? 'medium' as const : 'low' as const, reasons }]
  }).sort((x, y) => y.score - x.score || x.union_id.localeCompare(y.union_id))
}
