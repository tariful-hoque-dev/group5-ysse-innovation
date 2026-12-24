import { CONFIG } from './config'
import { distanceM } from './geo'
import { phoneKey, textLikeness, banglaDigits } from './text'
import type { Danger, Household, Incident, LatLng, Reason, Report, Team, Water, WaterLevel } from './types'
import type { Router } from './roads'

export const DANGER_LABEL: Record<Danger, { bn: string; en: string }> = {
  drowning: { bn: 'ডুবে যাওয়ার ঝুঁকি', en: 'Risk of drowning' },
  building: { bn: 'ঘর ভেঙে পড়ছে', en: 'House collapsing' },
  medical: { bn: 'রোগী বা আহত আছে', en: 'Sick or injured' },
  trapped: { bn: 'আটকা পড়েছে', en: 'Trapped' },
  food: { bn: 'খাবার বা পানি নেই', en: 'No food or water' },
  other: { bn: 'অন্য বিপদ', en: 'Other danger' },
}
export const WATER_LABEL = [
  { bn: 'পানি নেই', en: 'Dry' },
  { bn: 'গোড়ালি', en: 'Ankle' },
  { bn: 'হাঁটু', en: 'Knee' },
  { bn: 'কোমর', en: 'Waist' },
  { bn: 'বুক', en: 'Chest' },
  { bn: 'ছাদ', en: 'Roof' },
]
const hours = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 3600e3
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

export type Match = { score: number; reasons: Reason[]; sure: boolean; vague?: boolean }

/** How likely it is that a new report is about an incident we already have. */
export function matchScore(r: Report, inc: Incident, linked: Report[]): Match {
  const D = CONFIG.duplicate, W = D.weight
  const reasons: Reason[] = []
  const codes = new Set(linked.map((l) => l.household_code).filter(Boolean))
  if (r.household_code && codes.has(r.household_code))
    return { score: 1, sure: true, reasons: [{ key: 'same_id', bn: 'একই পরিবারের আইডি', en: 'Same household ID' }] }
  const phone = phoneKey(r.phone)
  const when = Math.min(hours(r.created_at, inc.last_report_at), hours(r.created_at, inc.first_report_at))
  if (r.lat == null || r.lng == null || inc.lat == null || inc.lng == null)
    return { score: phone && linked.some((l) => phoneKey(l.phone) === phone) ? 0.9 : 0, sure: false, reasons }
  const d = distanceM(r as LatLng, inc as LatLng), rr = r.radius_m ?? 60, ir = inc.radius_m ?? 60, wide = Math.max(rr, ir) > D.wideM
  if (phone && linked.some((l) => phoneKey(l.phone) === phone) && d < D.maxDistanceM + (wide ? Math.max(rr, ir) : 0) && r.channel !== 'volunteer' && r.channel !== 'call')
    return { score: 0.95, sure: true, reasons: [{ key: 'same_phone', bn: 'একই ফোন নম্বর', en: 'Same phone number' }] }

  if (r.text_key && r.channel === 'social' && linked.some((l) => l.channel === 'social' && l.text_key === r.text_key))
    return { score: 0.9, sure: true, reasons: [{ key: 'same_post', bn: 'হুবহু একই লেখা', en: 'Exactly the same words' }] }

  const vague = rr > D.vagueRadiusM || ir > D.vagueRadiusM
  const limit = D.zeroAtM + (vague ? 0 : Math.min(rr, ir))
  const dist = vague
    ? d <= rr + ir && !wide ? 0.55 : 0
    : clamp(1 - Math.max(0, d - D.sameSpotM) / (limit - D.sameSpotM), 0, 1)
  const time = clamp(1 - when / D.maxHours, 0, 1)
  const danger = !r.danger ? 0.5 : r.danger === inc.danger ? 1 : 0.35
  const like = Math.max(-1, ...linked.map((l) => textLikeness(r.raw_text, l.raw_text) ?? -1))
  const text = like < 0 ? 0.5 : clamp(like * 1.8, 0, 1)
  const both = r.people != null && inc.people_known
  const people = both ? Math.min(r.people!, inc.people) / Math.max(r.people!, inc.people, 1) : 0.5
  let score = W.distance * dist + W.time * time + W.danger * danger + W.text * text + W.people * people
  if (dist === 0) score = 0
  if (both && people < 0.5) score -= 0.15
  if (vague) score = Math.min(score, D.linkAt - 0.01)
  const otherHome = !!r.household_code && codes.size > 0
  if (otherHome) score = Math.min(score, D.reviewAt - 0.01)
  reasons.push(
    { key: 'distance', bn: `দূরত্ব ${banglaDigits(Math.round(d))} মিটার${vague ? ' (জায়গা অস্পষ্ট)' : ''}`, en: `${Math.round(d)} m apart${vague ? ' (vague location)' : ''}` },
    { key: 'time', bn: `${banglaDigits(Math.round(when * 60))} মিনিটের ব্যবধান`, en: `${Math.round(when * 60)} minutes apart` },
  )
  if (danger === 1) reasons.push({ key: 'danger', bn: 'একই ধরনের বিপদ', en: 'Same kind of danger' })
  else if (r.danger) reasons.push({ key: 'other_danger', bn: `বিপদ আলাদা: ${DANGER_LABEL[r.danger].bn} ও ${DANGER_LABEL[inc.danger].bn}`, en: `Different danger: ${DANGER_LABEL[r.danger].en.toLowerCase()} and ${DANGER_LABEL[inc.danger].en.toLowerCase()}` })
  if (both) reasons.push({ key: 'people', bn: `মানুষ: ${banglaDigits(r.people!)} ও ${banglaDigits(inc.people)}`, en: `People: ${r.people} and ${inc.people}` })
  if (like > 0.35) reasons.push({ key: 'text', bn: 'লেখা প্রায় একই', en: 'Very similar words' })
  if (otherHome) reasons.push({ key: 'other_home', bn: 'আলাদা নিবন্ধিত বাড়ি', en: 'Different registered homes' })
  if (dist === 0) reasons.push({ key: 'too_far', bn: 'এত দূরে হলে এক ঘটনা ধরা হয় না', en: 'Too far apart to be one incident' })
  return { score: clamp(score, 0, 1), reasons, sure: false, vague }
}

