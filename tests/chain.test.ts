import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { act, takeSms, type Action, type Actor } from '@/core/actions'
import { makePlan } from '@/core/allocate'
import { crowd } from '@/core/crowd'
import { analyse, blankReport, context, queueFor } from '@/core/pipeline'
import type { Mode, Patch, Report, World } from '@/core/types'
import { U, admin, gps, near } from './helpers'

/** The whole way of one event, and a rush of 3,000 reports, on a real Postgres with every migration. */
let db: PGlite
const now = () => new Date().toISOString()
const commit = (p: Patch) => db.query('select commit_patch($1)', [JSON.stringify(p)])
const load = async (m: Mode = 'drill') => (await db.query<{ w: World }>('select load_world($1) w', [m])).rows[0].w
const claim = async (token: string, n = 100) => (await db.query<{ report_id: string; mode: Mode }>('select * from claim_queue($1, $2)', [token, n])).rows
const go = async (a: Action, who: Actor = admin) => { await commit(act(await load(), a, who, now())) }
beforeAll(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users (id uuid primary key); create publication supabase_realtime;
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$; create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[])`)
  for (const f of ['0001_schema', '0003_ecosystem', '0004_live_first', '0005_accounts']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
}, 60000)

describe('one event, seven channels, from the first word to the shelter', () => {
  it('becomes one case in the database, gets one boat, and the books agree at the end', async () => {
    const F = U('fulgazi'), mk = (k: number, r: Partial<Report> & Pick<Report, 'channel'>) => blankReport({ mode: 'drill', created_at: now(), received_at: now(), ...gps(near(F, k * 12)), people: 5, water_level: 4, danger: 'trapped', device_id: `d${k}`, ...r })
    await go({ type: 'org', row: { name: 'Red Crescent (test)', kind: 'ngo', verified: true } } as never); const org = (await load()).organizations[0]
    const rs = [mk(0, { channel: 'app', phone: '01711000001' }), mk(1, { channel: 'qr', carried_by: 'Boat 2' }), mk(2, { channel: 'call', phone: '01711000003' }), mk(3, { channel: 'volunteer' }), mk(4, { channel: 'social', raw_text: 'Five people on a roof here, please send a boat quickly' }), mk(5, { channel: 'org', org_id: org.id, flags: ['org_verified'] })]
    await commit({ reports: rs, processing_queue: rs.map(queueFor) })
    const c = context(await load(), now(), 'forwarder'); takeSms(c, { sender: '01711000001', body: `DRILL SOS @${F.lat.toFixed(4)},${F.lng.toFixed(4)} 5P CHEST`, received_at: now(), via: 'forwarder' }); await commit(c.d.patch)
    const got = await claim('00000000-0000-4000-8000-00000000000a'); expect(got).toHaveLength(7)
    await commit(analyse(await load(), got.map((x) => x.report_id), now()))
    let w = await load(); expect(w.incidents).toHaveLength(1); const i = w.incidents[0]
    expect(w.reports.filter((r) => r.incident_id === i.id)).toHaveLength(7); expect(i.source_count).toBe(6); expect(i.people).toBe(5)
    await go({ type: 'team', row: { name: 'Boat', kind: 'boat', capacity: 8, lat: F.lat, lng: F.lng, can_treat: false } } as never); await go({ type: 'team', row: { name: 'Far boat', kind: 'boat', capacity: 8, lat: U('sonagazi').lat, lng: U('sonagazi').lng, can_treat: false } } as never)
    await go({ type: 'shelter', row: { name: 'School', lat: F.lat, lng: F.lng, capacity: 6 } } as never)
    w = await load(); const s = makePlan(w, now()).suggestions; expect(s).toHaveLength(1); expect(w.teams.find((t) => t.id === s[0].team_id)!.name).toBe('Boat')
    const send = { type: 'approve', incident_id: i.id, team_id: s[0].team_id, shelter_id: s[0].shelter_id, people: 5, minutes: s[0].minutes, route: s[0].route } as never
    // Two operators decide from the same screen in the same second: the database accepts one.
    const same = await load(), a1 = act(same, send, admin, now()), a2 = act(same, send, admin, now()); await commit(a1); await expect(commit(a2)).rejects.toThrow(/conflict/)
    w = await load(); expect(w.assignments).toHaveLength(1); expect(w.shelters[0].reserved).toBe(5)
    const id = w.assignments[0].id, crew: Actor = { name: 'Crew', role: 'responder', team_id: s[0].team_id }, other: Actor = { ...crew, team_id: w.teams.find((t) => t.name === 'Far boat')!.id }
    await expect(go({ type: 'accept', assignment_id: id } as never, other)).rejects.toThrow()
    await go({ type: 'accept', assignment_id: id } as never, crew)
    for (const status of ['on_way', 'arrived'] as const) await go({ type: 'progress', assignment_id: id, status } as never, crew)
    await go({ type: 'progress', assignment_id: id, status: 'done', people_rescued: 5 } as never, crew)
    const row = async (q: string) => (await db.query<Record<string, unknown>>(q)).rows[0]
    expect(await row('select status, rescued_count from incidents')).toEqual({ status: 'rescued', rescued_count: 5 })
    expect(await row('select occupied, reserved from shelters')).toEqual({ occupied: 5, reserved: 0 })
    expect(await row("select status from teams where name = 'Boat'")).toEqual({ status: 'free' })
    expect(Number((await row("select count(*) n from audit_log where action in ('approve', 'progress', 'accept', 'done', 'on_way', 'arrived')")).n)).toBeGreaterThanOrEqual(4)
    await db.query('select release_worker($1)', ['00000000-0000-4000-8000-00000000000a'])
  })
})

describe('a rush', () => {
  it('3,000 practice reports: none is lost, and a real SOS that comes last is read first', async () => {
    const c = crowd(31, 3000, new Date(Date.now() - 1200e3).toISOString(), 'drill', 0.3), tok = '00000000-0000-4000-8000-00000000000b'
    // A server stamps its own time, so nothing arrives from the future.
    c.reports.forEach((r) => { r.received_at = new Date(Math.min(Date.parse(r.received_at), Date.now())).toISOString(); r.created_at = new Date(Math.min(Date.parse(r.created_at), Date.now())).toISOString() })
    for (let k = 0; k < 3000; k += 100) { const p = c.reports.slice(k, k + 100); await commit({ reports: p, processing_queue: p.map(queueFor) }) }
    const real = blankReport({ mode: 'live', channel: 'app', created_at: now(), received_at: now(), ...gps(U('fulgazi')), people: 2, water_level: 2, danger: 'food' }); await commit({ reports: [real], processing_queue: [queueFor(real)] })
    const t0 = performance.now(), first = await claim(tok); expect(first.map((x) => x.report_id)).toEqual([real.id])
    for (let b = first; b.length; b = await claim(tok)) await commit(analyse(await load(b[0].mode), b.map((x) => x.report_id), now()))
    const s = (performance.now() - t0) / 1000
    const n = async (q: string) => Number((await db.query<{ n: string }>(q)).rows[0].n)
    const have = new Set((await db.query<{ id: string }>('select id from reports')).rows.map((r) => r.id)); expect(c.reports.filter((r) => !have.has(r.id))).toHaveLength(0)
    expect(await n("select count(*) n from reports where status = 'saved'")).toBe(0); expect(await n("select count(*) n from processing_queue where state = 'waiting'")).toBe(0)
    expect(s).toBeLessThan(60)
  }, 110000)
})
