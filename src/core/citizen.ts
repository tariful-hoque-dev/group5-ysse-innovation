import { unionById } from './geo'
import { latinDigits, phoneKey } from './text'
import type { FloodMark, Mode } from './types'

/** What the server tells a sender about their own SOS. */
export type Seen = { id: string; code: string | null; incident: string | null; seen: boolean; withdrawn?: boolean; job: { status: string; minutes: number; updated_at?: string; accepted?: boolean; team: { name: string; kind?: string; person?: boolean; phone?: string | null } | null; shelter: { name: string } | null } | null }
export type SosState = 'saved' | 'sent' | 'review' | 'assigned' | 'moving' | 'done' | 'closed'
/** One word for where an SOS is. A team is named only after the control room has sent it. */
export function sosState(received: boolean, s: Seen | undefined): SosState {
  if (!received) return 'saved'
  if (s?.incident === 'false') return 'closed'
  // A boat may have taken only some of the people. The rescue is over when the case is closed, not when one task ends.
  if (s?.incident === 'rescued') return 'done'
  if (s?.job && s.job.status !== 'done') return s.job.status === 'approved' ? 'assigned' : 'moving'
  return s?.incident ? 'review' : 'sent'
}
export const STATE_LABEL: Record<SosState, { bn: string; en: string }> = {
  saved: { bn: 'এখনো পাঠানো হয়নি', en: 'Not sent yet' }, sent: { bn: 'জমা হয়েছে', en: 'Submitted' }, review: { bn: 'দেখা হচ্ছে', en: 'Under review' },
  assigned: { bn: 'দল ঠিক হয়েছে', en: 'Rescue assigned' }, moving: { bn: 'উদ্ধার চলছে', en: 'In progress' }, done: { bn: 'উদ্ধার শেষ', en: 'Resolved' }, closed: { bn: 'বন্ধ করা হয়েছে', en: 'Closed' },
}

/** The nine steps of an SOS, in the words of the person who sent it. An SOS on the phone is never called sent. */
export type Phase = 'created' | 'waiting' | 'submitted' | 'received' | 'assigned' | 'accepted' | 'rescue' | 'resolved' | 'cancelled'
export const PHASES: Record<Phase, { bn: string; en: string }> = {
  created: { bn: 'তৈরি হয়েছে', en: 'Created' }, waiting: { bn: 'সংযোগের অপেক্ষায়', en: 'Waiting for connection' }, submitted: { bn: 'জমা হয়েছে', en: 'Submitted' }, received: { bn: 'কন্ট্রোল রুম পেয়েছে', en: 'Received' },
  assigned: { bn: 'উদ্ধারকারী ঠিক হয়েছে', en: 'Assigned' }, accepted: { bn: 'উদ্ধারকারী কাজ নিয়েছেন', en: 'Accepted' }, rescue: { bn: 'উদ্ধার চলছে', en: 'Rescue in progress' }, resolved: { bn: 'উদ্ধার শেষ', en: 'Resolved' }, cancelled: { bn: 'বাতিল', en: 'Cancelled' },
}
export function sosPhase(o: { received: boolean; cancelled?: boolean; online: boolean }, s: Seen | undefined): Phase {
  if (o.cancelled) return 'cancelled'
  const x = sosState(o.received, s)
  if (x === 'saved') return o.online ? 'created' : 'waiting'
  if (x === 'closed') return 'cancelled'
  if (x === 'sent') return 'submitted'
  if (x === 'review') return 'received'
  if (x === 'done') return 'resolved'
  // "On the way" and "arrived" are the rescue itself. Before that a team was chosen, and then it said yes.
  return s?.job?.status === 'approved' ? (s.job.accepted ? 'accepted' : 'assigned') : 'rescue'
}