/** One person sending five messages is one source, not five. */
export const sourceKey = (r: Report) =>
  phoneKey(r.phone) ?? r.household_code ?? r.device_id ?? `${r.channel}:${r.id}`

export function reliability(inc: Incident, linked: Report[], homes: Map<string, Household>, levels: WaterLevel[], now: string) {
  const R = CONFIG.reliability, out: Reason[] = [{ key: 'start', points: R.start, bn: 'শুরুর মান', en: 'Starting value' }]
  const add = (key: string, points: number, bn: string, en: string) => out.push({ key, points, bn, en })
  const withCode = linked.filter((r) => r.household_code)
  if (withCode.length) {
    const known = withCode.filter((r) => homes.has(r.household_code!))
    if (!known.length) add('unknown_id', R.unknownId, 'এই আইডি নিবন্ধিত নয়', 'This ID is not registered')
    else {
      const wrong = known.every((r) => {
        const h = homes.get(r.household_code!)!, p = phoneKey(r.phone)
        return p != null && p !== phoneKey(h.phone) && p !== phoneKey(h.contact_phone)
      })
      if (wrong) add('id_phone', R.idPhoneMismatch, 'আইডির ফোন নম্বরের সাথে মেলে না', 'Phone does not match the registered ID')
      else add('registered', R.registeredId, 'নিবন্ধিত আইডি', 'Registered household ID')
    }
  }
  const sources = new Set(linked.filter((r) => !r.flags.includes('copied')).map(sourceKey)).size
  if (sources >= 2) add('two', R.secondSource, 'আলাদা আরেকজনও জানিয়েছে', 'A second, separate source agrees')
  if (sources >= 3) add('three', R.thirdSource, `মোট ${banglaDigits(sources)} জন আলাদা মানুষ জানিয়েছে`, `${sources} separate sources agree`)
  if (inc.loc_source === 'gps') add('gps', R.gps, 'ফোনের GPS আছে', 'Phone GPS location')
  if (linked.some((r) => r.channel === 'volunteer' || r.channel === 'call')) add('trusted', R.trustedChannel, 'স্বেচ্ছাসেবী বা অপারেটরের রিপোর্ট', 'From a volunteer or an operator')
  else if (linked.some((r) => r.channel === 'org' && r.flags.includes('org_verified'))) add('trusted', R.trustedChannel, 'যাচাই করা সংগঠনের রিপোর্ট', 'From an organisation we have checked')
  if (linked.some((r) => r.photo_path)) add('photo', R.photo, 'সাথে ছবি আছে (ছবি নিজে প্রমাণ নয়)', 'A photo came with it (a photo alone is not proof)')
  if (linked.length && linked.every((r) => r.channel === 'social')) add('social', R.socialPost, 'শুধু সোশ্যাল মিডিয়া থেকে পাওয়া', 'Only seen on social media')

  if (inc.lat != null && inc.water_level != null) {
    const near = levels
      .filter((l) => hours(l.measured_at, now) <= CONFIG.staleWaterHours)
      .map((l) => ({ l, d: distanceM(l, inc as LatLng) }))
      .filter((x) => x.d < 12000)
      .sort((a, b) => a.d - b.d)[0]
    if (near) {
      const over = near.l.level_m - near.l.danger_m
      if (over >= 0 && inc.water_level >= 2) add('water_fits', R.waterFits, `${near.l.station}-এ নদী বিপদসীমার উপরে`, `River at ${near.l.station} is above danger level`)
      if (over < -1 && inc.water_level >= 4) add('water_no', R.waterDoesNotFit, `${near.l.station}-এ নদী বিপদসীমার অনেক নিচে`, `River at ${near.l.station} is far below danger level`)
    }
  }
  if (linked.some((r) => r.flags.includes('location_mismatch'))) add('mismatch', R.locationMismatch, 'জায়গার তথ্য মেলে না', 'The location details do not agree')
  if (linked.some((r) => r.flags.includes('copied'))) add('copied', R.copiedText, 'হুবহু কপি করা লেখা', 'The same text was copied')
  // The same person writing again is an update, not a contradiction: rising water must never cost trust.
  const latest = <K extends 'people' | 'water_level'>(k: K) => {
    const m = new Map<string, Report>()
    for (const r of linked) if (r[k] != null) { const s = sourceKey(r), o = m.get(s); if (!o || o.created_at <= r.created_at) m.set(s, r) }
    return [...m.values()].map((r) => r[k] as number)
  }
  const ps = latest('people').filter((n) => n > 0), ws = latest('water_level')
  if ((ps.length > 1 && Math.max(...ps) / Math.min(...ps) > 2.5) || (ws.length > 1 && Math.max(...ws) - Math.min(...ws) >= 3))
    add('conflict', R.contradiction, 'রিপোর্টগুলোর তথ্যে অমিল আছে', 'The reports contradict each other')
  if (!ps.length && !ws.length) add('empty', R.noDetails, 'বিস্তারিত তথ্য নেই', 'No details given')
  // Without Gemini our word rules miss many emergencies. "Not understood" is not "not serious": a person has to read it.
  if (linked.some((r) => r.read_by === 'rules' && !r.danger && r.raw_text.trim().length > 12) && !linked.some((r) => r.danger || r.read_by === 'person') && inc.verify !== 'confirmed')
    add('unread', 0, 'লেখাটি মেশিন বুঝতে পারেনি। নিজে পড়ে দেখুন।', 'The machine did not understand the message. Please read it yourself.')
  if (inc.verify === 'confirmed') add('confirmed', R.confirmedByCall, 'কন্ট্রোল রুম নিশ্চিত করেছে', 'Confirmed by the control room')
  if (inc.verify === 'disputed') add('disputed', R.disputed, 'কন্ট্রোল রুম তথ্যে গরমিল পেয়েছে', 'The control room found that the facts do not agree')
  const total = clamp(Math.round(out.reduce((s, r) => s + (r.points ?? 0), 0)), 5, 99)
  return { value: total, reasons: out, sources }
}

