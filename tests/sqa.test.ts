import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Action } from '@/core/actions'
import { sosState, type Seen } from '@/core/citizen'
import type { Mode, Report, World } from '@/core/types'
import { band, needsCall, severity } from '@/core/score'
import { readSms, readText } from '@/core/text'
import { oneAtATime } from '@/lib/turns'
import { gps, Lab, near, U } from './helpers'
import { client, newDatabase, USERS, type Who } from './support/pgclient'

/** One test for every bug of the SQA round on 24 December 2026. Each of them failed before its fix. */
const h = vi.hoisted(() => ({ client: null as unknown, after: [] as Promise<unknown>[], broken: '' }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => h.client }))
vi.mock('next/server', () => ({ after: (f: () => Promise<unknown>) => { h.after.push(f()) } }))

type Route = (r: Request) => Promise<Response>
let db: PGlite, actRoute: Route, report: Route, status: Route, open: Route, checkin: Route, photo: Route, household: Route, staff: Route, drill: Route
const settle = async () => { while (h.after.length) await Promise.all(h.after.splice(0)) }
const J = (path: string, body: unknown, who?: Who, ip = '10.0.0.1') => new Request(`http://test${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(who ? { authorization: `Bearer test-${who}` } : {}) }, body: JSON.stringify(body) })
const go = async (action: Action | object, who: Who = 'operator') => { const r = await actRoute(J('/api/act', { mode: 'drill', action }, who)), b = (await r.json()) as { ok: boolean; error?: { en: string } }; await settle(); return { code: r.status, why: b.error?.en ?? '' } }
const sos = (r: Partial<Report> = {}) => ({ id: crypto.randomUUID(), device_id: crypto.randomUUID(), created_at: new Date().toISOString(), people: 4, water_level: 3, danger: 'trapped', ...r })
const send = async (...reports: object[]) => { const r = await report(J('/api/report', { mode: 'drill', reports })); await settle(); return r.status }
const world = async (m: Mode = 'drill') => (await db.query<{ w: World }>('select load_world($1) w', [m])).rows[0].w
const citizen = async (id: string) => ((await (await status(new Request(`http://test/api/report?ids=${id}`))).json()) as { reports: Seen[] }).reports[0]
const caseOf = (w: World, id: string) => w.incidents.find((i) => i.id === w.reports.find((r) => r.id === id)?.incident_id)!
const F = U('fulgazi')
const team = async (name: string, x: object = {}) => { await go({ type: 'team', row: { name, kind: 'boat', capacity: 8, can_treat: false, ...near(F, 800), ...x } }, 'admin'); return (await world()).teams.find((t) => t.name === name)! }

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test'); vi.stubEnv('SUPABASE_SECRET_KEY', 'test'); vi.stubEnv('GEMINI_API_KEY', '')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  db = await newDatabase(); const real = client(db)
  // A database that stops answering for one table, to see what a page is told then.
  const dead = { data: null, error: { message: 'connection lost' } }
  const gone = new Proxy(() => {}, { get: (_, k) => (k === 'then' ? (ok: (x: unknown) => unknown) => Promise.resolve(dead).then(ok) : () => gone), apply: () => gone }) as unknown
  h.client = { ...real, from: (t: string) => (h.broken === t ? gone : real.from(t)), auth: { getUser: async (k: string) => (h.broken === 'auth' ? { data: { user: null }, error: { status: 0, message: 'fetch failed' } } : real.auth.getUser(k)) } }
  ;({ POST: report, GET: status } = await import('@/app/api/report/route')); ({ POST: actRoute } = await import('@/app/api/act/route')); ({ GET: open } = await import('@/app/api/public/route'))
  ;({ POST: checkin } = await import('@/app/api/checkin/route')); ({ POST: photo } = await import('@/app/api/photo/route')); ({ POST: household } = await import('@/app/api/household/route')); ({ POST: staff } = await import('@/app/api/staff/route')); ({ POST: drill } = await import('@/app/api/drill/route'))
  for (const w of ['admin', 'operator', 'volunteer'] as const) await db.query('insert into profiles (user_id, name, role) values ($1, $2, $2::staff_role)', [USERS[w], w]).catch(() => db.query('insert into profiles (user_id, name, role) values ($1, $2, $3)', [USERS[w], w, w]))
}, 60000)
beforeEach(async () => { h.broken = ''; await db.query('select reset_drill()'); await db.query('delete from rate_hits') })

