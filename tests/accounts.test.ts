import 'fake-indexeddb/auto'
import type { PGlite } from '@electric-sql/pglite'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '@/core/account'
import type { Seen } from '@/core/citizen'
import { sosPhase } from '@/core/citizen'
import type { Mode, World } from '@/core/types'
import { gps, near, U } from './helpers'
import { client, newDatabase, USERS } from './support/pgclient'

/** Accounts, roles, volunteers and one SOS from the phone to the end, through the real routes and a real Postgres. Everybody here is made up. */
const h = vi.hoisted(() => ({ client: null as unknown, after: [] as Promise<unknown>[] }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => h.client }))
vi.mock('next/server', () => ({ after: (f: () => Promise<unknown>) => { h.after.push(f()) } }))
type Route = (r: Request) => Promise<Response>
let db: PGlite, R: Record<string, Route>, tel = 1700000000
const settle = async () => { while (h.after.length) await Promise.all(h.after.splice(0)) }
const call = async (path: string, body: unknown, who?: string, ip = '10.0.0.1') => { const r = await R[path](new Request(`http://test${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(who ? { authorization: `Bearer test-${who}` } : {}) }, body: JSON.stringify(body) })); await settle(); const j = await r.json(); return { code: r.status, why: j.error?.en as string | undefined, ...j } }
const ask = async (path: string, who?: string) => { const r = await R[`GET ${path.split('?')[0]}`](new Request(`http://test${path}`, { headers: who ? { authorization: `Bearer test-${who}` } : {} })); return { code: r.status, ...(await r.json()) } }
const world = async (m: Mode = 'live') => (await db.query<{ w: World }>('select load_world($1) w', [m])).rows[0].w
const row = async (phone: string) => (await db.query<Account>('select * from profiles where phone = $1', [phone])).rows[0]
const PASS = 'nodi pani 42', phone = () => `0${++tel}`
const join = async (x: object = {}) => { const p = phone(), r = await call('/api/account/signup', { consent: true, name: 'Test Person', phone: p, password: PASS, ...x }); expect(r.code).toBe(200); return (await row(p))! }
const helper = async (at: { lat: number; lng: number }, on = true) => {
  const p = await join({ as: 'volunteer', name: 'Karim Hossain', kind: 'boat', district: '2030', skills: ['swim'], ...at }), ok = await call('/api/volunteers', { do: 'approve', user_id: p.user_id }, 'admin'); expect(ok.code).toBe(200)
  const v = (await row(p.phone!))!
  if (on) { await call('/api/act', { mode: 'live', action: { type: 'duty', team_id: v.team_id, on: true } }, v.user_id); await call('/api/act', { mode: 'live', action: { type: 'share', team_id: v.team_id, on: true } }, v.user_id); await call('/api/act', { mode: 'live', action: { type: 'here', team_id: v.team_id, ...at } }, v.user_id) }
  return v
}
const F = U('fulgazi'), sos = (x: object = {}) => ({ id: crypto.randomUUID(), device_id: crypto.randomUUID(), created_at: new Date().toISOString(), people: 3, water_level: 3, danger: 'trapped', ...gps(F), ...x })
const send = async (r: object, who?: string) => call('/api/report', { mode: 'live', reports: [r] }, who)
const seen = async (id: string) => ((await ask(`/api/report?ids=${id}`)).reports as Seen[])[0]
const caseOf = async (id: string) => { const w = await world(); return w.incidents.find((i) => i.id === w.reports.find((r) => r.id === id)?.incident_id)! }

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'pub'); vi.stubEnv('SUPABASE_SECRET_KEY', 'test'); vi.stubEnv('GEMINI_API_KEY', ''); vi.stubEnv('MAIL_WEBHOOK_URL', '')
  vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {})
  db = await newDatabase(); h.client = client(db)
  const [signup, profile, forgot, reset, push, vols, nearR, cancel, act, report, staff] = await Promise.all([import('@/app/api/account/signup/route'), import('@/app/api/account/profile/route'), import('@/app/api/account/forgot/route'), import('@/app/api/account/reset/route'), import('@/app/api/account/push/route'), import('@/app/api/volunteers/route'), import('@/app/api/near/route'), import('@/app/api/report/cancel/route'), import('@/app/api/act/route'), import('@/app/api/report/route'), import('@/app/api/staff/route')])
  R = { '/api/account/signup': signup.POST, '/api/account/profile': profile.POST, '/api/account/forgot': forgot.POST, '/api/account/reset': reset.POST, '/api/account/push': push.POST, '/api/volunteers': vols.POST, 'GET /api/volunteers': vols.GET, 'GET /api/near': nearR.GET, '/api/report/cancel': cancel.POST, '/api/act': act.POST, '/api/report': report.POST, 'GET /api/report': report.GET, '/api/staff': staff.POST }
  for (const w of ['admin', 'operator', 'volunteer'] as const) await db.query('insert into profiles (user_id, name, role) values ($1, $2, $3)', [USERS[w], w, w])
}, 60000)
beforeEach(async () => { await db.query('delete from rate_hits') })

