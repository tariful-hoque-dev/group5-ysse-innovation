import { describe, expect, it } from 'vitest'
import { boxOf, district, districtAt, DISTRICTS, DIVISIONS, divisionLines, findDistricts, HOME, shapeOf, ZONES, type Ring } from '@/core/districts'
import { readGdacs } from '@/core/gdacs'
import { UNIONS } from '@/core/geo'
import { knownFromFacts, knownFromWorld } from '@/core/tally'
import { emptyWorld, type Incident, type Resource, type Shelter, type Team } from '@/core/types'
import { FLOODS } from '@/data/floods'

const OFFICIAL: Record<string, string> = {
  Dhaka: 'Dhaka Faridpur Gazipur Gopalganj Kishoreganj Madaripur Manikganj Munshiganj Narayanganj Narsingdi Rajbari Shariatpur Tangail',
  Chattogram: "Bandarban Brahmanbaria Chandpur Chattogram Cumilla Cox's_Bazar Feni Khagrachhari Lakshmipur Noakhali Rangamati",
  Rajshahi: 'Bogura Chapainawabganj Joypurhat Naogaon Natore Pabna Rajshahi Sirajganj', Khulna: 'Bagerhat Chuadanga Jashore Jhenaidah Khulna Kushtia Magura Meherpur Narail Satkhira',
  Barishal: 'Barguna Barishal Bhola Jhalokati Patuakhali Pirojpur', Sylhet: 'Habiganj Moulvibazar Sunamganj Sylhet', Rangpur: 'Dinajpur Gaibandha Kurigram Lalmonirhat Nilphamari Panchagarh Rangpur Thakurgaon', Mymensingh: 'Jamalpur Mymensingh Netrakona Sherpur',
}
const size = (r: Ring) => Math.abs(r.reduce((s, [a, b], i) => { const [c, d] = r[(i + 1) % r.length]; return s + b * c - d * a }, 0) / 2) * 111.32 * Math.cos((23.7 * Math.PI) / 180) * 110.9
const km2 = (id: string) => shapeOf(district(id)!).reduce((s, p) => s + size(p[0]) - p.slice(1).reduce((x, h) => x + size(h), 0), 0)

