import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { landing, mobile, phoneAddress, realMail, rough, shortName, weakPassword } from '@/core/account'
import { act, Refused } from '@/core/actions'
import { districtAt, DISTRICTS } from '@/core/districts'
import { inBangladesh } from '@/core/geo'
import { crosses, heading, readOsrm, readValhalla, shapesFor, straightWay, unpackLine, type Avoid } from '@/core/nav'
import { fitPeople, leastPeople } from '@/core/people'
import { PAPERS, readFeed } from '@/core/news'
import { findServices, isComplete, readServices, SERVICE_KINDS, serviceName, sourcePage } from '@/core/services'
import { NUMBERS } from '@/data/numbers'
import { menuOf, MORE, PARENT } from '@/ui/nav'
import { admin, Lab } from './helpers'

describe('numbers and passwords', () => {
  it.each([['01712345678', '01712345678'], ['+8801712345678', '01712345678'], ['০১৭১২-৩৪৫৬৭৮', '01712345678'], ['88 01712 345678', '01712345678'], ['0171234567', null], ['01212345678', null], ['', null]])('%s', (a, b) => expect(mobile(a)).toBe(b))
  it('a password needs letters and numbers and must not be the phone number', () => {
    for (const p of ['abc12', 'abcdefgh', '87654321', 'password1', 'x1712345678']) expect(weakPassword(p, '01712345678')).not.toBeNull()
    for (const p of ['nodi pani 42', 'নদীর পানি ৪২']) expect(weakPassword(p, '01712345678')).toBeNull()
  })
  it('an address made from a phone number is never shown as an e-mail', () => { expect(realMail(phoneAddress('01712345678'))).toBeNull(); expect(realMail('a@b.co')).toBe('a@b.co') })
  it('others see a short name and a rough place', () => { expect(shortName('  Karim Uddin Hossain ')).toBe('Karim H.'); expect(shortName('করিম')).toBe('করিম'); expect(rough(23.12678)).toBe(23.13) })
  it('each role has its own first page', () => expect((['admin', 'operator', 'volunteer', 'responder', 'citizen'] as const).map(landing)).toEqual(['/control', '/control', '/control', '/team', '/']))
})

describe('the menus', () => {
  const pages = (r: Parameters<typeof menuOf>[0]) => menuOf(r).all.map((x) => x.href)
  it('every link leads to a page that exists', () => {
    for (const r of [null, 'citizen', 'responder', 'volunteer', 'operator', 'admin'] as const) for (const h of [...pages(r), ...menuOf(r).bar.map((x) => x.href), ...MORE.map((x) => x.href)]) { const p = h.split('?')[0]; expect(existsSync(`src/app${p === '/' ? '' : p}/page.tsx`), h).toBe(true) }
  })
  it('every part of the control room and of the volunteer page is a part that the page knows', () => {
    const room = readFileSync('src/ui/desk/room.tsx', 'utf8').match(/const TABS = \[([^\]]+)\]/)![1], team = readFileSync('src/app/team/page.tsx', 'utf8').match(/const TABS = \[([^\]]+)\]/)![1]
    for (const h of [...pages('admin'), ...Object.keys(PARENT)]) if (h.startsWith('/control?tab=')) expect(room).toContain(`'${h.split('=')[1]}'`)
    for (const h of [...pages('responder'), ...Object.keys(PARENT)]) if (h.startsWith('/team?tab=')) expect(team).toContain(`'${h.split('=')[1]}'`)
  })
  it('a user and a volunteer never get a line to the control room, and an operator none to the accounts', () => {
    for (const r of [null, 'citizen', 'responder'] as const) expect(pages(r).some((x) => x.startsWith('/control'))).toBe(false)
    expect(pages('operator').some((x) => /users|volunteers/.test(x))).toBe(false); expect(pages('admin')).toEqual(expect.arrayContaining(['/control?tab=users', '/control?tab=volunteers']))
  })
  it('the bar of a phone has five places for everybody', () => { for (const r of [null, 'responder', 'volunteer', 'operator', 'admin'] as const) { expect(menuOf(r).bar).toHaveLength(5); expect(menuOf(r).bar.every(Boolean)).toBe(true) } })
  it('every page of the menus also opens without internet', () => { const sw = readFileSync('public/sw.js', 'utf8').match(/const PAGES = \[([^\]]+)\]/)![1]; for (const h of [...pages(null), ...pages('responder')]) expect(sw).toContain(`'${h.split('?')[0]}'`) })
})

