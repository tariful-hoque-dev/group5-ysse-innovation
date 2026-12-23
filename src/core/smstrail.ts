import { isActive } from './allocate'
import { sosId } from './id'
import type { Sms, World } from './types'

/** The number of an SMS and of the report made from it are one and the same for people. */
export const smsId = (s: Pick<Sms, 'id' | 'report_id'>) => sosId(s.report_id ?? s.id)
export type SmsStep = 'arrived' | 'read' | 'map' | 'team' | 'safe'
export type SmsTrail = {
  id: string; done: Record<SmsStep, boolean>; closed: boolean; needsPerson: boolean
  /** Seconds between "sent" on the phone and "saved" here. Null when the phone gave no time. */
  delay: number | null
  reply: { state: 'sent' | 'failed'; at: string; by: string } | null
}
/** Where one SMS is now. Every step is read from what really happened, nothing is guessed. */
export function smsTrail(w: World, s: Sms): SmsTrail {
  const r = w.reports.find((x) => x.id === s.report_id), i = w.incidents.find((x) => x.id === r?.incident_id), id = smsId(s), names = [id, sosId(s.id)]
  const team = !!i && (i.status === 'rescued' || w.assignments.some((a) => a.incident_id === i.id && isActive(a)))
  const last = w.audit_log.filter((a) => a.target && names.includes(a.target) && a.action.startsWith('sms_reply_')).sort((a, b) => b.at.localeCompare(a.at))[0]
  const delay = r && s.via === 'forwarder' ? Math.max(0, Math.round((Date.parse(r.received_at) - Date.parse(s.received_at)) / 1000)) : null
  return {
    id, done: { arrived: true, read: s.status === 'read' || s.status === 'other', map: i?.lat != null, team, safe: i?.status === 'rescued' }, closed: i?.status === 'false' || s.status === 'other',
    needsPerson: s.status === 'person' || r?.status === 'person', delay, reply: last ? { state: last.action === 'sms_reply_sent' ? 'sent' : 'failed', at: last.at, by: last.actor } : null,
  }
}
/** Our answer in Banglish, so it fits one SMS and any phone can show it. It promises only what is already true. */
export function smsReply(w: World, s: Sms): string {
  const t = smsTrail(w, s), id = smsId(s)
  if (t.done.safe) return `ResQNet: ${id} shesh. Apnara nirapod bole lekha hoyeche. Abar bipod hole notun SOS din ba 999 e call korun.`
  if (t.done.team) return `ResQNet: ${id} peyechi. Uddhar dol thik kora hoyeche. Uchu jaygay thakun, phone chalu rakhun. Joruri: 999`
  if (t.done.map) return `ResQNet: ${id} peyechi. Dol khoja hocche. Uchu jaygay thakun, phone chalu rakhun. Joruri: 999`
  return `ResQNet: SMS peyechi. Apnara kothay? Union er nam ar kotojon manush likhe SMS din. Joruri: 999`
}
