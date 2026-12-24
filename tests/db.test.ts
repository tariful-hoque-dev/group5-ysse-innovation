import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { act, takeSms } from '@/core/actions'
import { analyse, blankReport, context, queueFor } from '@/core/pipeline'
import type { Patch, World } from '@/core/types'
import { U, admin, gps } from './helpers'

let db: PGlite
const now = () => new Date().toISOString()
const commit = (p: Patch) => db.query('select commit_patch($1)', [JSON.stringify(p)])
const load = async (m = 'live') => (await db.query<{ w: World }>('select load_world($1) w', [m])).rows[0].w
const as = async <T>(who: string | null, sql: string) => {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('app.uid', '${who ?? ''}', false)`)
  try { return (await db.query<T>(sql)).rows } finally { await db.exec('reset role') }
}
const ID = { admin: '00000000-0000-4000-8000-000000000001', team: '00000000-0000-4000-8000-000000000002', vol: '00000000-0000-4000-8000-000000000003', none: '00000000-0000-4000-8000-000000000004' }
beforeAll(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth;
    create table auth.users (id uuid primary key); create publication supabase_realtime;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; grant usage on schema auth to anon, authenticated;`)
  await db.exec(readFileSync('supabase/migrations/0001_schema.sql', 'utf8'))
  await db.exec('create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[])')
  await db.exec(readFileSync('supabase/migrations/0003_ecosystem.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/0005_accounts.sql', 'utf8'))
  for (const id of Object.values(ID)) await db.query('insert into auth.users values ($1)', [id])
}, 60000)

