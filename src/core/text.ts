import { findPlace, inBangladesh, type Found } from './geo'
import type { Danger, Water } from './types'

const BN = '০১২৩৪৫৬৭৮৯'
export const latinDigits = (s: string) => s.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)))
export const banglaDigits = (s: string | number) => String(s).replace(/\d/g, (d) => BN[+d])
/** Last 10 digits, so +88017…, 88017… and 017… are the same phone. */
export const phoneKey = (s: string | null | undefined) => {
  const d = latinDigits(s ?? '').replace(/\D/g, '')
  return d.length >= 10 ? d.slice(-10) : null
}

export type Details = {
  people: number | null
  children: number | null
  elderly: number | null
  sick: number | null
  water_level: Water
  danger: Danger | null
  place: Found | null
}
export type SmsRead = Details & { ok: boolean; drill: boolean; code: string | null; fixed: boolean; rest: string }

export const WATER_WORDS = ['DRY', 'ANKLE', 'KNEE', 'WAIST', 'CHEST', 'ROOF'] as const

export type SmsFields = {
  code?: string | null; people?: number | null; children?: number | null; elderly?: number | null; sick?: number | null
  water?: Water; danger?: Danger | null; gps?: { lat: number; lng: number } | null; union?: string | null; drill?: boolean
}
/** Builds the one short SMS. Plain letters only, so it always fits in a single message. */
export function writeSms(f: SmsFields): string {
  const parts = [f.drill ? 'DRILL SOS' : 'SOS']
  if (f.code) parts.push(f.code)
  else if (f.gps) parts.push(`@${f.gps.lat.toFixed(4)},${f.gps.lng.toFixed(4)}`)
  else if (f.union) parts.push(f.union.toUpperCase().replace(/[^A-Z ]/g, ''))
  if (f.people) parts.push(`${f.people}P`)
  if (f.children) parts.push(`${f.children}C`)
  if (f.elderly) parts.push(`${f.elderly}E`)
  if (f.sick) parts.push(`${f.sick}S`)
  if (f.water != null) parts.push(WATER_WORDS[f.water])
  if (f.danger === 'drowning') parts.push('DROWNING')
  if (f.danger === 'building') parts.push('COLLAPSE')
  return parts.join(' ').slice(0, 160)
}

/** Reads our fixed format first. Anything else falls back to the word rules. */
export function readSms(body: string): SmsRead {
  const t = latinDigits(body).toUpperCase().replace(/\s+/g, ' ').trim()
  const drill = /^\W*(DRILL|TEST)\b/.test(t)
  // S0S and 5OS are typing slips. A plain 505 is a number, such as an amount of money.
  const m = t.match(/\b(?!505\b)[S5][O0][S5]\b/)
  const codeM = t.match(/\bR\s?[QO0]\s?-?\s?(\d{4,5})\b/)
  const code = codeM ? `RQ${codeM[1]}` : null
  const n = (re: RegExp) => { const x = t.match(re); return x ? Math.min(500, +x[1]) : null }
  const word = WATER_WORDS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(t))
  const gpsM = t.match(/@?\s?(2[0-6]\.\d{2,6})\s?[, ]\s?((?:8[89]|9[0-2])\.\d{2,6})/)
  let place: Found | null = null
  if (gpsM) {
    const p = { lat: +gpsM[1], lng: +gpsM[2] }
    if (inBangladesh(p)) place = { ...p, radius_m: 60, source: 'gps', union_id: '', name: '' }
  }
  const loose = readText(body)
  const fixed = !!m && (!!code || !!gpsM || /\b\d+\s?P\b/.test(t))
  return {
    ok: !!m || !!code || loose.danger !== null,
    drill, code, fixed,
    people: n(/\b(\d+)\s?P\b/) ?? loose.people,
    children: n(/\b(\d+)\s?C\b/) ?? loose.children,
    elderly: n(/\b(\d+)\s?E\b/) ?? loose.elderly,
    sick: n(/\b(\d+)\s?S\b/) ?? loose.sick,
    water_level: word >= 0 ? (word as Water) : loose.water_level,
    danger: loose.danger ?? (m || code ? 'trapped' : null),
    place: place ?? loose.place,
    rest: body,
  }
}