export type Notice = { id: string; kind: 'sos' | 'alert' | 'family' | 'system'; at: string; bn: string; en: string; subBn?: string; subEn?: string; href: string; mode: Mode; read: boolean; bad?: boolean }
export type PublicFacts = {
  shelters: { id: string; name: string; lat: number; lng: number; has_medical: boolean; free: number }[]
  road_blocks: { id: string; lat: number; lng: number; radius_m: number; affects: 'road' | 'water' | 'both'; label: string; marked_at: string }[]
  water_levels: { station: string; lat: number; lng: number; level_m: number; danger_m: number; measured_at: string; source_url: string | null }[]
  /** `sure` is how many of them somebody has confirmed. */
  areas: { union_id: string; count: number; sure?: number }[]
  alerts?: { id: string; level: 'info' | 'watch' | 'danger'; bn: string; en: string | null; union_ids: string[]; source: string | null; created_at: string; ends_at: string; title_bn?: string | null; title_en?: string | null; verified?: boolean | null; source_url?: string | null; steps_bn?: string | null; steps_en?: string | null }[]
  floods?: PublicFlood[]
  /** How many volunteers share their place now. */
  helpers?: number
}
export type PublicFlood = Pick<FloodMark, 'id' | 'level' | 'verified' | 'name' | 'lat' | 'lng' | 'radius_m' | 'union_id' | 'source' | 'source_url' | 'note' | 'marked_at'>
/** News about one SOS, once for each step that really happened. */
export function sosNotice(o: { id: string; short: string; mode: Mode; received_at: string | null }, s: Seen | undefined, now: string): Omit<Notice, 'read'> | null {
  const state = sosState(!!o.received_at, s), team = s?.job?.team?.name
  if (state === 'saved' || state === 'review') return null
  const base = { id: `sos:${o.id}:${state}`, kind: 'sos' as const, href: '/my', mode: o.mode, subBn: o.short, subEn: o.short, at: state === 'sent' ? o.received_at! : (s?.job?.updated_at ?? now) }
  if (state === 'sent') return { ...base, bn: 'কন্ট্রোল রুম আপনার SOS পেয়েছে', en: 'The control room has your SOS' }
  if (state === 'assigned') return { ...base, bn: `${team ?? 'একটি দল'} ঠিক করা হয়েছে`, en: `${team ?? 'A team'} is assigned to you` }
  if (state === 'moving') return { ...base, bn: `${team ?? 'দল'} কাজ শুরু করেছে`, en: `${team ?? 'The team'} is on this rescue` }
  if (state === 'done') return { ...base, bn: 'উদ্ধার শেষ হয়েছে', en: 'The rescue is complete' }
  return { ...base, bad: true, bn: 'কন্ট্রোল রুম এই SOS বন্ধ করেছে', en: 'The control room closed this SOS' }
}
/** Warnings for everybody, made only from facts the control room has entered. */
export function areaNotices(f: PublicFacts, mode: Mode): Omit<Notice, 'read'>[] {
  return [
    ...(f.alerts ?? []).map((a) => ({ id: `alert:${a.id}`, kind: 'alert' as const, bad: a.level === 'danger', at: a.created_at, href: '/floods', mode, bn: a.bn, en: a.en ?? a.bn, ...(a.source ? { subBn: `সূত্র: ${a.source}`, subEn: `Source: ${a.source}` } : {}) })),
    ...(f.floods ?? []).filter((x) => x.verified).map((x) => ({ id: `flood:${x.id}`, kind: 'alert' as const, bad: x.level === 'flooded', at: x.marked_at, href: '/floods', mode, bn: x.level === 'flooded' ? `${x.name}: পানিতে ডুবে আছে` : `${x.name}: পানি বাড়ছে`, en: x.level === 'flooded' ? `${x.name}: under water` : `${x.name}: the water is rising`, subBn: `সূত্র: ${x.source}`, subEn: `Source: ${x.source}` })),
    ...f.water_levels.filter((w) => w.level_m >= w.danger_m).map((w) => ({ id: `water:${w.station}:${w.measured_at}`, kind: 'alert' as const, bad: true, at: w.measured_at, href: '/map', mode, bn: `${w.station}: পানি বিপদসীমার উপরে`, en: `${w.station}: the river is above the danger level` })),
    ...f.road_blocks.map((b) => ({ id: `block:${b.id}`, kind: 'alert' as const, at: b.marked_at, href: '/map', mode, bn: b.affects === 'water' ? 'নৌপথ বন্ধ' : 'রাস্তা বন্ধ', en: b.affects === 'water' ? 'A waterway is blocked' : 'A road is blocked', subBn: b.label, subEn: b.label })),
  ]
}
/** Adds only what is new, newest first, and keeps the list short. */
export function addNotices(old: Notice[], fresh: (Omit<Notice, 'read'> | null)[]): Notice[] {
  const have = new Set(old.map((x) => x.id)), add = fresh.filter((x): x is Omit<Notice, 'read'> => !!x && !have.has(x.id)).map((x) => ({ ...x, read: false }))
  return add.length ? [...add, ...old].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60) : old
}