describe('sign-up', () => {
  it('makes a user, and nothing in the request can make more of it', async () => {
    const p = await join({ role: 'admin', approval: 'approved', team_id: crypto.randomUUID(), volunteer_no: 'V-00001', active: true, as: 'admin' })
    expect(p).toMatchObject({ role: 'citizen', approval: null, team_id: null, volunteer_no: null })
  })
  it('a volunteer starts as a citizen who waits', async () => { expect(await join({ as: 'volunteer', kind: 'foot', district: '2030' })).toMatchObject({ role: 'citizen', approval: 'pending', team_id: null }) })
  it('one number has one account, however it is written', async () => {
    const p = await join(), again = await call('/api/account/signup', { consent: true, name: 'B', phone: `+880 ${p.phone!.slice(1, 5)}-${p.phone!.slice(5)}`, password: PASS })
    expect(again.code).toBe(409)
  })
  it.each([[{ phone: '12345' }, /mobile number/], [{ password: 'short1' }, /8 characters/], [{ password: 'password123' }, /easy to guess/], [{ name: ' ' }, /name/], [{ consent: false }, /Consent/], [{ email: 'x@' }, /e-mail/], [{ lat: 48.8, lng: 2.3 }, /outside Bangladesh/], [{ as: 'volunteer', kind: 'boat' }, /district/]])('refuses %j', async (x, why) => {
    const r = await call('/api/account/signup', { consent: true, name: 'A', phone: phone(), password: PASS, ...x }); expect(r.code).toBe(400); expect(r.why).toMatch(why)
  })
  it('one address cannot make accounts without end', async () => {
    let r = { code: 0 }; for (let k = 0; k < 41; k++) r = await call('/api/account/signup', { consent: false }, undefined, '10.9.9.9')
    expect(r.code).toBe(429)
  })
})