describe('BUG-01 a family that is only partly rescued', () => {
  const job = (s: string) => ({ status: s, minutes: 9, team: { name: 'Boat 1' }, shelter: null })
  it('is not told that the rescue is complete', () => {
    expect(sosState(true, { id: 'x', code: 'FUL-001', incident: 'open', seen: true, job: job('done') })).toBe('review')
    expect(sosState(true, { id: 'x', code: 'FUL-001', incident: 'assigned', seen: true, job: job('done') })).toBe('review')
    expect(sosState(true, { id: 'x', code: 'FUL-001', incident: 'rescued', seen: true, job: job('done') })).toBe('done')
  })
  it('sees the second team, from the phone to the database', async () => {
    const x = sos({ ...gps(near(F, 100)), people: 7 }); await send(x)
    const a = await team('Small boat', { capacity: 3 }), b = await team('Second boat', { capacity: 6 }), i = caseOf(await world(), x.id)
    expect((await go({ type: 'approve', incident_id: i.id, team_id: a.id, shelter_id: null, people: 3 })).code).toBe(200)
    const first = (await world()).assignments[0]
    for (const s of ['on_way', 'arrived'] as const) await go({ type: 'progress', assignment_id: first.id, status: s })
    await go({ type: 'progress', assignment_id: first.id, status: 'done', people_rescued: 3 })
    let c = await citizen(x.id); expect(c.incident).toBe('open'); expect(c.job).toBeNull(); expect(sosState(true, c)).toBe('review')
    await go({ type: 'approve', incident_id: i.id, team_id: b.id, shelter_id: null, people: 4 })
    c = await citizen(x.id); expect(c.job?.team?.name).toBe('Second boat'); expect(sosState(true, c)).toBe('assigned')
  })
})

describe('BUG-02 the database does not answer', () => {
  const ask = () => open(new Request('http://test/api/public?mode=drill'))
  it.each(['shelters', 'road_blocks', 'water_levels', 'incidents', 'public_alerts'])('no %s: the phone is told about the fault, not "there are none"', async (t) => { h.broken = t; const r = await ask(); expect(r.status).toBe(500); expect((await r.json()).ok).toBe(false) })
  it('the status of an SOS is not answered as "unknown"', async () => { const x = sos({ ...gps(F) }); await send(x); for (const t of ['reports', 'incidents', 'assignments']) { h.broken = t; expect((await status(new Request(`http://test/api/report?ids=${x.id}`))).status).toBe(500) } })
  it('a photo is tried again later instead of being thrown away', async () => { h.broken = 'reports'; expect((await photo(new Request(`http://test/api/photo?report=${crypto.randomUUID()}`, { method: 'POST', headers: { 'x-device': 'd1' }, body: 'x' }))).status).toBe(500) })
  it('a family is not told that its ID is wrong', async () => { h.broken = 'households'; expect((await checkin(J('/api/checkin', { code: 'RQ1234', token: 't', answer: 'safe' }))).status).toBe(500) })
  it('staff are not told to sign in again', async () => { for (const t of ['auth', 'profiles']) { h.broken = t; expect((await actRoute(J('/api/act', { mode: 'drill', action: { type: 'reopen', incident_id: crypto.randomUUID() } }, 'operator'))).status).toBe(500) } })
})