/** Messages that still count here. One without unions is for all of Feni, and one we cannot place is shown rather than hidden. */
export const alertsFor = (list: PublicFacts['alerts'], union: string | null | undefined, now: number) =>
  (list ?? []).filter((a) => Date.parse(a.ends_at) > now && (!union || (a.union_ids.length ? a.union_ids.includes(union) : !unionById(union)?.wide)))
    .sort((a, b) => ['danger', 'watch', 'info'].indexOf(a.level) - ['danger', 'watch', 'info'].indexOf(b.level) || b.created_at.localeCompare(a.created_at))

export type FloodState = 'danger' | 'watch' | 'normal' | 'unknown'
/** The flood line on the home page. An old reading is not a reading. */
export function floodState(levels: PublicFacts['water_levels'], now: number, maxHours = 12): { state: FloodState; at: PublicFacts['water_levels'][number] | null } {
  const fresh = levels.filter((w) => now - Date.parse(w.measured_at) < maxHours * 3600e3).sort((a, b) => b.level_m - b.danger_m - (a.level_m - a.danger_m))
  if (!fresh.length) return { state: 'unknown', at: null }
  const gap = fresh[0].level_m - fresh[0].danger_m
  return { state: gap >= 0 ? 'danger' : gap >= -0.5 ? 'watch' : 'normal', at: fresh[0] }
}

/** 01712-345678, the way numbers are written in Bangladesh. */
export function showPhone(s: string): string {
  const k = phoneKey(s)
  return k && k[0] === '1' ? `0${k.slice(0, 4)}-${k.slice(4)}` : s
}
export const isMobile = (s: string) => /^(?:\+?88)?01[3-9]\d{8}$/.test(latinDigits(s).replace(/[\s-]/g, ''))

export type FamilyKey = { code: string; token: string; mode: Mode; people: number; name: string; union_id: string }
/** The family QR. The part after # never leaves the phone, so no server sees it. */
export const packFamily = (h: FamilyKey) => `v1.${h.mode === 'drill' ? 'd' : 'l'}.${h.code}.${h.token}.${h.people}.${h.union_id}.${encodeURIComponent(h.name.slice(0, 40)).replace(/\./g, '%2E')}`
export function readFamily(s: string): FamilyKey | null {
  const p = s.split('.')
  if (p.length !== 7 || p[0] !== 'v1' || !/^[A-Z0-9-]{3,10}$/.test(p[2]) || !/^[\w-]{16,80}$/.test(p[3])) return null
  try { return { mode: p[1] === 'd' ? 'drill' : 'live', code: p[2], token: p[3], people: Math.min(99, Math.max(1, Number(p[4]) || 1)), union_id: p[5].slice(0, 60), name: decodeURIComponent(p[6]).slice(0, 40) } } catch { return null }
}
