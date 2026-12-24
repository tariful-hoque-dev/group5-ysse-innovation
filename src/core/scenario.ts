import { UNIONS } from './geo'
import { newId } from './id'
import { emptyWorld, type Household, type Mode, type Report, type Resource, type Shelter, type Team, type World } from './types'

/** A prepared story for practice. Every name, phone and home here is made up. */
const U = (id: string) => UNIONS.find((u) => u.id === id)!
const spot = (id: string, n: number, e: number) => ({ lat: U(id).lat + n / 111320, lng: U(id).lng + e / 102500 })
const home = (code: string, union: string, n: number, e: number, head: string, people: number, children = 0, elderly = 0, sick = 0) => ({ code, union, n, e, head, people, children, elderly, sick })
const HOMES = [
  home('RQ4821', 'fulgazi', 900, -600, 'করিম মিয়া', 6, 2), home('RQ4822', 'fulgazi', 1100, -450, 'সালেহা বেগম', 4, 1, 1), home('RQ4830', 'fulgazi', -1500, 800, 'আবুল কাশেম', 8, 3, 1),
  home('RQ5107', 'munshirhat', 600, 500, 'জাহানারা', 5, 2, 0, 1), home('RQ5110', 'munshirhat', -700, -300, 'রফিক উল্লাহ', 7, 2, 2), home('RQ5122', 'munshirhat', 1300, 100, 'শিরিন আক্তার', 3, 1),
  home('RQ6201', 'chithalia', 1200, 900, 'মনির হোসেন', 9, 4, 1), home('RQ6202', 'chithalia', -900, -1200, 'হাসিনা বেগম', 2, 0, 2), home('RQ6203', 'chithalia', 100, 700, 'নুরুল ইসলাম', 5, 1), home('RQ6204', 'chithalia', 1700, -200, 'বিবি মরিয়ম', 6, 3),
  home('RQ7311', 'mirzanagar', -600, 400, 'ইউসুফ আলী', 7, 2, 1), home('RQ7312', 'mirzanagar', 800, -500, 'ফাতেমা', 4, 2), home('RQ7313', 'mirzanagar', 300, 1100, 'কামাল উদ্দিন', 6, 1), home('RQ7314', 'mirzanagar', -1200, -700, 'রহিমা খাতুন', 3, 0, 1), home('RQ7315', 'mirzanagar', 1500, 200, 'দেলোয়ার', 5, 2),
  home('RQ8040', 'anandapur', 200, -400, 'লিপি রানী', 5, 2), home('RQ8055', 'darbarpur', -300, 300, 'আবদুল হাই', 6, 1, 1),
]
export function drillBase(mode: Mode, now: string): World {
  const w = emptyWorld(mode), v = 1
  const team = (name: string, kind: Team['kind'], capacity: number, at: { lat: number; lng: number }, can_treat = false): Team => ({ id: newId(), mode, name, kind, capacity, ...at, status: 'free', phone: '01700000000', can_treat, version: v })
  w.teams = [
    team('নৌকা ১', 'boat', 10, spot('fulgazi', 200, 300), true), team('নৌকা ২', 'boat', 8, spot('munshirhat', -300, 200)), team('নৌকা ৩', 'boat', 6, spot('parshuram-municipality', 0, -300), true),
    team('নৌকা ৪', 'boat', 12, spot('chithalia', -1500, 300)), team('ট্রাক ১', 'truck', 20, spot('feni-municipality', 0, 0)), team('অ্যাম্বুলেন্স', 'ambulance', 3, spot('chhagalnaiya-municipality', 0, 0), true),
  ]
  const kit = (t: Team, qty: number): Resource => ({ id: newId(), mode, kind: 'medkit', name: 'ফার্স্ট এইড বাক্স', qty, team_id: t.id, lat: null, lng: null, status: 'ready', version: v })
  const box = (kind: Resource['kind'], name: string, qty: number): Resource => ({ id: newId(), mode, kind, name, qty, team_id: null, ...spot('feni-municipality', 200, 0), status: 'ready', version: v })
  w.resources = [kit(w.teams[0], 2), kit(w.teams[2], 1), kit(w.teams[5], 4), box('ors', 'খাবার স্যালাইন', 400), box('lifejacket', 'লাইফ জ্যাকেট', 60), box('water', 'বিশুদ্ধ পানি (লিটার)', 900), box('food', 'শুকনা খাবার (প্যাকেট)', 300)]
  w.organizations = [{ id: newId(), mode, name: 'মহড়া স্বেচ্ছাসেবক সংঘ', kind: 'volunteer', phone: '01700000000', verified: true, created_at: now }, { id: newId(), mode, name: 'মহড়া ত্রাণ দল', kind: 'ngo', phone: null, verified: false, created_at: now }]
  const sh = (name: string, at: { lat: number; lng: number }, capacity: number, occupied: number, has_medical = false): Shelter => ({ id: newId(), mode, name, ...at, capacity, occupied, reserved: 0, status: 'open', has_medical, version: v })
  w.shelters = [
    sh('ফুলগাজী আশ্রয়কেন্দ্র', spot('fulgazi', -400, 900), 120, 86), sh('মুন্সীরহাট স্কুল ভবন', spot('munshirhat', -900, 700), 60, 52), sh('পরশুরাম কলেজ', spot('parshuram-municipality', 300, 200), 200, 74, true), sh('ফেনী সদর কেন্দ্র', spot('feni-municipality', 500, 300), 400, 150, true),
  ]
  w.households = HOMES.map((h, k): Household => ({
    id: newId(), mode, code: h.code, head_name: h.head, phone: `0170000${String(1000 + k)}`, email: null, contact_name: 'মহড়ার যোগাযোগ', contact_phone: `0180000${String(1000 + k)}`, people: h.people, children: h.children, elderly: h.elderly, sick: h.sick,
    ...spot(h.union, h.n, h.e), radius_m: 40, union_id: h.union, address: null, has_push: k % 3 !== 0, last_answer: null, last_answer_at: null, created_by: null, created_at: now,
  }))
  const level = (station: string, at: { lat: number; lng: number }, level_m: number, danger_m: number) => ({ id: newId(), mode, station, ...at, level_m, danger_m, measured_at: now, source_url: null, entered_by: 'মহড়া' })
  // Practice numbers, not real measurements.
  w.water_levels = [level('Muhuri (Drill)', spot('parshuram-municipality', 0, 0), 13.9, 12.55), level('Feni (Drill)', spot('subhapur', 0, 0), 7.1, 7.6)]
  return w
}