describe('64 districts and 8 divisions', () => {
  it('has every official district once, in its own division, with both names', () => {
    expect(DIVISIONS).toHaveLength(8); expect(DISTRICTS).toHaveLength(64)
    for (const k of ['id', 'en', 'bn'] as const) expect(new Set(DISTRICTS.map((d) => d[k])).size).toBe(64)
    for (const v of DIVISIONS) expect(DISTRICTS.filter((d) => d.div === v.id).map((d) => d.en.replace(' ', '_')).sort(), v.en).toEqual(OFFICIAL[v.en].split(' ').sort())
    expect(DISTRICTS.every((d) => /^[\u0980-\u09ff]+$/.test(d.bn) && ZONES[d.zone])).toBe(true); expect(DISTRICTS.reduce((s, d) => s + d.up, 0)).toBe(495)
  })
  it('has a closed border for each, of the official size', () => {
    for (const d of DISTRICTS) {
      for (const p of shapeOf(d)) for (const r of p) { expect(r.length).toBeGreaterThan(3); expect(r[0]).toEqual(r[r.length - 1]) }
      expect(Math.abs(km2(d.id) / d.area - 1), `${d.en} ${Math.round(km2(d.id))} of ${d.area}`).toBeLessThan(0.05); expect(districtAt({ lat: d.at[0], lng: d.at[1] })?.id, d.en).toBe(d.id)
    }
    const [[a, b], [c, e]] = boxOf(DISTRICTS); expect([a, b, c, e].map((x) => Math.round(x * 10) / 10)).toEqual([20.6, 88, 26.6, 92.7])
  })
  it('has no overlap and no gap: a point in the country lies in one district only', () => {
    const hits = (lat: number, lng: number) => DISTRICTS.filter((d) => shapeOf(d).some((p) => p.reduce((odd, r) => { let x = odd; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][0] > lat !== r[j][0] > lat && lng < ((r[j][1] - r[i][1]) * (lat - r[i][0])) / (r[j][0] - r[i][0]) + r[i][1]) x = !x; return x }, false))).length
    let inside = 0; const twice: string[] = []
    for (let y = 20.61; y < 26.6; y += 0.0813) for (let x = 88.03; x < 92.7; x += 0.0777) { const k = hits(y, x); if (k) inside++; if (k > 1) twice.push(`${y},${x}`) }
    expect(twice).toEqual([]); expect(inside).toBeGreaterThan(1500)
    // Inland, far from the sea and the border, every point belongs to a district.
    for (let y = 23.3; y < 25; y += 0.05) for (let x = 89.3; x < 91; x += 0.05) expect(hits(y, x), `${y},${x}`).toBe(1)
  })
  it('puts known towns into the right district', () => {
    const towns: [string, number, number][] = [['Dhaka', 23.7639, 90.3889], ['Chattogram', 22.3475, 91.8123], ['Sylhet', 24.8949, 91.8687], ['Khulna', 22.8456, 89.5403], ['Rajshahi', 24.3745, 88.6042], ['Rangpur', 25.7439, 89.2752], ['Barishal', 22.701, 90.3535], ['Mymensingh', 24.7471, 90.4203], ['Feni', 23.0159, 91.3976], ["Cox's Bazar", 21.4395, 92.0077], ["Cox's Bazar", 20.6245, 92.3245], ['Panchagarh', 26.3411, 88.5542], ['Cumilla', 23.4607, 91.1809], ['Bandarban', 22.1953, 92.2184]]
    for (const [en, lat, lng] of towns) expect(districtAt({ lat, lng })?.en).toBe(en)
    for (const [lat, lng] of [[22.5726, 88.3639], [23.8315, 91.2868], [21, 90]]) expect(districtAt({ lat, lng })).toBeNull()
    for (const u of UNIONS) expect(districtAt(u)?.id).toBe(HOME)
  })
  it('knows neighbours in both directions', () => { for (const d of DISTRICTS) { expect(d.near.length, d.en).toBeGreaterThan(0); for (const x of d.near) expect(district(x)!.near).toContain(d.id) } expect(district(HOME)!.near.map((x) => district(x)!.en).sort()).toEqual(['Chattogram', 'Cumilla', 'Noakhali']); expect(divisionLines().length).toBeGreaterThan(20) })
})
describe('search and filter of districts', () => {
  it('finds all 64 by their English and Bangla names', () => { for (const d of DISTRICTS) for (const q of [d.en, d.bn, d.en.toUpperCase(), ` ${d.en.toLowerCase()} `, d.bn.normalize('NFD'), d.bn.normalize('NFC')]) expect(findDistricts(q, null)[0]?.id, q).toBe(d.id) })
  it('knows older and other spellings', () => { for (const [q, en] of [['Comilla', 'Cumilla'], ['Chittagong', 'Chattogram'], ['Barisal', 'Barishal'], ['Jessore', 'Jashore'], ['Bogra', 'Bogura'], ['coxs bazar', "Cox's Bazar"], ['cox', "Cox's Bazar"], ['Moulvi Bazar', 'Moulvibazar'], ['Nawabganj', 'Chapainawabganj'], ['রাঙামাটি', 'Rangamati'], ['মুন্সিগঞ্জ', 'Munshiganj'], ['কক্স', "Cox's Bazar"]]) expect(findDistricts(q, null)[0]?.en, q).toBe(en) })
  it('filters by division, and gives nothing for a wrong name', () => {
    for (const v of DIVISIONS) expect(findDistricts('', v.id).every((d) => d.div === v.id)).toBe(true)
    expect(DIVISIONS.map((v) => findDistricts('', v.id).length)).toEqual([13, 11, 8, 10, 6, 4, 8, 4]); expect(findDistricts('', null)).toHaveLength(64)
    expect(findDistricts('Feni', '30')).toEqual([]); for (const q of ['xyz', '৯৯', '?!', '<script>']) expect(findDistricts(q, null), q).toEqual([])
  })
})
describe('the layers of the country map', () => {
  it('has the flood risk of the government index for all 64', () => { for (const d of DISTRICTS) { expect(d.risk).toBeGreaterThanOrEqual(0); expect(d.risk).toBeLessThanOrEqual(10) } expect(district('6090')!.risk).toBe(9.2); expect(district('2003')!.risk).toBe(1.1) })
  it('names a source for every past flood, and its district exists', () => { for (const x of FLOODS) { expect(district(x.d), x.d).not.toBeNull(); expect(x.url).toMatch(/^https:\/\//); expect(x.source && x.factBn && x.factEn && x.riversBn).toBeTruthy() } expect(new Set(FLOODS.map((x) => x.d)).size).toBe(FLOODS.length); expect(FLOODS).toHaveLength(19) })
  const inc = (id: string, x: Partial<Incident>) => ({ id, code: id, status: 'open', lat: UNIONS[0].lat, lng: UNIONS[0].lng, union_id: UNIONS[0].id, people: 3, verify: 'none', ...x }) as Incident
  it('counts open cases by district and never calls an unchecked one confirmed', () => {
    const w = { ...emptyWorld('drill'), incidents: [inc('A', {}), inc('B', { verify: 'confirmed' }), inc('C', { verify: 'disputed' }), inc('D', { status: 'resolved' as Incident['status'], verify: 'confirmed' }), inc('E', { lat: 24.8949, lng: 91.8687, union_id: null }), inc('F', { lat: null, lng: null })] }
    const k = knownFromWorld(w); expect(k.by.get(HOME)).toMatchObject({ open: 4, sure: 1 }); expect(k.by.get('6091')).toMatchObject({ open: 1, sure: 0 }); expect(k.unions.get(UNIONS[0].id)).toEqual({ open: 4, sure: 1 })
    expect(k.cases?.map((c) => [c.id, c.sure])).toEqual([['A', false], ['B', true], ['C', false], ['E', false]])
  })
  it('counts teams, places and supplies from the records', () => {
    const p = { lat: UNIONS[0].lat, lng: UNIONS[0].lng }
    const k = knownFromWorld({ ...emptyWorld('drill'), teams: [{ id: 't1', name: 'A', kind: 'boat', status: 'free', ...p }, { id: 't2', name: 'B', kind: 'foot', status: 'busy', ...p }, { id: 't3', name: 'C', kind: 'boat', status: 'offline', ...p }] as Team[], shelters: [{ id: 's1', name: 'S', capacity: 100, occupied: 30, reserved: 20, status: 'open', ...p }, { id: 's2', name: 'X', capacity: 9, occupied: 0, reserved: 0, status: 'closed', ...p }] as Shelter[], resources: [{ id: 'r1', kind: 'ors', name: 'ORS', qty: 40, status: 'ready', team_id: null, lat: null, lng: null }, { id: 'r2', kind: 'water', name: 'W', qty: 5, status: 'ready', team_id: 't1', lat: null, lng: null }, { id: 'r3', kind: 'food', name: 'F', qty: 9, status: 'out', team_id: null, lat: null, lng: null }] as Resource[] })
    expect(k.by.get(HOME)).toMatchObject({ teams: { all: 2, free: 1 }, vehicles: 1, shelters: 1, places: 50, supplies: 45, open: 0 })
  })
  it('shows the public only numbers, and says "not known" for teams', () => {
    const k = knownFromFacts({ areas: [{ union_id: UNIONS[0].id, count: 3, sure: 1 }, { union_id: UNIONS[1].id, count: 2 }], shelters: [] })
    expect(k.by.get(HOME)).toMatchObject({ open: 5, sure: 1, teams: null, supplies: null, vehicles: null }); expect(k.cases).toBeNull(); expect(k.unions.get(UNIONS[1].id)).toEqual({ open: 2, sure: 0 })
  })
})
describe('live flood alerts', () => {
  const f = (p: object, c: unknown = [91.4, 24.35]) => ({ geometry: { coordinates: c }, properties: { eventtype: 'FL', eventid: 1104015, episodeid: 1, alertlevel: 'Orange', iscurrent: 'true', iso3: 'BGD', fromdate: '2026-07-09T01:00:00', todate: '2026-07-11T01:00:00', ...p } })
  it('takes only floods that are going on now in Bangladesh', () => {
    expect(readGdacs({ features: [f({})] })).toEqual([{ id: '1104015', level: 'Orange', lat: 24.35, lng: 91.4, from: '2026-07-09', to: '2026-07-11', url: 'https://www.gdacs.org/report.aspx?eventid=1104015&episodeid=1&eventtype=FL' }])
    expect(readGdacs({ features: [f({ iscurrent: 'false' }), f({ iso3: 'IND' }), f({ eventtype: 'EQ' }), f({ eventid: '1"><script>' }), f({ alertlevel: 'Purple' }), f({}, null)] })).toEqual([])
    expect(readGdacs({ features: [f({ iso3: 'IND', affectedcountries: [{ iso3: 'IND' }, { iso3: 'BGD' }] })] })).toHaveLength(1)
  })
  it('never says "no alert" when the answer is broken', () => { for (const x of [null, {}, { features: 'x' }, 'error', 7]) expect(readGdacs(x)).toBeNull(); expect(readGdacs({ features: [] })).toEqual([]) })
})
