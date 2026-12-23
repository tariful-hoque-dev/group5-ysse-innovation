import { CONFIG } from './config'
import { distanceM, UNIONS } from './geo'
import { banglaDigits as bd } from './text'
import type { AreaStatus, Checkin, Reason, World } from './types'

/**
 * Silence is a weak sign. It can ask for a check, never for a rescue boat.
 * We look at a whole union, because one quiet home proves nothing.
 */
export function readSilence(w: World, now: string): AreaStatus[] {
  const S = CONFIG.silence
  const latest = new Map<string, Checkin>()
  for (const c of w.checkins) { const o = latest.get(c.household_id); if (!o || o.round_at < c.round_at) latest.set(c.household_id, c) }
  const groups = new Map<string, Checkin[]>()
  for (const c of latest.values()) (groups.get(c.union_id) ?? groups.set(c.union_id, []).get(c.union_id)!).push(c)
  const out: AreaStatus[] = []
  for (const [union_id, list] of groups) {
    const u = UNIONS.find((x) => x.id === union_id)
    const n = (f: (c: Checkin) => boolean) => list.filter(f).length
    const answered = n((c) => !!c.answer), help = n((c) => c.answer === 'help')
    const delivered = n((c) => !c.answer && c.delivery === 'delivered')
    const undelivered = n((c) => !c.answer && c.delivery === 'undelivered')
    const unknown = n((c) => !c.answer && c.delivery === 'unknown')
    const score = (delivered * S.delivered + undelivered * S.undelivered + unknown * S.unknown) / list.length
    const river = u && w.water_levels
      .filter((l) => (Date.parse(now) - Date.parse(l.measured_at)) / 3600e3 <= CONFIG.staleWaterHours && distanceM(l, u) < 12000)
      .sort((a, b) => distanceM(a, u) - distanceM(b, u))[0]
    const high = !!river && river.level_m >= river.danger_m
    const reasons: Reason[] = [
      { key: 'answered', bn: `${bd(list.length)}টি পরিবারের মধ্যে ${bd(answered)}টি উত্তর দিয়েছে`, en: `${answered} of ${list.length} households answered` },
    ]
    if (undelivered) reasons.push({ key: 'undelivered', bn: `${bd(undelivered)}টির কাছে বার্তা পৌঁছায়নি`, en: `The message did not reach ${undelivered}` })
    if (unknown) reasons.push({ key: 'unknown', bn: `${bd(unknown)}টির খবর অজানা`, en: `Delivery is unknown for ${unknown}` })
    if (high) reasons.push({ key: 'river', bn: `${river.station}-এ নদী বিপদসীমার উপরে`, en: `River at ${river.station} is above danger level` })
    const level = list.length < S.minHouseholds ? 'too_few' : score >= S.urgentAt || (score >= S.checkAt && high) ? 'urgent' : score >= S.checkAt ? 'check' : 'calm'
    out.push({ id: `${w.mode}:${union_id}`, mode: w.mode, union_id, asked: list.length, answered, delivered, undelivered, unknown, help, score: Math.round(score * 100) / 100, level, reasons, updated_at: now })
  }
  return out.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
}

export const STEPS = [
  { bn: 'জিজ্ঞেস করা হয়েছে', en: 'Asked' },
  { bn: 'আবার পাঠানো হয়েছে', en: 'Asked again' },
  { bn: 'জরুরি যোগাযোগে ফোন করা হয়েছে', en: 'Emergency contact called' },
  { bn: 'প্রতিবেশী বা স্বেচ্ছাসেবককে বলা হয়েছে', en: 'Neighbour or volunteer asked' },
  { bn: 'ছোট নৌকায় খোঁজ নিতে হবে', en: 'Needs a visit by a small boat' },
]
/** The next thing to do for a quiet home. A visit is offered only when the river is high. */
export function nextStep(c: Checkin, riverHigh: boolean): number | null {
  if (c.answer) return null
  if (c.step >= 3) return riverHigh && c.step === 3 ? 4 : null
  return c.step + 1
}