export type Event = { min: number; tip?: { bn: string; en: string } } & ({ sms: { sender: string; body: string } } | { report: Partial<Report> & { channel: Report['channel'] } })
const gps = (id: string, n: number, e: number) => ({ ...spot(id, n, e), radius_m: 40, loc_source: 'gps' as const })
const phone = (k: number) => `0170000${1000 + k}`
export const DRILL_STORY: Event[] = [
  { min: 1, sms: { sender: phone(0), body: 'SOS RQ4821 6P 2C ROOF' }, tip: { bn: 'করিম মিয়ার SMS এসেছে। আইডি থাকায় বাড়ির জায়গা জানা।', en: 'An SMS arrives. The ID gives the exact home.' } },
  { min: 2, report: { channel: 'app', ...gps('munshirhat', 620, 540), people: 5, children: 2, sick: 1, water_level: 4, danger: 'medical', phone: '01911000001' } },
  { min: 4, report: { channel: 'social', raw_text: 'ফুলগাজীতে অনেক মানুষ ছাদে আটকা, দ্রুত নৌকা পাঠান, শেয়ার করুন সবাই', device_id: 'fb-1' }, tip: { bn: 'ফেসবুকের পোস্ট (Simulated): জায়গা অস্পষ্ট, উৎসও দুর্বল।', en: 'A Facebook post (Simulated): vague place, weak source.' } },
  { min: 5, report: { channel: 'app', ...gps('fulgazi', 930, -560), people: 6, water_level: 5, danger: 'trapped', phone: '01911000002' }, tip: { bn: 'একই বাড়ির আরেকটি রিপোর্ট। আগের ঘটনার সাথে জুড়ে গেল।', en: 'A second report of the same home joins the first incident.' } },
  { min: 6, report: { channel: 'social', raw_text: 'ফুলগাজীতে অনেক মানুষ ছাদে আটকা, দ্রুত নৌকা পাঠান, শেয়ার করুন সবাই', device_id: 'fb-2' }, tip: { bn: 'হুবহু কপি করা পোস্ট। এটি আলাদা প্রমাণ নয়।', en: 'A copied post. It is not new evidence.' } },
  { min: 8, report: { channel: 'volunteer', ...gps('chithalia', 1230, 940), people: 9, children: 4, elderly: 1, water_level: 5, danger: 'drowning', raw_text: 'নদীর পাড় ভেঙে পানি ঢুকছে, ঘর ডুবে যাচ্ছে', phone: '01911000003' } },
  { min: 10, sms: { sender: phone(4), body: 'sos rq5110 7p 2c waist' } },
  { min: 11, report: { channel: 'app', raw_text: 'Lemua te 3 jon, khabar nai 2 din dhore', people: 3, danger: 'food', phone: '01911000004' } },
  { min: 13, sms: { sender: '01911000005', body: 'SOS RQ9999 4P' }, tip: { bn: 'অচেনা আইডি। বার্তাটি ফেলা হয়নি, ইনবক্সে মানুষ দেখবে।', en: 'Unknown ID. It is not dropped; a person looks at it in the inbox.' } },
  { min: 14, report: { channel: 'app', ...gps('chithalia', -880, -1180), people: 2, elderly: 2, water_level: 3, danger: 'trapped', phone: '01911000006' } },
  { min: 16, report: { channel: 'app', ...gps('chithalia', 1300, 1290), people: 8, water_level: 4, danger: 'trapped', phone: '01911000007' }, tip: { bn: 'সম্ভবত আগের ঘটনাই, তবে নিশ্চিত নয়। মানুষ ঠিক করবে।', en: 'Probably the same incident, but not certain. A person decides.' } },
  { min: 18, report: { channel: 'app', ...gps('kazirbag', 300, 200), people: 14, children: 5, water_level: 2, danger: 'trapped', phone: '01911000008' } },
  { min: 20, report: { channel: 'social', raw_text: 'সোনাগাজীতে ২০০ জন ডুবে যাচ্ছে!! সবাই শেয়ার করুন', people: 200, danger: 'drowning', device_id: 'fb-3' }, tip: { bn: 'বড় দাবি, কিন্তু কোনো প্রমাণ নেই। আগে ফোন করে নিশ্চিত হোন।', en: 'A big claim with no proof. Call to verify first.' } },
  { min: 23, sms: { sender: phone(3), body: 'SOS RQ5107 5P 2C 1S CHEST' } },
  { min: 26, report: { channel: 'qr', carried_by: 'boat', ...gps('mirzanagar', -580, 420), household_code: 'RQ7311', people: 7, children: 2, elderly: 1, water_level: 5, danger: 'trapped' }, tip: { bn: 'সিগন্যাল ছিল না। একটি নৌকা QR দিয়ে এই SOS বয়ে এনেছে।', en: 'There was no signal. A boat carried this SOS by QR.' } },
  { min: 30, report: { channel: 'app', ...gps('anandapur', 240, -380), people: 5, children: 2, water_level: 4, danger: 'building', phone: '01911000009', raw_text: 'ঘর ভেঙে পড়ছে' } },
  { min: 34, sms: { sender: '01911000010', body: 'SOS DARBARPUR 6P 1C CHEST' } },
  { min: 38, report: { channel: 'app', ...gps('munshirhat', -720, -330), people: 7, water_level: 4, danger: 'trapped', phone: phone(4) }, tip: { bn: 'RQ5110-এর পানি কোমর থেকে বুকে উঠেছে। অগ্রাধিকার বাড়ল।', en: 'At RQ5110 the water rose from waist to chest. The priority goes up.' } },
  { min: 44, report: { channel: 'call', ...gps('gmhat', 200, 100), people: 4, elderly: 2, water_level: 3, danger: 'trapped', raw_text: 'Simulated 999 call' } },
]