const NUM: Record<string, number> = {
  ek: 1, dui: 2, tin: 3, char: 4, chaar: 4, pach: 5, panch: 5, choy: 6, chhoy: 6, shat: 7, sat: 7, aat: 8, noy: 9, dosh: 10, baro: 12, bish: 20,
  এক: 1, একজন: 1, দুই: 2, দুইজন: 2, তিন: 3, তিনজন: 3, চার: 4, চারজন: 4, পাঁচ: 5, পাঁচজন: 5, ছয়: 6, ছয়জন: 6, সাত: 7, সাতজন: 7, আট: 8, আটজন: 8, নয়: 9, দশ: 10, দশজন: 10, বারো: 12, বিশ: 20,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  egaro: 11, তেরো: 13, এগারো: 11, এগারোজন: 11, চৌদ্দ: 14, পনেরো: 15, পনেরোজন: 15, ষোলো: 16, আঠারো: 18, পঁচিশ: 25, ত্রিশ: 30,
}
const has = (t: string, latin: RegExp, bangla: string[]) => latin.test(t) || bangla.some((b) => t.includes(b))
/** "কেউ অসুস্থ নেই" and "no one sick" must not count as sick people. */
const denied = (t: string, words: string) =>
  new RegExp(`(?:${words})[\\p{L}\\p{M}]*(?:\\s+[\\p{L}\\p{M}]+)?\\s+(?:nai|nei|নেই|নাই|নয়)(?![\\p{L}\\p{M}])|\\b(?:no one|nobody|no)\\s+(?:is\\s+)?(?:${words})`, 'u').test(t)