describe('BUG-03 a registered family that has moved', () => {
  it('the boat goes to the exact GPS of the phone, not to the empty house 1.5 km away', () => {
    const lab = new Lab(), home = lab.home(), here = near({ lat: home.lat!, lng: home.lng! }, 1500)
    const i = lab.inc(lab.add({ ...gps(here), household_code: home.code, danger: 'trapped' }))
    expect(i.loc_source).toBe('gps'); expect(i.lat).toBeCloseTo(here.lat, 5)
  })
  it('a rough GPS near the house still means the house', () => {
    const lab = new Lab(), home = lab.home(), i = lab.inc(lab.add({ ...near({ lat: home.lat!, lng: home.lng! }, 700), radius_m: 900, loc_source: 'gps', household_code: home.code, danger: 'trapped' }))
    expect(i.loc_source).toBe('home'); expect(i.lat).toBe(home.lat)
  })
  it('an exact GPS beside the house also means the house', () => {
    const lab = new Lab(), home = lab.home(), i = lab.inc(lab.add({ ...gps(near({ lat: home.lat!, lng: home.lng! }, 120)), household_code: home.code, danger: 'trapped' }))
    expect(i.loc_source).toBe('home')
  })
})

describe('BUG-04 decisions about a case that is already closed', () => {
  const two = () => { const lab = new Lab(); lab.team({ name: 'Boat 1' }); const a = lab.inc(lab.add({ ...gps(near(F, 100)), people: 3, danger: 'trapped' })), b = lab.inc(lab.add({ ...gps(near(F, 4000)), people: 2, danger: 'trapped' })); return { lab, a, b } }
  it('a team cannot be moved to a case that was closed as false', () => {
    const { lab, a, b } = two(); lab.do({ type: 'verify', incident_id: b.id, result: 'false' }).do({ type: 'approve', incident_id: a.id, team_id: lab.w.teams[0].id, shelter_id: null, people: 3 })
    expect(() => lab.do({ type: 'move_team', assignment_id: lab.w.assignments[0].id, incident_id: b.id })).toThrow(/closed/)
    expect(() => lab.do({ type: 'move_team', assignment_id: lab.w.assignments[0].id, incident_id: a.id })).toThrow()
  })
  it('a closed case is not checked or corrected any more', () => {
    const { lab, b } = two(); lab.do({ type: 'verify', incident_id: b.id, result: 'false' })
    expect(() => lab.do({ type: 'verify', incident_id: b.id, result: 'confirmed' })).toThrow(/closed/)
    expect(() => lab.do({ type: 'correct', incident_id: b.id, change: { people: 9 } })).toThrow(/closed/)
  })
  it('two operators who place the same SMS make one report, not two', () => {
    const lab = new Lab(); lab.do({ type: 'paste_sms', sender: '01711000009', body: 'SOS 5P bachan' })
    const place: Action = { type: 'sms_place', sms_id: lab.w.sms_messages[0].id, union_id: 'fulgazi', people: null }
    lab.do(place); expect(() => lab.do(place)).toThrow(/already/); expect(lab.w.reports).toHaveLength(1)
  })
  it('an offer of a crew ends when the case closes', () => {
    const { lab, b } = two(); lab.do({ type: 'offer', incident_id: b.id, team_id: lab.w.teams[0].id }).do({ type: 'verify', incident_id: b.id, result: 'false' })
    expect(lab.w.offers!.filter((o) => o.state === 'open')).toHaveLength(0)
  })
})