describe('the emergency numbers', () => {
  it('each has a name, a use and the page it was read on', () => { expect(NUMBERS.length).toBeGreaterThan(5); for (const x of NUMBERS) { expect(x.no).toMatch(/^\d{3,5}$/); expect(x.bn && x.en).toBeTruthy(); expect(JSON.stringify(x)).toMatch(/https?:\/\//) } })
})

describe('hospitals, stations and shelters', () => {
  const all = readServices(JSON.parse(readFileSync('public/services.json', 'utf8')))
  it('every place is in Bangladesh, in a district, with its own number and a source', () => {
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length); expect(new Set(all.map((s) => s.district)).size).toBe(64)
    for (const s of all) if (!inBangladesh(s) || !SERVICE_KINDS.includes(s.kind) || !/^https:\/\//.test(sourcePage(s))) throw new Error(s.id)
  })
  it('the district of a place agrees with the map', () => { const off = all.filter((s) => { const d = districtAt(s); return d && d.id !== s.district }); expect(off.length / all.length).toBeLessThan(0.01) })
  it('finds by words in both languages, by kind and by district, the closest first', () => {
    const dhaka = DISTRICTS.find((d) => d.en === 'Dhaka')!, from = { lat: dhaka.at[0], lng: dhaka.at[1] }, x = findServices(all, { kinds: ['fire'], from, max: 5 })
    expect(x).toHaveLength(5); expect(x.every((s) => s.kind === 'fire')).toBe(true); expect([...x].sort((a, b) => a.m! - b.m!)).toEqual(x)
    expect(findServices(all, { text: 'medical college', district: dhaka.id }).length).toBeGreaterThan(0); expect(findServices(all, { text: 'মেডিকেল' }).length).toBeGreaterThan(0); expect(findServices(all, { text: 'zzqqzz' })).toEqual([])
    const far = findServices(all, { text: 'dhaka medical', from: { lat: 23.02, lng: 91.4 } }); expect(far[0].en.toLowerCase().startsWith('dhaka medical') || far[0].bn.startsWith('dhaka')).toBe(true); const near = findServices(all, { text: 'হাসপাতাল', from: { lat: 23.02, lng: 91.4 }, max: 20 }).map((x) => x.m!); expect(near).toEqual([...near].sort((a, b) => a - b))
  })
  it('a place without a name says so, and is not called complete', () => { const s = all.find((x) => !x.en && !x.bn)!; expect(serviceName(s, false)).toMatch(/name/i); expect(isComplete(s)).toBe(false) })
})

describe('the way to safety', () => {
  const a = { lat: 23.0, lng: 91.4 }, b = { lat: 23.1, lng: 91.4 }, wet = (x: Partial<Avoid> = {}): Avoid => ({ lat: 23.05, lng: 91.4, radius_m: 300, label: 'Area', kind: 'flood', ...x })
  it('a straight line has a distance but never a time or steps', () => { const w = straightWay(a, b); expect(w).toMatchObject({ by: 'line', minutes: null, steps: [] }); expect(w.m).toBeGreaterThan(11000); expect(heading(a, b).en).toBe('north') })
  it('tells which marked places a way goes through', () => { const l: [number, number][] = [[23, 91.4], [23.1, 91.4]]; expect(crosses(l, [wet(), wet({ lng: 91.5, label: 'Far' })]).map((x) => x.label)).toEqual(['Area']) })
  it('asks to avoid closed roads first, stays inside the limit of the service, and lets a person out of the water they stand in', () => {
    const s = shapesFor(a, b, [wet({ radius_m: 1400 }), wet({ radius_m: 100, kind: 'block', lat: 23.06 }), wet({ lat: 23.0, radius_m: 200 })]); expect(s.used).toBe(2); expect(s.polygons[0][0]).toEqual(s.polygons[0].at(-1))
    expect(shapesFor(a, b, Array.from({ length: 50 }, (_, k) => wet({ lat: 23.01 + k * 0.0015 }))).used).toBeLessThanOrEqual(5)
  })
  it('unpacks a packed line', () => expect(unpackLine('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]))
  it.each([{}, { trip: { legs: [{ shape: 5, maneuvers: [] }] } }, { trip: { summary: { length: 'x', time: 1 }, legs: [{ shape: '??', maneuvers: [] }] } }, null])('an unexpected answer is a fault, never a way: %j', (x) => { expect(() => readValhalla(x)).toThrow(); expect(() => readOsrm(x)).toThrow() })
})

describe('flood news', () => {
  const now = Date.parse('2026-12-25T06:00:00Z'), P = PAPERS.find((p) => p.id === 'star')!, item = (t: string, x: { d?: string; at?: string; link?: string } = {}) => `<item><title><![CDATA[${t}]]></title><description>${x.d ?? 'Bangladesh'}</description><link>${x.link ?? 'https://www.thedailystar.net/news/1'}</link><pubDate>${x.at ?? 'Thu, 24 Dec 2026 06:00:00 GMT'}</pubDate></item>`
  it('keeps a fresh headline about a flood here, with its district', () => { const [x] = readFeed(item('Flood in Feni: 300 families marooned'), P, now); expect(x).toMatchObject({ paper: 'star', districts: [DISTRICTS.find((d) => d.en === 'Feni')!.id] }) })
  it.each([['old', item('Flood in Feni', { at: 'Tue, 01 Dec 2026 06:00:00 GMT' })], ['another country', item('Flood in Texas', { d: 'United States' })], ['no flood', item('Cricket in Feni')], ['a singer', item('রেজওয়ানা চৌধুরী বন্যা', { d: 'বাংলাদেশ' })], ['a foreign link', item('Flood in Feni', { link: 'https://evil.example/x' })], ['a script link', item('Flood in Feni', { link: 'javascript:alert(1)' })], ['from the future', item('Flood in Feni', { at: 'Fri, 01 Jan 2027 06:00:00 GMT' })], ['broken', '<item><title>Flood']])('leaves out: %s', (_, xml) => expect(readFeed(xml, P, now)).toEqual([]))
  it('markup in a headline becomes plain text', () => expect(readFeed(item('<b>Flood</b> in Feni <img src=x onerror=alert(1)>'), P, now)[0].title).toBe('Flood in Feni'))
})

describe('floods and alerts of the control room', () => {
  const lab = new Lab(), at = { name: 'Bazar', lat: 23.1, lng: 91.4, radius_m: 900, level: 'flooded' as const, verified: true, source: 'FFWC' }, why = (f: () => unknown) => { try { f() } catch (e) { return e instanceof Refused ? e.en : 'other' } return '' }
  it('an area without a source is refused, and so is a verified alert', () => {
    expect(why(() => act(lab.w, { type: 'flood', row: { ...at, source: ' ' } }, admin, new Date().toISOString()))).toMatch(/comes from/)
    const a = { type: 'alert' as const, level: 'watch' as const, bn: 'পানি বাড়ছে', en: null, union_ids: [], hours: 3 }
    expect(why(() => act(lab.w, { ...a, source: null, verified: true }, admin, new Date().toISOString()))).toMatch(/source/); expect(why(() => act(lab.w, { ...a, source: null, verified: false }, admin, new Date().toISOString()))).toBe('')
  })
  it('a volunteer cannot mark an area', () => expect(why(() => act(lab.w, { type: 'flood', row: at }, { name: 'V', role: 'responder', team_id: null }, new Date().toISOString()))).not.toBe(''))
  it('an area can be verified later and ended', () => {
    lab.do({ type: 'flood', row: { ...at, verified: false } }); const f = lab.w.flood_marks[0]; expect(f.verified).toBe(false)
    lab.do({ type: 'flood', row: { id: f.id, verified: true } }); expect(lab.w.flood_marks[0]).toMatchObject({ id: f.id, verified: true, name: 'Bazar' }); lab.do({ type: 'end_flood', mark_id: f.id }); expect(lab.w.flood_marks[0].ended_at).not.toBeNull()
  })
})

describe('counting people', () => {
  it('the total can always go down, and only what no longer fits goes down with it', () => {
    expect(leastPeople({ children: 2, elderly: 2, sick: 1 })).toBe(5); expect(fitPeople(4, { children: 1, elderly: 1, sick: 3 })).toEqual({ children: 1, elderly: 1, sick: 2 })
    expect(fitPeople(3, { children: 3, elderly: 1, sick: 0 })).toEqual({ children: 2, elderly: 1, sick: 0 })
    expect(fitPeople(6, { children: 3, elderly: 1, sick: 2 })).toEqual({ children: 3, elderly: 1, sick: 2 })
    expect(fitPeople(0, { children: 3, elderly: 4, sick: 2 })).toEqual({ children: 0, elderly: 0, sick: 0 })
  })
  it('for every small family the parts fit the new total and never grow', () => {
    for (let c = 0; c < 6; c++) for (let e = 0; e < 6; e++) for (let s = 0; s < 6; s++) for (let t = 0; t < 12; t++) {
      const f = fitPeople(t, { children: c, elderly: e, sick: s }); expect(leastPeople(f)).toBeLessThanOrEqual(t); expect(f.children <= c && f.elderly <= e && f.sick <= s && Math.min(f.children, f.elderly, f.sick) >= 0).toBe(true)
    }
  })
})