type Judged = Pick<Incident, 'danger' | 'water_level'> & Partial<Pick<Incident, 'reliability_reasons'>>
/** Nobody knows yet what this message says. Until somebody has read it, it counts like people who are trapped. */
export const unread = (i: Judged) => i.danger === 'other' && !!i.reliability_reasons?.some((r) => r.key === 'unread')
export const severity = (inc: Judged) =>
  Math.max(1, CONFIG.priority.severity[unread(inc) ? 'trapped' : inc.danger] + (inc.water_level == null ? 0 : CONFIG.priority.water[inc.water_level]))
export const weightedPeople = (i: Pick<Incident, 'people' | 'children' | 'elderly' | 'sick'>, people = i.people, left = people) => {
  const P = CONFIG.priority, share = i.people ? Math.min(1, left / i.people) : 1, n = (x: number) => Math.min(x * share, people)
  return people + n(i.children) * P.child + n(i.elderly) * P.elderly + n(i.sick) * P.sick
}
export const waitFactor = (first: string, now: string) =>
  1 + Math.min(CONFIG.priority.waitCap, hours(first, now) * CONFIG.priority.waitPerHour)
export const chance = (rel: number) => clamp(rel / 100, 0.15, 0.99)
export const needsCall = (i: Pick<Incident, 'reliability' | 'verify'> & Partial<Judged>) => (i.danger != null && unread(i as Judged) && i.verify === 'none') || i.reliability < CONFIG.reliability.verifyBelow && (i.verify === 'none' || i.verify === 'disputed')
export type Band = 'critical' | 'high' | 'medium' | 'low'
export const BAND_LABEL: Record<Band, { bn: string; en: string }> = { critical: { bn: 'চরম', en: 'Critical' }, high: { bn: 'বেশি', en: 'High' }, medium: { bn: 'মাঝারি', en: 'Medium' }, low: { bn: 'কম', en: 'Low' } }
/** A name for the number. The order of the list always follows the number, never the name. */
export function band(i: Judged & Pick<Incident, 'priority'>): Band {
  const B = CONFIG.band, life = i.danger === 'drowning' || i.danger === 'building' || i.danger === 'medical' || (i.water_level ?? 0) >= 4
  return i.priority >= B.critical ? 'critical' : i.priority >= B.high || life ? 'high' : i.priority >= B.medium || unread(i) ? 'medium' : 'low'
}
/** One post saying "200 people" must not push real families down the list before anybody has checked it. */
export const counted = (i: Incident, left: number) => (needsCall(i) ? Math.min(left, CONFIG.priority.uncheckedPeople) : left)
/** chance × people × severity ÷ travel time, with extra weight for waiting. */
export const rawPriority = (i: Incident, minutes: number, now: string, people = i.people) =>
  (chance(i.reliability) * weightedPeople(i, counted(i, people), people) * severity(i) * waitFactor(i.first_report_at, now)) / (minutes + CONFIG.priority.fixedMinutes)