describe('BUG-05 staff requests with impossible values', () => {
  const id = () => crypto.randomUUID()
  it.each<[string, object]>([
    ['team status that does not exist', { type: 'team', row: { name: 'X', kind: 'boat', capacity: 5, lat: 23, lng: 91.4, status: 'flying' } }],
    ['team of a kind that does not exist', { type: 'team', row: { name: 'X', kind: 'submarine', capacity: 5, lat: 23, lng: 91.4 } }],
    ['team at latitude 999', { type: 'team', row: { name: 'X', kind: 'boat', capacity: 5, lat: 999, lng: 91.4 } }],
    ['2.5 seats', { type: 'team', row: { name: 'X', kind: 'boat', capacity: 2.5, lat: 23, lng: 91.4 } }],
    ['a name that is a number', { type: 'team', row: { name: 5, kind: 'boat', capacity: 5, lat: 23, lng: 91.4 } }],
    ['approve without a number of people', { type: 'approve', incident_id: id(), team_id: id(), shelter_id: null }],
    ['approve with text as people', { type: 'approve', incident_id: id(), team_id: id(), shelter_id: null, people: 'many' }],
    ['an ID that is not an ID', { type: 'approve', incident_id: "1' or '1'='1", team_id: id(), shelter_id: null, people: 3 }],
    ['a step that does not exist', { type: 'progress', assignment_id: id(), status: 'approved' }],
    ['minus five rescued', { type: 'progress', assignment_id: id(), status: 'done', people_rescued: -5 }],
    ['a river level of 400 m', { type: 'water', station: 'A', lat: 23, lng: 91.4, level_m: 400, danger_m: 12, measured_at: new Date().toISOString(), source_url: null }],
    ['a river level from tomorrow', { type: 'water', station: 'A', lat: 23, lng: 91.4, level_m: 4, danger_m: 12, measured_at: new Date(Date.now() + 864e5).toISOString(), source_url: null }],
    ['a river level with no date', { type: 'water', station: 'A', lat: 23, lng: 91.4, level_m: 4, danger_m: 12, measured_at: 'soon', source_url: null }],
    ['a source link that runs a script', { type: 'water', station: 'A', lat: 23, lng: 91.4, level_m: 4, danger_m: 12, measured_at: new Date().toISOString(), source_url: 'javascript:alert(1)' }],
    ['a blocked road with no text', { type: 'block', lat: 23, lng: 91.4, radius_m: 100, affects: 'road' }],
    ['a blocked road for planes', { type: 'block', lat: 23, lng: 91.4, radius_m: 100, affects: 'air', label: 'x' }],
    ['a question with no areas', { type: 'ask_round' }],
    ['an alert with no text', { type: 'alert', level: 'info', hours: 3, union_ids: [] }],
    ['a correction to water level 9', { type: 'correct', incident_id: id(), change: { water_level: 9 } }],
    ['a correction to minus 2 people', { type: 'correct', incident_id: id(), change: { people: -2 } }],
    ['a verdict that does not exist', { type: 'verify', incident_id: id(), result: 'maybe' }],
    ['minus supplies', { type: 'resource', row: { name: 'Kit', kind: 'medkit', qty: -4 } }],
    ['a shelter with half a place', { type: 'shelter', row: { name: 'S', lat: 23, lng: 91.4, capacity: 0.5 } }],
    ['an SMS with no text', { type: 'paste_sms', sender: '017' }],
    ['an action that does not exist', { type: 'drop_everything' }],
  ])('%s is refused with 400 and nothing is written', async (_, a) => {
    const before = JSON.stringify(await world()), r = await go(a, 'admin')
    expect(r.code).toBe(400); expect(JSON.stringify(await world())).toBe(before)
  })
})

describe('BUG-06 a shelter closes while a boat is on its way to it', () => {
  it('the crew gets the next open shelter with room', () => {
    const lab = new Lab(), one = lab.shelter({ name: 'School A' }), two = lab.shelter({ name: 'School B', ...near(F, 2500) }); lab.team()
    const i = lab.inc(lab.add({ ...gps(near(F, 100)), people: 5, danger: 'trapped' })); lab.do({ type: 'approve', incident_id: i.id, team_id: lab.w.teams[0].id, shelter_id: one.id, people: 5 })
    lab.do({ type: 'shelter', row: { id: one.id, status: 'closed' } })
    expect(lab.w.assignments[0]).toMatchObject({ shelter_id: two.id, note: 'new_shelter' })
    expect(lab.w.shelters.map((s) => s.reserved)).toEqual([0, 5])
  })
  it('with no other shelter the crew is told so, and the places are given back', () => {
    const lab = new Lab(), one = lab.shelter(); lab.team()
    const i = lab.inc(lab.add({ ...gps(near(F, 100)), people: 5, danger: 'trapped' })); lab.do({ type: 'approve', incident_id: i.id, team_id: lab.w.teams[0].id, shelter_id: one.id, people: 5 }).do({ type: 'shelter', row: { id: one.id, status: 'closed' } })
    expect(lab.w.assignments[0]).toMatchObject({ shelter_id: null, note: 'no_shelter', status: 'approved' }); expect(lab.w.shelters[0].reserved).toBe(0)
  })
})