describe('what a user may not do', () => {
  it('no decision, no list of accounts, no staff account', async () => {
    const p = await join(), w = p.user_id
    expect((await call('/api/act', { mode: 'live', action: { type: 'team', row: { name: 'X', kind: 'boat', capacity: 1, lat: 23, lng: 91 } } }, w)).code).toBe(403)
    expect((await ask('/api/volunteers', w)).code).toBe(403); expect((await ask('/api/volunteers', 'operator')).code).toBe(403); expect((await ask('/api/volunteers')).code).toBe(401)
    expect((await call('/api/staff', { name: 'X', email: 'x@example.test', role: 'admin' }, w)).code).toBe(403)
    expect((await call('/api/volunteers', { do: 'approve', user_id: w }, w)).code).toBe(403)
  })
  it('the database itself gives a user no row of any table', async () => {
    const p = await join({ as: 'volunteer', kind: 'boat', district: '2030' })
    await db.exec(`set role authenticated; select set_config('app.uid', '${p.user_id}', false)`)
    try {
      for (const t of ['incidents', 'reports', 'teams', 'households', 'flood_marks', 'audit_log']) expect((await db.query(`select * from ${t}`)).rows).toEqual([])
      expect((await db.query<{ user_id: string }>('select user_id from profiles')).rows).toEqual([{ user_id: p.user_id }])
      for (const t of ['user_push', 'reset_codes']) await expect(db.query(`select * from ${t}`)).rejects.toThrow(/permission denied/)
      await expect(db.query("update profiles set role = 'admin'")).rejects.toThrow(/permission denied/)
      expect((await db.query<{ b: object }>('select team_board() b')).rows[0].b).toEqual({ open: [], past: [] })
    } finally { await db.exec('reset role') }
  })
})

describe('the profile', () => {
  it('changes only what its owner may change', async () => {
    const p = await join(), r = await call('/api/account/profile', { name: 'New Name', contact_name: 'Ma', contact_phone: '01811111111', place: 'Bazar', district: '2030', role: 'admin', approval: 'approved', volunteer_no: 'V-9', kind: 'boat', active: false }, p.user_id)
    expect(r.code).toBe(200); expect(await row(p.phone!)).toMatchObject({ name: 'New Name', contact_phone: '01811111111', role: 'citizen', approval: null, volunteer_no: null, kind: null, active: true })
  })
  it('a new number needs the password, and must be free', async () => {
    const a = await join(), b = await join(), n = phone()
    expect((await call('/api/account/profile', { phone: n }, a.user_id)).code).toBe(400); expect((await call('/api/account/profile', { phone: n, password: 'wrong pass 1' }, a.user_id)).code).toBe(400)
    expect((await call('/api/account/profile', { phone: b.phone, password: PASS }, a.user_id)).why).toMatch(/Another account/)
    expect((await call('/api/account/profile', { phone: n, password: PASS }, a.user_id)).code).toBe(200); expect((await row(n)).user_id).toBe(a.user_id)
  })
  it('is closed without a login', async () => expect((await call('/api/account/profile', { name: 'X' })).code).toBe(401))
})

describe('a forgotten password', () => {
  it('the answer never tells whether a number has an account', async () => {
    const p = await join(), a = await call('/api/account/forgot', { phone: p.phone }), b = await call('/api/account/forgot', { phone: phone() })
    expect(a).toEqual(b); expect((await ask('/api/volunteers', 'admin')).resets.map((x: { user_id: string }) => x.user_id)).toContain(p.user_id)
  })
  it('an admin makes a code, it works once, and it is kept only as a fingerprint', async () => {
    const p = await join(), c = await call('/api/volunteers', { do: 'code', user_id: p.user_id }, 'admin'); expect(c.code).toMatch(/^\d{8}$/)
    expect(JSON.stringify((await db.query('select * from reset_codes where user_id = $1', [p.user_id])).rows)).not.toContain(c.code)
    const use = (code: string) => call('/api/account/reset', { phone: p.phone, code, password: 'notun pass 77' })
    expect((await use(c.code === '00000000' ? '1' : '00000000')).code).toBe(400); expect((await use(c.code)).code).toBe(200); expect((await use(c.code)).code).toBe(400)
  })
  it('five wrong tries end the code', async () => {
    const p = await join(), c = await call('/api/volunteers', { do: 'code', user_id: p.user_id }, 'admin'), bad = c.code === '11111111' ? '22222222' : '11111111'
    for (let k = 0; k < 5; k++) await call('/api/account/reset', { phone: p.phone, code: bad, password: 'notun pass 77' })
    expect((await call('/api/account/reset', { phone: p.phone, code: c.code, password: 'notun pass 77' })).code).toBe(400)
  })
  it('an old code is dead, and nobody gets a code for the control room', async () => {
    const p = await join(), c = await call('/api/volunteers', { do: 'code', user_id: p.user_id }, 'admin'); await db.query("update reset_codes set expires_at = now() - interval '1 minute' where user_id = $1", [p.user_id])
    expect((await call('/api/account/reset', { phone: p.phone, code: c.code, password: 'notun pass 77' })).code).toBe(400)
    expect((await call('/api/volunteers', { do: 'code', user_id: USERS.operator }, 'admin')).code).toBe(403); expect((await call('/api/volunteers', { do: 'code', user_id: p.user_id }, 'operator')).code).toBe(403)
  })
})

