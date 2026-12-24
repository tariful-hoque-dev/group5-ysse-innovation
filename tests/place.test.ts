import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { NO_PARTS, oneLine, ownParts, readAddress } from '@/core/address'
import { distanceM, unionAt } from '@/core/geo'
import { cleanReport } from '@/lib/clean'
import bd from '@/data/bd.json'
import { FLOODS } from '@/data/floods'
import { Lab, U, at } from './helpers'

vi.mock('server-only', () => ({}))
const limit = vi.hoisted(() => ({ ok: (_: string): boolean => true }))
vi.mock('@/lib/server/db', () => ({ withinLimit: async (k: string) => limit.ok(k) }))
const HERE = { lat: 23.1283, lng: 91.4371 }
const answer = { category: 'highway', type: 'residential', address: { house_number: '12/A', road: 'School Road', village: 'Darbarpur', county: 'Chhagalnaiya Upazila', state_district: 'Feni District', state: 'Chattogram Division', postcode: '3943', country: 'Bangladesh' } }

describe('the address of a chosen place', () => {
  it('shows only what the map service really says', () => {
    const p = readAddress(answer)!
    expect(p).toMatchObject({ road: 'School Road', house: '12/A', area: 'Darbarpur', district: 'Feni', division: 'Chattogram', postcode: '3943', road_no: null, ward: null })
    expect(readAddress({ address: { state: 'Dhaka Division' } })).toEqual({ ...NO_PARTS, division: 'Dhaka' })
    expect(readAddress({ error: 'Unable to geocode' })).toBeNull()
  })
  it('finds a road number only where one is written', () => {
    const no = (road: string, more = {}) => readAddress({ address: { road }, ...more })!.road_no
    expect([no('Road 12'), no('Road No. 7'), no('রোড নং ১২'), no('School Road'), no('Broadway 5th')]).toEqual(['12', '7', '১২', null, null])
    expect(no('Feni - Parshuram Road', { category: 'highway', extratags: { ref: 'Z1031' } })).toBe('Z1031')
    expect(no('Feni - Parshuram Road', { category: 'building', extratags: { ref: '5' } })).toBeNull()
  })
  it('takes union and upazila from our own official map, with no internet too', () => {
    const own = ownParts(HERE, 'en'), u = unionAt(HERE)!
    expect(own).toEqual({ union: u.en, upazila: u.upazila, district: 'Feni', division: 'Chattogram' })
    expect(ownParts({ lat: 23.78, lng: 90.42 }, 'en')).toEqual({})
    expect(oneLine({ ...readAddress(answer)!, ...own }, 'en')).toBe(`House 12/A, School Road, ${u.en}, ${u.upazila}, Feni 3943`)
  })
  it('asks the free service with a rounded point, waits its turn, and says so when it is away', async () => {
    const { POST } = await import('@/app/api/address/route'), seen: string[] = [], ask = (b: unknown) => POST(new Request('http://x/api/address', { method: 'POST', body: JSON.stringify(b) }))
    vi.stubGlobal('fetch', async (u: string) => { seen.push(u); return Response.json(answer) })
    const r = await ask({ ...HERE, lat: 23.128345678, lang: 'en' }); expect(r.status).toBe(200); expect((await r.json()).parts.road).toBe('School Road')
    expect(seen[0]).toContain('lat=23.1283&lon=91.4371')
    expect((await ask({ lat: 51.5, lng: 0 })).status).toBe(400); expect((await ask({ lat: 'x', lng: 91 })).status).toBe(400)
    vi.stubGlobal('fetch', async () => { throw new Error('away') }); expect((await ask(HERE)).status).toBe(503)
    limit.ok = (k) => !k.startsWith('address:'); expect((await ask(HERE)).status).toBe(429); limit.ok = () => true
    vi.unstubAllGlobals(); expect(seen).toHaveLength(1)
  })
})
describe('a place marked by hand on the map', () => {
  const mark = (more = {}) => cleanReport({ ...HERE, radius_m: 50, loc_source: 'landmark', place_text: 'School Road, Darbarpur', danger: 'trapped', people: 4, ...more }, 'drill', 'app', at(0))
  it('reaches the control room as the same point, with its address', () => {
    const l = new Lab(), i = l.inc(l.add(mark()))
    expect(distanceM(i as typeof HERE, HERE)).toBeLessThan(1); expect(i.place_text).toBe('School Road, Darbarpur'); expect(i.union_id).toBe(unionAt(HERE)!.id)
    expect(i.reliability_reasons.some((r) => r.key === 'gps')).toBe(false)
  })
  it('is believed before the registered home, when it is somewhere else', () => {
    const l = new Lab(); l.home(); const i = l.inc(l.add(mark({ ...U('lemua'), id: undefined, household_code: 'RQ4821' })))
    expect(distanceM(i as typeof HERE, U('lemua'))).toBeLessThan(5)
  })
  it('is not doubted because its address names another town', () => {
    const l = new Lab(), r = l.add(mark({ loc_source: 'gps', place_text: 'Feni - Parshuram Road, Lemua' })); expect(r.flags).not.toContain('location_mismatch')
  })
  it('keeps the address when a second SOS from the same spot joins the case, and never one from elsewhere', () => {
    const l = new Lab(), a = l.add(mark({ loc_source: 'gps', radius_m: 10, place_text: null, phone: '01711000001' })), b = l.add(mark({ id: undefined, phone: '01711000001' }), 1), c = l.inc(a)
    expect(l.inc(b).id).toBe(c.id); expect(c.place_text).toBe('School Road, Darbarpur')
    const m = new Lab(), d = m.add(mark({ phone: '01711000002' })), e = m.add(mark({ id: undefined, loc_source: 'gps', radius_m: 10, lat: HERE.lat + 0.004, place_text: null, phone: '01711000002' }), 2)
    if (m.inc(e).id === m.inc(d).id && m.inc(e).lat !== HERE.lat) expect(m.inc(e).place_text).toBeNull()
  })
  it('outside Feni is not taken', () => expect(mark({ lat: 23.78, lng: 90.42 }).lat).toBeNull())
})
describe('the flood map of Bangladesh', () => {
  const inside = (p: { lat: number; lng: number }) => (bd as unknown as [number, number][][]).some((r) => r.reduce((in_, [a, b], k) => { const [c, d] = r[(k + 1) % r.length]; return (a > p.lat) !== (c > p.lat) && p.lng < ((d - b) * (p.lat - a)) / (c - a) + b ? !in_ : in_ }, false))
  it('has Feni, Chattogram, Sylhet and Dhaka, and every mark lies in the country', () => {
    expect(FLOODS.map((x) => x.id)).toEqual(expect.arrayContaining(['feni', 'chattogram', 'sylhet', 'dhaka']))
    expect(FLOODS.filter((x) => !inside(x)).map((x) => x.id)).toEqual([]); expect(inside({ lat: 22.57, lng: 88.36 })).toBe(false)
    expect(unionAt(FLOODS[0])?.upazila).toMatch(/Feni/)
  })
  it('names a source for every fact', () => { for (const x of FLOODS) { expect(x.url).toMatch(/^https:\/\//); expect(x.source && x.factBn && x.factEn && x.riversBn).toBeTruthy() } })
})
describe('the word for our people', () => {
  it('is volunteer, স্বেচ্ছাসেবী, on every page', () => {
    const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [] })
    expect(files('src/app').concat(files('src/ui')).filter((f) => /কর্মী|স্বেচ্ছাসেবক|\bkormi\b/i.test(readFileSync(f, 'utf8')))).toEqual([])
  })
})
describe('the store', () => {
  it('never gives a team more than it has, and never goes below zero', () => {
    const l = new Lab(), t = l.team(); l.do({ type: 'resource', row: { name: 'ORS', kind: 'ors', qty: 5 } }); const id = l.w.resources[0].id
    expect(() => l.do({ type: 'issue', resource_id: id, team_id: t.id, qty: 6 })).toThrow(/5/); expect(() => l.do({ type: 'issue', resource_id: id, team_id: t.id, qty: 0 })).toThrow()
    l.do({ type: 'issue', resource_id: id, team_id: t.id, qty: 5 }); expect(l.w.resources.map((r) => [r.team_id, r.qty])).toEqual([[null, 0], [t.id, 5]])
    l.do({ type: 'resource', row: { id, qty: -3 } }); expect(l.w.resources[0].qty).toBe(0)
  })
})