describe('BUG-07 more children and elderly people than people', () => {
  it('three children and two elderly are at least five people', () => {
    const lab = new Lab(); expect(lab.inc(lab.add({ ...gps(F), people: 3, children: 3, elderly: 2, danger: 'trapped' })).people).toBe(5)
    const two = new Lab(); expect(two.inc(two.add({ ...gps(F), children: 4, elderly: 2, danger: 'trapped' }))).toMatchObject({ people: 6 })
  })
  it('what a person heard on the phone still counts first', () => {
    const lab = new Lab(), i = lab.inc(lab.add({ ...gps(F), people: 5, children: 3, elderly: 2, danger: 'trapped' })); lab.do({ type: 'correct', incident_id: i.id, change: { people: 4 } }, 1); expect(lab.w.incidents[0].people).toBe(4)
  })
})

describe('BUG-08 "No, we need help" on the safety question', () => {
  it('makes one SOS with the number of the phone, so the family can follow it', async () => {
    const j = await (await household(J('/api/household', { mode: 'drill', consent: true, head_name: 'Test', phone: '01711000001', people: 5, union_id: 'fulgazi' }))).json() as { code: string; token: string }
    const x = sos({ household_code: j.code, people: 5 }); await send(x)
    expect((await checkin(J('/api/checkin', { code: j.code, token: j.token, answer: 'help', water_level: 3, report_id: x.id }))).status).toBe(200); await settle()
    const w = await world(); expect(w.reports).toHaveLength(1); expect(w.checkins[0].answer).toBe('help'); expect((await citizen(x.id)).incident).toBe('open')
  })
  it('an old page without the number still gets its SOS', async () => {
    const j = await (await household(J('/api/household', { mode: 'drill', consent: true, head_name: 'Test', phone: '01711000001', people: 5, union_id: 'fulgazi' }))).json() as { code: string; token: string }
    await checkin(J('/api/checkin', { code: j.code, token: j.token, answer: 'help' })); await settle(); expect((await world()).reports).toHaveLength(1)
  })
})

describe('BUG-10 somebody else guesses at the ID of a family', () => {
  it('45 wrong tries from another phone do not stop the family from answering', async () => {
    const j = await (await household(J('/api/household', { mode: 'drill', consent: true, head_name: 'Test', phone: '01711000001', people: 5, union_id: 'fulgazi' }))).json() as { code: string; token: string }
    let last = 0; for (let k = 0; k < 45; k++) last = (await checkin(J('/api/checkin', { code: j.code, token: 'wrong', answer: 'safe' }, undefined, '10.9.9.9'))).status
    expect(last).toBe(429); expect((await checkin(J('/api/checkin', { code: j.code, token: j.token, answer: 'safe' }, undefined, '10.0.0.7'))).status).toBe(200)
  })
})

describe('BUG-12 numbers in a message', () => {
  it('1000 people are not read as nobody', () => {
    expect(readText('Parshuram school e 1000 jon manush atka').people).toBe(500); expect(readText('১২০০ জন মানুষ পানিবন্দি').people).toBe(500)
    expect(readSms('SOS FULGAZI 1200P ROOF').people).toBe(500); expect(readText('120 jon atka').people).toBe(120)
  })
  it('a bill of 505 taka is not an SOS', () => {
    expect(readSms('Your balance is 505 Tk. Recharge today.').ok).toBe(false); expect(readSms('50S RQ4821 6P').ok).toBe(true); expect(readSms('S0S 6P FULGAZI').ok).toBe(true); expect(readSms('505 RQ4821 6P').ok).toBe(true)
  })
})