describe('a volunteer', () => {
  it('gets a number and a team of one, off duty and not shared, and keeps the number later', async () => {
    const v = await helper(near(F, 500), false), t = (await world()).teams.find((x) => x.id === v.team_id)!
    expect(v).toMatchObject({ role: 'responder', approval: 'approved' }); expect(v.volunteer_no).toMatch(/^V-\d{5}$/); expect(t).toMatchObject({ person: true, share: false, status: 'offline', seen_at: null })
    expect((await call('/api/volunteers', { do: 'suspend', user_id: v.user_id }, 'admin')).code).toBe(200); expect(await row(v.phone!)).toMatchObject({ role: 'citizen', approval: 'suspended' })
    expect((await call('/api/act', { mode: 'live', action: { type: 'duty', team_id: v.team_id, on: true } }, v.user_id)).code).toBe(403)
    await call('/api/volunteers', { do: 'approve', user_id: v.user_id }, 'admin'); expect((await row(v.phone!)).volunteer_no).toBe(v.volunteer_no)
  })
  it('is never followed off duty or without consent', async () => {
    const v = await helper(near(F, 500), false), at = { lat: 23.5, lng: 91.2 }, here = () => call('/api/act', { mode: 'live', action: { type: 'here', team_id: v.team_id, ...at } }, v.user_id), now = async () => (await world()).teams.find((x) => x.id === v.team_id)!, first = await now()
    await here(); expect(await now()).toMatchObject({ lat: first.lat, lng: first.lng, seen_at: null })
    await call('/api/act', { mode: 'live', action: { type: 'duty', team_id: v.team_id, on: true } }, v.user_id); await here(); expect((await now()).lat).toBe(first.lat)
    await call('/api/act', { mode: 'live', action: { type: 'share', team_id: v.team_id, on: true } }, v.user_id); await here(); expect(await now()).toMatchObject(at)
    await call('/api/act', { mode: 'live', action: { type: 'share', team_id: v.team_id, on: false } }, v.user_id); expect((await now()).seen_at).toBeNull()
  })
  it('is seen by people with an account only roughly, without surname, phone or ID', async () => {
    const v = await helper({ lat: 23.12345, lng: 91.43215 }), u = await join(); expect((await ask('/api/near')).code).toBe(401)
    const l = await ask('/api/near', u.user_id), x = l.list.find((y: { no: string }) => y.no === v.volunteer_no); expect(x).toMatchObject({ name: 'Karim H.', lat: 23.12, lng: 91.43, status: 'free' })
    for (const s of [v.phone!, 'Hossain', v.user_id, v.team_id!, '23.123']) expect(JSON.stringify(l)).not.toContain(s)
    await call('/api/act', { mode: 'live', action: { type: 'duty', team_id: v.team_id, on: false } }, v.user_id); expect(JSON.stringify(await ask('/api/near', u.user_id))).not.toContain(v.volunteer_no!)
  })
})

