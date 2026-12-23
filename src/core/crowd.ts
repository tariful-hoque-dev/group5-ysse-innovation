import { UNIONS, unionAt } from './geo'
import { blankReport } from './pipeline'
import type { Danger, Mode, Report, Water } from './types'

/** Small seeded random generator, so every test can be repeated exactly. */
export function seeded(seed: number) {
  let a = seed >>> 0
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]
  const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
  const id = () => { const h = () => Math.floor(r() * 65536).toString(16).padStart(4, '0'); return `${h()}${h()}-${h()}-4${h().slice(1)}-a${h().slice(1)}-${h()}${h()}${h()}` }
  return { r, pick, normal, id, int: (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1)) }
}
export type Truth = { id: string; lat: number; lng: number; union: string; danger: Danger; people: number; children: number; elderly: number; sick: number; water: Water; at: number }
export type Crowd = { reports: Report[]; truth: Truth[]; of: Map<string, string | null> }

const SAY: Record<Danger, readonly ((u: string, ub: string, p: number) => string)[]> = {
  trapped: [(u, b, p) => `${b} এ ${p} জন আটকা পড়েছে, নৌকা লাগবে`, (u, b, p) => `${u} te ${p} jon atke ache, pani barche`, (u, b, p) => `${p} people stuck on the roof at ${u}`, (u, b) => `${b}, চারদিকে পানি, বের হতে পারছি না`],
  drowning: [(u, b, p) => `${b} এ ঘরে পানি ঢুকে ${p} জন ডুবে যাচ্ছে`, (u, b, p) => `${u} e ${p} jon dube jacche taratari ashen`, (u, b, p) => `${p} people drowning at ${u}, hurry`],
  building: [(u, b, p) => `${b} এ ঘর ভেঙে পড়ছে, ভিতরে ${p} জন`, (u, b, p) => `${u} te ghor venge porche ${p} jon vitore`, (u, b, p) => `house collapsing in ${u}, ${p} inside`],
  medical: [(u, b, p) => `${b} এ ${p} জন, একজন অসুস্থ, ওষুধ দরকার`, (u, b, p) => `${u} te rogi ache, ${p} jon amra`, (u, b, p) => `pregnant woman at ${u}, ${p} people here`],
  food: [(u, b, p) => `${b} এ ${p} জন, দুই দিন খাবার নাই`, (u, b, p) => `${u} khabar pani nai ${p} jon`, (u, b, p) => `no food or water at ${u}, ${p} people`],
  other: [(u, b) => `${b} এ সাহায্য লাগবে`],
}
/** Made-up reports with a known answer: which report belongs to which real incident. */
export function crowd(seed: number, count: number, startIso: string, mode: Mode = 'drill', hours = 2): Crowd {
  const g = seeded(seed), start = Date.parse(startIso), reports: Report[] = [], truth: Truth[] = [], of = new Map<string, string | null>()
  const hot = [...UNIONS].sort((a, b) => b.lat - a.lat).slice(0, 24)
  const push = (r: Partial<Report>, t: Truth | null, at: number) => {
    const x = blankReport({ mode, channel: 'app', ...r, id: g.id(), created_at: new Date(at).toISOString(), received_at: new Date(at + g.int(5, 90) * 1000).toISOString() })
    reports.push(x); of.set(x.id, t?.id ?? null)
  }
  while (reports.length < count) {
    if (g.r() < 0.05) { // a false or empty alarm
      const u = g.pick(hot), p = g.int(20, 300)
      push({ channel: 'social', raw_text: `${u.bn} এ ${p} জন ডুবে যাচ্ছে সবাই শেয়ার করুন`, people: p, danger: 'drowning', device_id: `x${g.int(1, 1e9)}` }, null, start + g.r() * hours * 3600e3)
      continue
    }
    const u = g.pick(hot), ang = g.r() * 6.283, far = Math.sqrt(g.r()) * u.r * 0.7
    const lat = u.lat + (Math.cos(ang) * far) / 111320, lng = u.lng + (Math.sin(ang) * far) / 102500, in_ = unionAt({ lat, lng }) ?? u
    const danger = (['trapped', 'trapped', 'trapped', 'drowning', 'building', 'medical', 'medical', 'food'] as const)[g.int(0, 7)], people = Math.min(24, 2 + Math.floor(-Math.log(1 - g.r()) * 5))
    const water = (danger === 'food' ? g.int(1, 3) : danger === 'drowning' ? g.int(4, 5) : g.int(2, 5)) as Water
    const t: Truth = { id: g.id(), lat, lng, union: in_.id, danger, people, children: g.r() < 0.5 ? g.int(0, Math.min(5, people - 1)) : 0, elderly: g.r() < 0.35 ? 1 : 0, sick: danger === 'medical' ? 1 : g.r() < 0.1 ? 1 : 0, water, at: start + g.r() * hours * 3600e3 * 0.8 }
    truth.push(t)
    const copies = 1 + Math.min(6, Math.floor(-Math.log(1 - g.r()) * 1.6))
    let words = ''
    for (let k = 0; k < copies && reports.length < count; k++) {
      const at = t.at + (k ? g.r() ** 2 * 100 * 60e3 : 0), way = g.r(), seen = Math.max(1, Math.round(people * (1 + g.normal() * 0.18))), sameKind = g.r() < 0.82
      const d = sameKind ? danger : g.pick(['trapped', 'medical', 'food'] as const), w = g.r() < 0.75 ? (Math.max(0, Math.min(5, (water ?? 3) + (g.r() < 0.25 ? g.pick([-1, 1]) : 0))) as Water) : null
      const text = k && g.r() < 0.12 ? words : g.pick(SAY[d])(in_.en, in_.bn, seen)
      words ||= text
      const base = { people: g.r() < 0.85 ? seen : null, danger: d, water_level: w, children: k ? null : t.children || null, elderly: k ? null : t.elderly || null, sick: k ? null : t.sick || null, raw_text: g.r() < 0.6 ? text : '', phone: g.r() < 0.7 ? `017${String(g.int(0, 99999999)).padStart(8, '0')}` : null, device_id: `d${g.int(1, 1e9)}` }
      const near = (m: number) => ({ lat: lat + (g.normal() * m) / 111320, lng: lng + (g.normal() * m) / 102500 })
      if (way < 0.62) push({ ...base, channel: g.r() < 0.12 ? 'volunteer' : 'app', ...near(55), radius_m: g.int(10, 80), loc_source: 'gps' }, t, at)
      else if (way < 0.8) push({ ...base, channel: 'sms', raw_text: `SOS ${lat.toFixed(4)},${lng.toFixed(4)} ${seen}P`, ...near(40), radius_m: 60, loc_source: 'gps' }, t, at)
      else push({ ...base, channel: way < 0.9 ? 'social' : 'app', raw_text: text }, t, at)
    }
  }
  reports.sort((a, b) => a.created_at.localeCompare(b.created_at))
  return { reports, truth, of }
}