describe('BUG-14 to BUG-16 half-finished work after an error', () => {
  it('a registration that fails half way leaves nothing behind', async () => {
    h.broken = 'household_keys'; expect((await household(J('/api/household', { mode: 'drill', consent: true, head_name: 'Half', phone: '01711000001', people: 5, union_id: 'fulgazi' }))).status).toBe(500)
    h.broken = ''; expect((await world()).households).toHaveLength(0)
  })
  it('changing a person who does not exist is not answered with "done"', async () => { expect((await staff(J('/api/staff', { user_id: crypto.randomUUID(), active: false }, 'admin'))).status).toBe(400) })
  it('the Drill does not start again from the beginning when the database is slow', async () => { h.broken = 'app_state'; expect((await drill(J('/api/drill', { do: 'next' }, 'admin'))).status).toBe(500); h.broken = ''; expect((await world()).reports).toHaveLength(0) })
})

describe('BUG-21 letters that the database refuses', () => {
  it.each([['half an emoji at the 1,000 letter limit', { raw_text: 'a'.repeat(999) + '😭' }], ['half an emoji in the name', { sender_name: 'b'.repeat(79) + '🙏' }], ['a zero character', { raw_text: 'help\u0000 us' }]])('%s does not hold up the SOS, nor the others that travel with it', async (_, x) => {
    const a = sos({ ...gps(F), ...x }), b = sos({ ...gps(near(F, 3000)) }); expect(await send(a, b)).toBe(200)
    const w = await world(); expect(w.reports.map((r) => r.id).sort()).toEqual([a.id, b.id].sort()); expect(caseOf(w, a.id!)).toBeTruthy()
  })
  it('an SMS and a note of the control room too', async () => {
    expect((await go({ type: 'paste_sms', sender: '01711000001', body: 'SOS FULGAZI 5P ' + 'c'.repeat(984) + '😭' })).code).toBe(200); expect((await world()).sms_messages).toHaveLength(1)
  })
})

describe('BUG-24 the first moment after the internet is back', () => {
  it('when the first try fails, the SOS goes 2 seconds later and not 20, and only once', async () => {
    const on: Record<string, () => void> = {}, net = { onLine: false }; let tries = 0
    vi.stubGlobal('navigator', net); vi.stubGlobal('addEventListener', (k: string, f: () => void) => { on[k] = f }); vi.stubGlobal('document', { addEventListener: () => {}, hidden: false }); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
    vi.stubGlobal('fetch', async (_: string, o: { body: string }) => { if (++tries === 1) throw new TypeError('Failed to fetch'); const b = JSON.parse(o.body) as { reports: { id: string }[] }; return Response.json({ ok: true, received: b.reports.map((r) => r.id), at: new Date().toISOString() }) })
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval'] })
    try {
      const { keepSending, writeReport, outbox } = await import('@/lib/store'), rest = async () => { for (let k = 0; k < 60; k++) await new Promise((r) => setImmediate(r)) }
      await writeReport({ union_id: 'fulgazi', people: 3 }, 'drill'); keepSending(); await rest(); expect(tries).toBe(0)
      net.onLine = true; on.online(); await vi.advanceTimersByTimeAsync(1); await rest(); expect(tries).toBe(1); expect((await outbox())[0].received_at).toBeFalsy()
      await vi.advanceTimersByTimeAsync(2100); await rest(); expect((await outbox())[0].received_at).toBeTruthy()
      await vi.advanceTimersByTimeAsync(15000); await rest(); expect(tries).toBe(2)
    } finally { vi.useRealTimers(); vi.unstubAllGlobals() }
  })
})

