import { CONFIG } from './config'
import { distanceM } from './geo'
import { matchScore, needsCall, type Match } from './score'
import type { Incident, LatLng, World } from './types'

/** What we may say about a case. Only a person can make it "verified"; the rest is worked out from the reasons. */
export type Trust = 'verified' | 'unverified' | 'conflicting' | 'misleading' | 'false'
export const TRUST: Record<Trust, { bn: string; en: string }> = {
  verified: { bn: 'যাচাই করা', en: 'Verified' }, unverified: { bn: 'যাচাই হয়নি', en: 'Not verified' }, conflicting: { bn: 'তথ্যে অমিল', en: 'Conflicting' },
  misleading: { bn: 'ভুল হতে পারে', en: 'May be misleading' }, false: { bn: 'ভুয়া বা ভুল', en: 'False or mistaken' },
}
/** A concrete sign that something is wrong. Coming from social media alone is not one. */
const DOUBT = ['copied', 'mismatch', 'id_phone', 'water_no']
export function trust(i: Pick<Incident, 'status' | 'verify' | 'reliability' | 'reliability_reasons' | 'people'>): Trust {
  const has = (k: string) => i.reliability_reasons.some((r) => r.key === k)
  if (i.status === 'false') return 'false'
  if (i.verify === 'confirmed') return 'verified'
  if (i.verify === 'disputed' || has('conflict')) return 'conflicting'
  return needsCall(i) && (DOUBT.some(has) || i.people > CONFIG.priority.uncheckedPeople) ? 'misleading' : 'unverified'
}

export type Near = { other: Incident; metres: number; verdict: 'separate' | 'ask' | 'same' | 'vague'; match: Match }
/** The closest other cases, each with the match and the reasons why it was kept apart. */
export function nearby(w: World, i: Incident, within = 1000, max = 3): Near[] {
  if (i.lat == null || i.lng == null) return []
  const mine = w.reports.filter((r) => r.incident_id === i.id)
  return w.incidents
    .filter((o) => o.id !== i.id && o.lat != null && (o.status === 'open' || o.status === 'assigned'))
    .map((o) => ({ o, metres: distanceM(i as LatLng, o as LatLng) }))
    .filter((x) => x.metres <= within)
    .sort((a, b) => a.metres - b.metres).slice(0, max)
    .flatMap(({ o, metres }) => {
      const linked = w.reports.filter((r) => r.incident_id === o.id)
      const match = mine.map((r) => matchScore(r, o, linked)).sort((a, b) => b.score - a.score)[0]
      if (!match) return []
      const verdict = match.vague && match.score >= CONFIG.duplicate.reviewAt ? 'vague' : match.score >= CONFIG.duplicate.linkAt ? 'same' : match.score >= CONFIG.duplicate.reviewAt ? 'ask' : 'separate'
      return [{ other: o, metres, verdict, match } as Near]
    })
}