describe('one SOS from the phone to the end', () => {
  it('goes through every step, and each side sees the right thing', async () => {
    const at = near(F, 3000), v = await helper(near(at, 400)), u = await join({ name: 'Rahima Begum' }), x = sos({ ...gps(at), phone: u.phone }), step = async (r = true) => sosPhase({ received: r, online: true }, r ? await seen(x.id) : undefined)
    expect(await step(false)).toBe('created'); expect(sosPhase({ received: false, online: false }, undefined)).toBe('waiting')
    expect((await send(x, u.user_id)).code).toBe(200); expect((await send(x, u.user_id)).code).toBe(200) // sent twice on a bad line
    expect((await world()).reports.filter((r) => r.id === x.id)).toMatchObject([{ sender_name: 'Rahima Begum', user_id: u.user_id }]); expect(['submitted', 'received']).toContain(await step())
    const i = await caseOf(x.id), act = (action: object, who: string) => call('/api/act', { mode: 'live', action }, who)
    expect((await act({ type: 'take', incident_id: i.id, team_id: v.team_id }, v.user_id)).code).toBe(200); expect(await step()).toBe('accepted')
    expect((await seen(x.id)).job?.team).toMatchObject({ name: 'Karim Hossain', person: true, phone: v.phone })
    const job = (await world()).assignments.find((a) => a.incident_id === i.id)!
    await act({ type: 'progress', assignment_id: job.id, status: 'on_way' }, v.user_id); expect(await step()).toBe('rescue')
    await act({ type: 'progress', assignment_id: job.id, status: 'arrived' }, v.user_id); await act({ type: 'progress', assignment_id: job.id, status: 'done', people_rescued: 3 }, v.user_id); expect(await step()).toBe('resolved')
  })
  it('two volunteers press at the same moment: one gets it', async () => {
    const at = near(F, -3000), [a, b] = [await helper(near(at, 300)), await helper(near(at, 500))], x = sos(gps(at)); await send(x); const i = await caseOf(x.id)
    const r = await Promise.all([a, b].map((v) => call('/api/act', { mode: 'live', action: { type: 'take', incident_id: i.id, team_id: v.team_id } }, v.user_id)))
    expect(r.map((y) => y.code).sort()).toEqual([200, 409]); expect((await world()).assignments.filter((y) => y.incident_id === i.id)).toHaveLength(1)
  })
  it('a volunteer cannot take a case for another team', async () => {
    const at = near(F, 6000), [a, b] = [await helper(near(at, 300)), await helper(near(at, 500))], x = sos(gps(at)); await send(x)
    expect((await call('/api/act', { mode: 'live', action: { type: 'take', incident_id: (await caseOf(x.id)).id, team_id: b.team_id } }, a.user_id)).code).toBeGreaterThanOrEqual(400)
  })
  it('only the sender can cancel, and the volunteer on the way becomes free', async () => {
    const at = near(F, -6000), v = await helper(near(at, 300)), x = sos(gps(at)); await send(x); const i = await caseOf(x.id); await call('/api/act', { mode: 'live', action: { type: 'take', incident_id: i.id, team_id: v.team_id } }, v.user_id)
    expect((await call('/api/report/cancel', { id: x.id, device: crypto.randomUUID() })).code).toBe(403); expect((await call('/api/report/cancel', { id: x.id })).code).toBe(403)
    expect(await call('/api/report/cancel', { id: x.id, device: x.device_id })).toMatchObject({ code: 200, result: 'closed' })
    const w = await world(); expect(w.incidents.find((y) => y.id === i.id)!.status).toBe('false'); expect(w.teams.find((y) => y.id === v.team_id)!.status).toBe('free')
    expect(sosPhase({ received: true, online: true }, await seen(x.id))).toBe('cancelled')
    expect(await call('/api/report/cancel', { id: x.id, device: x.device_id })).toMatchObject({ code: 200, result: 'over' })
  })
  it('an SOS needs no account, and somebody else cannot claim it', async () => {
    const x = sos(gps(near(F, 9000))), u = await join(); expect((await send(x)).code).toBe(200)
    expect((await call('/api/report/cancel', { id: x.id }, u.user_id)).code).toBe(403)
  })
})