describe('the same engine works on the real tables', () => {
  it('SMS → incident → approved → rescued', async () => {
    const c = context(await load(), now(), 'forwarder')
    takeSms(c, { sender: '01700000001', body: 'SOS FULGAZI 6P 2C ROOF', received_at: now(), via: 'forwarder' })
    const s = blankReport({ mode: 'live', channel: 'app', ...gps(U('munshirhat')), people: 6, sick: 1, water_level: 4, phone: '01700000002' })
    c.d.put('reports', s); c.d.put('processing_queue', queueFor(s)); await commit(c.d.patch)
    const got = (await db.query<{ report_id: string }>('select * from claim_queue($1, 40)', [ID.admin])).rows.map((r) => r.report_id)
    expect(got).toHaveLength(2)
    expect((await db.query('select * from claim_queue($1, 40)', [ID.vol])).rows).toHaveLength(0) // a second worker waits
    await commit(analyse(await load(), got, now())); await db.query('select release_worker($1)', [ID.admin])
    let w = await load(); expect(w.incidents).toHaveLength(2); expect(w.processing_queue).toHaveLength(0)
    const go = async (a: Parameters<typeof act>[1]) => { await commit(act(await load(), a, admin, now())); w = await load() }
    await go({ type: 'team', row: { name: 'Boat 1', kind: 'boat', capacity: 8, lat: 23.1, lng: 91.41, can_treat: true } })
    await go({ type: 'resource', row: { name: 'Kit', kind: 'medkit', qty: 2, team_id: w.teams[0].id } })
    await go({ type: 'shelter', row: { name: 'School', lat: 23.1, lng: 91.41, capacity: 40 } })
    const i = w.incidents.find((x) => x.sick)!
    await go({ type: 'approve', incident_id: i.id, team_id: w.teams[0].id, shelter_id: w.shelters[0].id, people: 6 })
    expect(w.resources[0].qty).toBe(1); expect(w.shelters[0].reserved).toBe(6)
    await db.query(`insert into profiles (user_id, name, role, team_id) values ($1,'A','admin',null),($2,'R','responder',$4),($3,'V','volunteer',null)`, [ID.admin, ID.team, ID.vol, w.teams[0].id])
    await go({ type: 'progress', assignment_id: w.assignments[0].id, status: 'on_way' })
    expect(w.assignments[0]).toMatchObject({ status: 'on_way', version: 2 })
  })
  it('refuses a stale copy, so two operators cannot both send the team', async () => {
    const w = await load(), t = w.teams[0]
    await commit({ teams: [{ ...t, version: t.version + 1 }] })
    await expect(commit({ teams: [{ ...t, version: t.version + 1 }] })).rejects.toThrow(/conflict/)
  })
  it('live and drill cannot mix', async () => {
    const w = await load()
    await expect(commit({ incidents: [{ ...w.incidents[0], mode: 'drill', version: w.incidents[0].version + 1 }] })).rejects.toThrow(/mode/)
    await expect(commit({ incident_reports: [{ ...w.incident_reports[0], id: crypto.randomUUID(), mode: 'drill' }] })).rejects.toThrow(/mix/)
    expect((await load('drill')).incidents).toHaveLength(0)
  })
  it('the audit log cannot be edited', async () => { await expect(db.exec('delete from audit_log')).rejects.toThrow(/audit/) })
  it('a report that keeps failing goes to a person', async () => {
    const r = blankReport({ mode: 'live', channel: 'app' }); await commit({ reports: [r], processing_queue: [queueFor(r)] })
    for (let k = 0; k < 3; k++) await db.query('select fail_queue($1, $2)', [[r.id], 'x'])
    expect((await db.query<{ status: string }>('select status from reports where id = $1', [r.id])).rows[0].status).toBe('person')
  })
  it('when a worker dies in the middle, the next one takes over after its 45 seconds, and the report is not lost', async () => {
    const r = blankReport({ mode: 'live', channel: 'app' }); await commit({ reports: [r], processing_queue: [queueFor(r)] })
    const claim = async (token: string) => (await db.query<{ report_id: string }>('select report_id from claim_queue($1, 100)', [token])).rows.map((x) => x.report_id)
    const one = crypto.randomUUID(), two = crypto.randomUUID(); expect(await claim(one)).toContain(r.id); expect(await claim(two)).toEqual([])
    const left = (await db.query<{ s: number }>('select extract(epoch from expires_at - now())::float s from worker_lease')).rows[0].s; expect(left).toBeGreaterThan(40); expect(left).toBeLessThanOrEqual(45)
    await db.query("update worker_lease set expires_at = now() - interval '1 second'"); expect(await claim(two)).toContain(r.id)
    await db.query('select release_worker($1)', [two]); await db.query("update processing_queue set state = 'done' where report_id = $1", [r.id])
  })
  it('a new Drill clears only Drill rows', async () => {
    const mk = (mode: 'live' | 'drill') => blankReport({ mode, channel: 'app', raw_text: 'reset test', people: 2 })
    const a = mk('live'), b = mk('drill'); await commit({ reports: [a] }); await commit({ reports: [b] })
    await db.query('select reset_drill()')
    expect((await load('drill')).reports).toHaveLength(0)
    expect((await db.query('select 1 from reports where id = $1', [a.id])).rows).toHaveLength(1)
  })
  it('limits repeated tries', async () => {
    const r = []; for (let k = 0; k < 4; k++) r.push((await db.query<{ hit_limit: boolean }>("select hit_limit('a', 3, 60)")).rows[0].hit_limit)
    expect(r).toEqual([true, true, true, false])
  })
})
describe('who can read what', () => {
  const tables = ['profiles', 'households', 'household_keys', 'push_subscriptions', 'incidents', 'reports', 'incident_reports', 'sms_messages', 'processing_queue', 'teams', 'resources', 'shelters', 'assignments', 'road_blocks', 'water_levels', 'checkins', 'area_status', 'audit_log', 'app_state', 'rate_hits', 'worker_lease', 'organizations', 'public_alerts', 'offers', 'verifications']
  it.each(tables)('the public cannot read %s', async (t) => { await expect(as(null, `select * from ${t}`)).rejects.toThrow(/permission denied/) })
  it('every table has RLS on', async () => {
    const off = (await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity")).rows
    expect(off).toEqual([])
  })
  it('the control room reads everything', async () => {
    const [{ w }] = await as<{ w: World }>(ID.admin, "select load_world('live') w")
    expect(w.incidents.length).toBe(2); expect(w.sms_messages.length).toBe(1)
  })
  it('a responder sees only the task of the team', async () => {
    const [{ w }] = await as<{ w: World }>(ID.team, "select load_world('live') w")
    expect(w.incidents).toHaveLength(1); expect(w.assignments).toHaveLength(1); expect(w.reports).toHaveLength(1); expect(w.sms_messages).toHaveLength(0); expect(w.households).toHaveLength(0)
  })
  it.each(['vol', 'none'] as const)('a %s account sees no incident and no phone number', async (k) => {
    const [{ w }] = await as<{ w: World }>(ID[k], "select load_world('live') w")
    expect([w.incidents, w.reports, w.households, w.sms_messages, w.audit_log].flat()).toHaveLength(0)
  })
  it('nobody signed in can write or call the server functions', async () => {
    await expect(as(ID.admin, "update incidents set status = 'false'")).rejects.toThrow(/permission denied/)
    await expect(as(ID.vol, "update profiles set role = 'admin'")).rejects.toThrow(/permission denied/)
    await expect(as(ID.admin, "select commit_patch('{}')")).rejects.toThrow(/permission denied/)
    await expect(as(null, "select hit_limit('a',1,1)")).rejects.toThrow(/permission denied/)
  })
})

describe('teams, photos, organisations and alerts on the real tables', () => {
  const go = async (a: Parameters<typeof act>[1], who = admin, m = 'live') => { await commit(act(await load(m), a, who, now())); return load(m) }
  const crew = async () => ({ name: 'R', role: 'responder' as const, team_id: (await load()).teams[0].id })
  it('the photo store is private and takes only small JPEG files', async () => {
    expect((await db.query('select public, file_size_limit, allowed_mime_types from storage.buckets')).rows).toEqual([{ public: false, file_size_limit: 1000000, allowed_mime_types: ['image/jpeg'] }])
  })
  it('a slower writer cannot wipe out a photo', async () => {
    const r = (await load()).reports.find((x) => x.incident_id)!
    await db.query('update reports set photo_path = $1 where id = $2', ['live/x.jpg', r.id])
    await commit({ reports: [{ ...r, photo_path: null }] })
    expect((await load()).reports.find((x) => x.id === r.id)!.photo_path).toBe('live/x.jpg')
  })
  it('a responder sees the board without a name, phone, words or exact place', async () => {
    const r = blankReport({ mode: 'live', channel: 'app', ...gps(U('chithalia')), people: 3, water_level: 4, phone: '01755555555', raw_text: 'secret words', sender_name: 'Secret Name' })
    await commit({ reports: [r], processing_queue: [queueFor(r)] }); await commit(analyse(await load(), [r.id], now()))
    const [{ b }] = await as<{ b: { open: Record<string, unknown>[] } }>(ID.team, 'select team_board() b')
    expect(b.open.length).toBeGreaterThan(0)
    expect(Object.keys(b.open[0]).sort()).toEqual(['code', 'danger', 'first_report_at', 'id', 'km', 'lat', 'lng', 'people', 'priority', 'union_id', 'verify', 'water_level'])
    // The place is only good to about a kilometre until somebody has the task.
    for (const o of b.open as { lat: number; lng: number }[]) { expect(o.lat).toBe(Math.round(o.lat * 100) / 100); expect(o.lng).toBe(Math.round(o.lng * 100) / 100) }
    expect(JSON.stringify(b)).not.toMatch(/01755555555|secret/i)
  })
  it.each(['vol', 'none', 'admin'] as const)('the board is empty for a %s account', async (k) => {
    const [{ b }] = await as<{ b: { open: unknown[]; past: unknown[] } }>(ID[k], 'select team_board() b'); expect(b).toEqual({ open: [], past: [] })
  })
  it('the public cannot call the board', async () => { await expect(as(null, 'select team_board()')).rejects.toThrow(/permission denied/) })
  it('a finished task moves to the past list, and the case closes for that phone', async () => {
    let w = await load(); const job = w.assignments[0]
    await go({ type: 'progress', assignment_id: job.id, status: 'arrived' }, await crew()); w = await go({ type: 'progress', assignment_id: job.id, status: 'done', people_rescued: 6 }, await crew())
    const [{ b }] = await as<{ b: { past: { people_rescued: number }[] } }>(ID.team, 'select team_board() b')
    expect(b.past).toHaveLength(1); expect(b.past[0].people_rescued).toBe(6)
    const [{ w: seen }] = await as<{ w: World }>(ID.team, "select load_world('live') w"); expect(seen.incidents).toHaveLength(0); expect(seen.reports).toHaveLength(0)
  })
  it('an offer, a check, an alert and an organisation are saved and read back', async () => {
    let w = await load(); const i = w.incidents.find((x) => x.status === 'open')!
    await go({ type: 'offer', incident_id: i.id, team_id: w.teams[0].id }, await crew())
    await go({ type: 'verify', incident_id: i.id, result: 'disputed', note: 'the neighbour says nobody is there' })
    await go({ type: 'alert', level: 'watch', bn: 'পানি বাড়ছে, উঁচু জায়গায় যান', en: null, union_ids: ['fulgazi'], hours: 6, source: 'FFWC' })
    w = await go({ type: 'org', row: { name: 'Helpers', kind: 'ngo', verified: true } })
    expect([w.offers.length, w.verifications.length, w.public_alerts.length, w.organizations.length]).toEqual([1, 1, 1, 1])
    w = await go({ type: 'report', report: { channel: 'org', org_id: w.organizations[0].id, people: 4, ...gps(U('lemua')) } }); expect(w.reports.some((r) => r.org_id === w.organizations[0].id && r.flags.includes('org_verified'))).toBe(true)
  })
  it('a check cannot be rewritten, not even by the server', async () => { await expect(db.exec("update verifications set result = 'confirmed'")).rejects.toThrow(/cannot be changed/) })
  it('an offer cannot join Live and the Drill', async () => {
    const w = await load(); await expect(commit({ offers: [{ ...w.offers[0], id: crypto.randomUUID(), mode: 'drill' }] })).rejects.toThrow(/mix/)
  })
  it('a new Drill also clears its organisations, alerts, offers and checks', async () => {
    await go({ type: 'org', row: { name: 'Practice', kind: 'ngo' } }, admin, 'drill'); await go({ type: 'alert', level: 'info', bn: 'মহড়া চলছে', en: null, union_ids: [], hours: 1, source: null }, admin, 'drill')
    await db.query('select reset_drill()'); const d = await load('drill'), l = await load()
    expect([d.organizations, d.public_alerts].flat()).toHaveLength(0); expect(l.organizations).toHaveLength(1); expect(l.verifications).toHaveLength(1)
  })
  it('two crews that answer at the same moment cannot both change the task', async () => {
    let w = await load(); const i = w.incidents.find((x) => x.status === 'open')!, t = w.teams[0]
    w = await go({ type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: null, people: 2 })
    const id = w.assignments.find((a) => a.status === 'approved')!.id, yes = act(w, { type: 'accept', assignment_id: id }, await crew(), now()), nope = act(w, { type: 'decline', assignment_id: id, reason: 'crew' }, await crew(), now())
    await commit(yes); await expect(commit(nope)).rejects.toThrow(/conflict/)
  })
})