/** The word and the refusal must stand next to each other, so "no boat came, we need help" stays a call for help. */
const NO_NEED = /(?:help|sahajjo|shahajjo|boat|nouka|rescue|uddhar|সাহায্য|নৌকা|উদ্ধার)[\p{L}\p{M}]*\s+(?:ar\s+|আর\s+)?(?:lagbe na|lagbena|dorkar nai|dorkar nei|লাগবে না|লাগবেনা|দরকার নাই|দরকার নেই)|\b(?:no|not|don'?t|do not)\s+need\s+(?:any\s+|a\s+)?(?:help|boat|rescue)|\bno (?:help|boat|rescue) (?:is )?needed|\b(?:everyone|everybody|we) (?:is|are) safe|sobai nirapod|want to (?:volunteer|help)|volunteer (?:korte|hote)|স্বেচ্ছাসেবক|nirapode achi|নিরাপদে আছি|সবাই নিরাপদ/u

/** Our own keyword rules for Bangla, Banglish and English. Used when Gemini is not there. */
export function readText(raw: string): Details {
  let t = latinDigits(raw).normalize('NFC').toLowerCase()
  t = t.replace(/(?:\+?88)?01\d{9}\b/g, ' ')
  const said = t
  t = t.replace(/[\p{L}\p{M}]+/gu, (w) => (NUM[w] ? `${NUM[w]}${/জন$/.test(w) ? ' জন' : ''}` : w))
  const count = (after: string) => {
    const m = t.match(new RegExp(`(\\d+)\\s*(?:ta|ti|টা|টি|জন|jon)?\\s*(?:choto|small|ছোট|old|young)?\\s*(?:${after})`, 'u'))
    return m ? Math.min(500, +m[1]) : null
  }
  const some = (n: number | null, present: boolean) => n ?? (present ? 1 : null)
  const people = count('jon|jn|জন|people|persons?|manush|মানুষ|family members|members|লোক|lok|of us|bhai bon|ভাই বোন|ভাইবোন|p\\b') ?? (/\bcouple\b|\bdompoti\b|দম্পতি/.test(t) ? 2 : null)
  const childW = 'baccha|bacha|bacca|shishu|child|kid|bab(?:y|ies)|বাচ্চা|শিশু'
  const oldW = 'briddho|briddha|boyoshko|elder|old (?:man|woman|people)|বৃদ্ধ|বয়স্ক|বৃদ্ধা'
  const sickW = 'osustho|oshustho|asustho|rogi|sick|ill\\b|injur|ahoto|pregnant|গর্ভবতী|অসুস্থ|রোগী|আহত'
  const children = some(count(childW), new RegExp(childW, 'u').test(t) && !denied(said, childW))
  const elderly = some(count(oldW), new RegExp(oldW, 'u').test(t) && !denied(said, oldW))
  const sick = denied(said, sickW) ? null : some(count(sickW), new RegExp(sickW, 'u').test(t))

  // A pain in the chest says nothing about the water.
  const pain = /(?:বুক|buk|chest)[\p{L}\p{M}]*\s+(?:[\p{L}\p{M}]+\s+)?(?:ব্যথা|ব্যাথা|betha|batha|pain)/gu, hurts = pain.test(t)
  t = t.replace(pain, ' ')
  let water_level: Water = null
  if (has(t, /\bmatha(?:r)? (?:s(?:h)?om+an|porjonto|upor|upore)\b|\bover (?:my|our|his|her) heads?\b/, ['মাথা সমান', 'মাথার উপর', 'মাথার ওপর'])) water_level = 5
  else if (has(t, /\b(roof|chad|chade|chaad|chader|chal(?! (?:o |ar )?(?:dal|nai|nei|shesh|sesh|lagbe|kinte))|chaler|tiner chal|rooftop)\b/, ['ছাদ', 'চালে', 'চালের', 'টিনের চাল'])) water_level = 5
  else if (has(t, /\b(chest|neck|buk|buker|gola|golay|shoulder)\b/, ['বুক', 'গলা', 'কাঁধ'])) water_level = 4
  else if (has(t, /\b(waist|komor|komore|hip)\b/, ['কোমর'])) water_level = 3
  else if (has(t, /\b(knee|hatu|hatur|haatu)\b/, ['হাঁটু', 'হাটু'])) water_level = 2
  else if (has(t, /\b(ankle|gorali|goda|paer pata|payer pata)\b/, ['গোড়ালি', 'গোড়ালি', 'পায়ের পাতা', 'পায়ের পাতা'])) water_level = 1

  // "পানি ভেঙে হাঁটছি" is walking through water, and a broken road or bridge is not a falling house.
  const house = t.replace(/(?:পানি|pani|bridge|ব্রিজ|সেতু|রাস্তা|rasta|road|সড়ক|সাঁকো|shako)[\p{L}\p{M}]*\s+(?:ভেঙে|ভেঙ্গে|venge|bhenge)/gu, ' ')
  let danger: Danger | null = null
  if (has(t, /\b(drown\w*|du(?:i)?b\w* ja(?:cch|it|b|i|y|cc)\w*|dubtese|dubtache|bhese|veshe|swept|washed away|capsiz\w*|(?:nouka|boat|trawler) (?:dub\w*|ulte|ulta\w*|sank|sunk)|srote (?:\w+ )?(?:niye|tene))\b/, ['ডুবে যা', 'ডুইবা যা', 'ডুইব্যা যা', 'ডুবি যা', 'ডুবতে', 'ভেসে', 'নৌকা ডুব', 'নৌকাডুবি', 'নৌকা উল্ট', 'ট্রলার ডুব', 'স্রোতে'])) danger = 'drowning'
  else if (has(t, /\b(?:pa|hat|haat|matha|har|haar|komor|leg|arm|bone) (?:\w+ )?(?:bhenge|venge|fete|fracture\w*|broken)\b|\bbroken (?:leg|arm|bone)\b/, ['পা ভেঙ', 'হাত ভেঙ', 'হাড় ভেঙ', 'মাথা ফেটে'])) danger = 'medical'
  else if (has(house, /\b(collaps\w*|bhenge|venge|dhose|dhosh|(?:wall|roof|house) (?:\w+ )?(?:fell|fallen|falling|crack\w*|leaning)|(?:de(?:y|w)al|ghor|chal) (?:\w+ )?(?:pore|hele)|chapa por\w*)\b/, ['ভেঙে', 'ভেঙ্গে', 'ধসে', 'খুঁটি নড়', 'খুঁটি নড়', 'গলে পড়', 'দেয়াল পড়', 'দেওয়াল পড়', 'ঘর পড়ে', 'ঘর হেলে', 'চাপা পড়'].map((x) => x.normalize('NFC')))) danger = 'building'
  else if (sick || hurts || has(t, /\b(insulin|oxygen|unconscious|breath\w*|sh?ash (?:nite|kosto|koshto)|medicine|oshudh|osudh|doctor|bleeding|snake|shap|sape|stroke|heart|buke betha|chest pain|deliver\w*|labou?r pain|prosh?ob|shock|electrocut\w*|bidd?ut\w*|khichuni|seizure|fever|jor)\b/, ['স্ট্রোক', 'হার্ট', 'বুকে ব্যথা', 'প্রসব', 'ডেলিভারি', 'শক খা', 'শক কর', 'বিদ্যুৎস্পৃষ্ট', 'জ্ঞান না', 'জ্ঞান নে', 'খিঁচুনি', 'জ্বর', 'ওষুধ', 'ঔষধ', 'ডাক্তার', 'ইনসুলিন', 'অক্সিজেন', 'শ্বাস', 'অজ্ঞান', 'রক্ত', 'সাপ'])) danger = 'medical'
  else if (has(t, /\b(trapped|stuck|atka\w*|atke|uddhar|rescue|sos|help|gach e|gache|in a tree|on a tree|bachan|bachao|bachaw|shahajjo|sahajjo|boat|nouka|(?:cannot|can'?t|can not) (?:get out|leave|go out)|ber (?:hote|howar)|rasta (?:nai|nei|bondho))\b/, ['বের হতে', 'বের হওয়ার', 'আটকা', 'আটকে', 'উদ্ধার', 'বাঁচান', 'বাচান', 'সাহায্য', 'নৌকা', 'পানিবন্দি', 'গাছে উঠ', 'গাছের উপর'])) danger = 'trapped'
  else if (has(t, /\b(food|khabar|khawar|hungry|relief|tran|kheye nai|khai nai|khaini|na kheye|starving|chal (?:o |ar )?dal)\b/, ['চাল ডাল', 'চাল-ডাল', 'কিছু খায়', 'চুলা জ্বলে', 'খাবার', 'ত্রাণ', 'বিশুদ্ধ পানি', 'খাই নাই', 'খাইনি', 'না খেয়ে', 'না খেয়ে'])) danger = 'food'
  // "No help needed" or "we do not need a boat" is good news, not a call for help.
  if (danger === 'trapped' && NO_NEED.test(said)) danger = null
  if (!danger && water_level != null && water_level >= 3) danger = 'trapped'
  if (!danger && has(t, /\b(fire|agun)\b/, ['আগুন'])) danger = 'other'

  return { people, children, elderly, sick, water_level, danger, place: findPlace(raw) }
}

/** Removes phone numbers and names before any text leaves our server. */
export function hidePrivate(raw: string, knownNames: (string | null | undefined)[] = []): string {
  let s = raw.replace(/(?:\+?(?:88|৮৮))?[\s-]?[0০][\s-]?[1১](?:[\s-]?[0-9০-৯]){9}/g, '[phone]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
  s = s.replace(/\b[Rr][Qq]\s?\d{4,5}\b/g, '[id]')
  for (const n of knownNames) {
    if (!n) continue
    for (const part of n.split(/\s+/)) if (part.length > 2) s = s.replaceAll(new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[name]')
  }
  const w = '[\\p{L}\\p{M}.]+'
  s = s.replace(new RegExp(`((?:my name is|name\\s*[:\\-]|amar nam|amar naam|আমার নাম|নাম\\s*[:\\-]))\\s*${w}(?:\\s+(?!from|theke|থেকে|ekhane|এখানে)${w}){0,2}`, 'giu'), '$1 [name]')
  s = s.replace(new RegExp(`\\b(?:Md|Mohammad|Mohammed|Mst|Mrs?|Dr)\\.?\\s+${w}(?:\\s+[A-Z]${w})?`, 'gu'), '[name]')
  s = s.replace(new RegExp(`(?:মোঃ|মো\\.|মোসাঃ|জনাব)\\s*${w}(?:\\s+${w})?`, 'gu'), '[name]')
  return s
}

const words = (s: string) => new Set(s.toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 2))
/** Shared words between two messages, 0 to 1. null when it cannot be compared. */
export function textLikeness(a: string, b: string): number | null {
  const A = words(a), B = words(b)
  if (A.size < 4 || B.size < 4) return null
  const bangla = (s: string) => /[\u0980-\u09ff]/.test(s)
  if (bangla(a) !== bangla(b)) return null
  let n = 0
  for (const w of A) if (B.has(w)) n++
  return n / (A.size + B.size - n)
}