describe('BUG-25 a message that nobody understood', () => {
  const text = 'grandfather needs dialysis today', plain = { people: 1, ...gps(F), channel: 'sms' as const }
  it('without Gemini it is not put at the bottom as "other": a person is asked to read it', () => {
    const lab = new Lab(), i = lab.inc(lab.add({ ...plain, raw_text: text }, 0, [{ id: 'none', details: readText(text), by: 'rules' }]))
    const known = new Lab(), k = known.inc(known.add({ ...plain, raw_text: 'just a question', danger: 'other' }))
    expect(i.reliability_reasons.map((r) => r.key)).toContain('unread'); expect(needsCall(i)).toBe(true); expect(severity(i)).toBe(severity({ danger: 'trapped', water_level: null })); expect(i.priority).toBeGreaterThan(k.priority); expect(band(i)).not.toBe('low')
  })
  it('after a person has read it, their word counts', () => {
    const lab = new Lab(), i = lab.inc(lab.add({ ...plain, raw_text: text })); lab.do({ type: 'correct', incident_id: i.id, change: { danger: 'medical' } }, 1)
    expect(lab.w.incidents[0].danger).toBe('medical'); expect(lab.w.incidents[0].reliability_reasons.map((r) => r.key)).not.toContain('unread')
  })
  it('the word rules know more ways to say it, and a broken road is not a falling house', () => {
    for (const [s, d] of [['Dadu stroke korse, kotha bolte parche na', 'medical'], ['নৌকা উল্টে গেছে, দুইজন নিখোঁজ', 'drowning'], ['the wall fell on my father', 'building'], ['chal dal kisu nai ghore, 7 jon', 'food'], ['ber hote partesi na, charidike pani', 'trapped'], ['রাস্তা ভেঙে গেছে, গাড়ি যাবে না', null], ['Ami ekta nouka niye volunteer korte chai', null]] as const) expect([s, readText(s).danger]).toEqual([s, d])
    expect(readText('বুকে প্রচণ্ড ব্যথা, হাসপাতালে নেওয়ার উপায় নাই')).toMatchObject({ danger: 'medical', water_level: null }); expect(readText('chal dal sesh').water_level).toBeNull()
  })
})

describe('BUG-20 a case that is open for more than three days', () => {
  it('correcting one fact does not wipe out what the first reports said', () => {
    const lab = new Lab(), i = lab.inc(lab.add({ ...gps(F), people: 9, children: 4, water_level: 4, danger: 'trapped' }))
    lab.w = { ...lab.w, reports: [] }   // what load_world leaves out after three days
    lab.do({ type: 'correct', incident_id: i.id, change: { water_level: 2 } }, 4 * 1440)
    expect(lab.w.incidents.find((x) => x.id === i.id)).toMatchObject({ people: 9, children: 4, water_level: 2, first_report_at: i.first_report_at })
  })
})