export const readable = (raw: number) => Math.round(100 * (1 - Math.exp(-raw / CONFIG.priority.scale)))

export function priority(i: Incident, router: Router, teams: Team[], now: string) {
  // How near help is, whatever the depth. Deep water rules out trucks, and a family must not fall
  // down the list because the water rose. Which team can really go is decided in the plan.
  const found = i.lat == null ? null : router.quickest(i as LatLng, null, teams)
  const minutes = found ?? CONFIG.priority.unknownTravelMinutes
  const left = Math.max(0, i.people - i.rescued_count)
  const raw = rawPriority(i, minutes, now, left)
  const wait = Math.round(hours(i.first_report_at, now) * 60)
  const extra = [
    i.children ? { bn: `${banglaDigits(i.children)} শিশু`, en: `${i.children} children` } : null,
    i.elderly ? { bn: `${banglaDigits(i.elderly)} বয়স্ক`, en: `${i.elderly} elderly` } : null,
    i.sick ? { bn: `${banglaDigits(i.sick)} অসুস্থ`, en: `${i.sick} sick` } : null,
  ].filter((x) => x != null)
  const reasons: Reason[] = [
    { key: 'chance', points: Math.round(chance(i.reliability) * 100), bn: 'সাহায্য সত্যিই দরকার হওয়ার সম্ভাবনা (%)', en: 'Chance that help is really needed (%)' },
    {
      key: 'people', points: left,
      bn: `মানুষ${i.people_known ? '' : ' (আনুমানিক)'}${counted(i, left) < left ? `, নিশ্চিত হওয়ার আগে ${banglaDigits(counted(i, left))} জন ধরা হয়েছে` : ''}${extra.length ? `: ${extra.map((e) => e.bn).join(', ')} বাড়তি গুরুত্ব পায়` : ''}`,
      en: `People${i.people_known ? '' : ' (our guess)'}${counted(i, left) < left ? `, counted as ${counted(i, left)} until somebody confirms` : ''}${extra.length ? `: ${extra.map((e) => e.en).join(', ')} add weight` : ''}`,
    },
    {
      key: 'severity', points: Math.round(severity(i) * 10) / 10,
      bn: `কতটা মারাত্মক: ${unread(i) ? 'এখনো জানা নেই, তাই আটকা পড়ার সমান ধরা হয়েছে' : DANGER_LABEL[i.danger].bn}, পানি ${i.water_level == null ? 'অজানা' : WATER_LABEL[i.water_level].bn}`,
      en: `How serious: ${unread(i) ? 'not known yet, so counted like trapped' : DANGER_LABEL[i.danger].en.toLowerCase()}, water ${i.water_level == null ? 'unknown' : WATER_LABEL[i.water_level].en.toLowerCase()}`,
    },
    {
      key: 'travel', points: Math.round(minutes),
      bn: found == null ? 'কোনো দল পৌঁছাতে পারছে না, তাই অনুমান (মিনিট)' : 'সবচেয়ে কাছের দল কত মিনিট দূরে',
      en: found == null ? 'No team can reach it, so this is a guess (minutes)' : 'How far the nearest team is (minutes)',
    },
    // The number belongs to the moment of counting. A case is counted again only when that moves it by 3 points or more.
    { key: 'wait', points: wait, bn: 'শেষ হিসাবের সময় কত মিনিট অপেক্ষা হয়েছিল', en: 'Minutes waited when this was last counted' },
  ]
  return { raw, value: readable(raw), reasons }
}