describe('BUG-09 a safety question to a whole upazila', () => {
  it('250 families are asked in parts, so no address is too long', async () => {
    const asked: number[] = [], real = h.client as { from: (t: string) => unknown }
    const count = { select: () => count, in: (_: string, v: unknown[]) => { asked.push(v.length); return count }, returns: () => count, then: (ok: (x: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok) }
    h.client = { ...real, from: (t: string) => (['push_subscriptions', 'households'].includes(t) ? count : real.from(t)) }
    vi.resetModules(); const { askHomes } = await import('@/lib/server/notify')
    await askHomes(Array.from({ length: 250 }, () => ({ household_id: crypto.randomUUID() })) as never, 'drill' as never).finally(() => { h.client = real })
    expect(Math.max(...asked)).toBeLessThanOrEqual(100); expect(asked.reduce((a, b) => a + b, 0)).toBe(500)
  })
})

describe('many people decide at the same moment', () => {
  it('twelve operators close twelve different cases at once and every one of them gets through', async () => {
    const all = Array.from({ length: 12 }, (_, k) => sos({ ...gps(near(F, k * 900 - 4500, 300)), people: 2 })); await send(...all)
    const w = await world(), ids = [...new Set(all.map((x) => caseOf(w, x.id!).id))]; expect(ids.length).toBeGreaterThan(8)
    const r = await Promise.all(ids.map((id) => go({ type: 'verify', incident_id: id, result: 'confirmed' }))); expect(r.map((x) => x.code)).toEqual(ids.map(() => 200))
  })
  it('two operators send the same boat to two families: one gets it, the other hears why not', async () => {
    const a = sos({ ...gps(near(F, 200)), people: 3 }), b = sos({ ...gps(near(F, 3500)), people: 3 }); await send(a, b); const t = await team('Only boat'), w = await world()
    const r = await Promise.all([a, b].map((x) => go({ type: 'approve', incident_id: caseOf(w, x.id!).id, team_id: t.id, shelter_id: null, people: 3 })))
    expect(r.map((x) => x.code).sort()).toEqual([200, 409]); expect((await world()).assignments).toHaveLength(1)
  })
})

describe('fixes on the pages', () => {
  const page = (f: string) => readFileSync(`src/${f}`, 'utf8')
  it('BUG-11 a finished SOS is still asked about, so a case that is opened again is seen', () => expect(page('lib/citizen.ts')).toMatch(/KEEP_ASKING/))
  it('BUG-22 the page after sending gives way to the steps as soon as a team is chosen', () => expect(page('app/my/page.tsx')).toMatch(/o\.id === fresh && !o\.cancelled_at && \['saved', 'sent', 'review'\]\.includes/))
  it('BUG-18 calling a team back asks once more first', () => { expect(page('ui/desk/incidents.tsx')).toMatch(/confirm\([^)]*Call .*back/); expect(page('ui/desk/panels.tsx')).toMatch(/confirm\(/) })
  it('BUG-13 names and phone numbers leave the phone with the staff member', () => { expect(page('lib/account.ts')).toMatch(/signOut\(\{ scope: 'local' \}\)[\s\S]{0,40}await forgetWork\(/); for (const f of ['app/profile/page.tsx', 'ui/kit.tsx']) expect(page(f)).toMatch(/onYes=\{\(\) => void signOut\(\)\}/); for (const f of ['app/profile/page.tsx', 'app/team/page.tsx', 'ui/desk/live.tsx', 'ui/kit.tsx']) expect(page(f)).not.toMatch(/auth\.signOut\(\{ scope: 'local'/) })
  it('BUG-17 every group of choices listens to the arrow keys', () => { for (const f of ['app/sos/page.tsx', 'ui/kit.tsx', 'ui/desk/alerts.tsx', 'ui/desk/panels.tsx']) expect((page(f).match(/role="radiogroup"/g) ?? []).length).toBe((page(f).match(/role="radiogroup" onKeyDown=/g) ?? []).length) })
})

describe('BUG-29: a slow database is not asked again before it has answered', () => {
  /** A database that needs 30 ms for each picture. */
  const slow = () => { const x = { now: 0, most: 0, runs: 0, value: 0, seen: -1 }; return { x, job: async () => { x.runs++; x.most = Math.max(x.most, ++x.now); const v = x.value; await new Promise((r) => setTimeout(r, 30)); x.seen = v; x.now-- } } }
  it('twenty calls at once give one question at a time, and only one more afterwards', async () => {
    const { x, job } = slow(), load = oneAtATime(job)
    await Promise.all(Array.from({ length: 20 }, () => load()))
    expect(x.most).toBe(1); expect(x.runs).toBe(2)
  })
  it('a change made while a picture is loading is in the next picture', async () => {
    const { x, job } = slow(), load = oneAtATime(job), first = load()
    x.value = 7; const after = load()
    await first; expect(x.seen).toBe(0)
    await after; expect(x.seen).toBe(7)
  })
  it('one failed question does not stop the later ones', async () => {
    let n = 0; const load = oneAtATime(async () => { if (++n === 1) throw new Error('timeout') })
    const a = load(), b = load()
    await expect(a).rejects.toThrow('timeout'); await b; await load()
    expect(n).toBe(3)
  })
})
