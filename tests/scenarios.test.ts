import 'fake-indexeddb/auto'
import type { PGlite } from '@electric-sql/pglite'
import { writeFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Action } from '@/core/actions'
import { makePlan } from '@/core/allocate'
import { seeded } from '@/core/crowd'
import { nearby, trust } from '@/core/explain'
import { blankReport, queueFor } from '@/core/pipeline'
import { band } from '@/core/score'
import type { Incident, Report, World } from '@/core/types'
import { U, near } from './helpers'
import { client, newDatabase, USERS, type Who } from './support/pgclient'

/**
 * The ten situations from the test plan, run through the real route handlers, the real worker and a real Postgres.
 * Only the account server is a stand-in: "test-admin" is the token of the admin, and so on.
 * With EVIDENCE=1 every input and result is written to src/data/evidence.json; docs/TEST_SCENARIOS.md is made from it.
 */
const h = vi.hoisted(() => ({ client: null as unknown, after: [] as Promise<unknown>[] }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => h.client }))
vi.mock('next/server', () => ({ after: (f: () => Promise<unknown>) => { h.after.push(f()) } }))

let db: PGlite, report: (r: Request) => Promise<Response>, status: (r: Request) => Promise<Response>, actRoute: (r: Request) => Promise<Response>, staff: (r: Request) => Promise<Response>, drill: (r: Request) => Promise<Response>
type Row = { id: string; scenario: string; objective: string; input: string; expected: string; actual: string; result: 'PASS' | 'FAIL' }
const rows: Row[] = [], extra: Record<string, unknown> = {}
const TITLE: Record<string, string> = { S1: 'Normal emergency', S2: 'Duplicate SOS', S3: 'Conflicting reports', S4: 'Inaccurate location', S5: 'Several emergencies at once', S6: 'Not enough teams', S7: 'Conditions change', S8: 'Network failure', S9: 'Who may do what', S10: 'Data integrity' }
/** Writes the result down first and only then judges it, so a failure is recorded too. */
function check(id: string, objective: string, input: string, expected: string, actual: string, pass: boolean) {
  rows.push({ id, scenario: TITLE[id.split('.')[0]], objective, input, expected, actual, result: pass ? 'PASS' : 'FAIL' })
  expect(pass, `${id}: expected ${expected}, got ${actual}`).toBe(true)
}
const settle = async () => { while (h.after.length) await Promise.all(h.after.splice(0)) }
const J = (path: string, body: unknown, who?: Who | string, ip = '10.0.0.1') => new Request(`http://test${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(who ? { authorization: `Bearer ${who in USERS ? `test-${who}` : who}` } : {}) }, body: JSON.stringify(body) })
const sos = (r: Partial<Report> = {}) => ({ id: crypto.randomUUID(), device_id: crypto.randomUUID(), created_at: new Date().toISOString(), people: 4, water_level: 3, danger: 'trapped', ...r })
const at = (p: { lat: number; lng: number }) => ({ lat: p.lat, lng: p.lng, radius_m: 30, loc_source: 'gps' as const })
const send = async (...reports: object[]) => { const r = await report(J('/api/report', { mode: 'drill', reports })), b = await r.json(); await settle(); return { code: r.status, body: b as { received: string[] } } }
const go = async (action: Action | object, who: Who | string | undefined = 'operator') => { const r = await actRoute(J('/api/act', { mode: 'drill', action }, who)); const b = (await r.json()) as { ok: boolean; error?: { en: string } }; await settle(); return { code: r.status, why: b.error?.en ?? '' } }
const world = async () => (await db.query<{ w: World }>("select load_world('drill') w")).rows[0].w
const as = async <T>(who: Who | null, sql: string) => {
  await db.exec(`set role ${who ? 'authenticated' : 'anon'}; select set_config('app.uid', '${who ? USERS[who] : ''}', false)`)
  try { return (await db.query<T>(sql)).rows } finally { await db.exec('reset role') }
}
const caseOf = (w: World, id: string) => w.incidents.find((i) => i.id === w.reports.find((r) => r.id === id)?.incident_id)!
const plan = (w: World) => makePlan(w, new Date().toISOString())
const team = async (name: string, p: { lat: number; lng: number }, x: object = {}) => { await go({ type: 'team', row: { name, kind: 'boat', capacity: 8, can_treat: false, lat: p.lat, lng: p.lng, ...x } }, 'admin'); return (await world()).teams.find((t) => t.name === name)! }
const crewOf = (who: Who, team_id: string | null) => db.query('insert into profiles (user_id, name, role, team_id) values ($1, $2, $3, $4) on conflict (user_id) do update set team_id = excluded.team_id, role = excluded.role', [USERS[who], who, who === 'crew' || who === 'other' ? 'responder' : who, team_id])
const citizen = async (id: string) => ((await (await status(new Request(`http://test/api/report?ids=${id}`))).json()) as { reports: { code: string | null; incident: string | null; job: { status: string; team: { name: string } } | null }[] }).reports[0]
const F = U('fulgazi'), M = U('munshirhat')

beforeAll(async () => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://test'); vi.stubEnv('SUPABASE_SECRET_KEY', 'test'); vi.stubEnv('GEMINI_API_KEY', '')
  db = await newDatabase(); h.client = client(db)
  ;({ POST: report, GET: status } = await import('@/app/api/report/route')); ({ POST: actRoute } = await import('@/app/api/act/route')); ({ POST: staff } = await import('@/app/api/staff/route')); ({ POST: drill } = await import('@/app/api/drill/route'))
  for (const w of ['admin', 'operator', 'volunteer'] as const) await crewOf(w, null)
}, 60000)
beforeEach(async () => { await db.query("update profiles set team_id = null where role = 'responder'"); await db.query('select reset_drill()'); await db.query('delete from rate_hits') })
afterAll(() => { if (process.env.EVIDENCE) writeFileSync('src/data/evidence.json', `${JSON.stringify({ madeAt: new Date().toISOString(), rows, ...extra }, null, 1)}\n`) })

describe('the ten situations, from the phone to the database', () => {
  it('S1 normal emergency', async () => {
    const boat = await team('Boat 1', near(F, 900)); await go({ type: 'shelter', row: { name: 'Fulgazi School', lat: F.lat, lng: F.lng, capacity: 60 } }, 'admin'); await crewOf('crew', boat.id)
    const x = sos({ ...at(near(F, 200)), people: 5, children: 2, water_level: 5, phone: '01711000001', raw_text: 'We are on the roof with two children' })
    const r = await send(x), rec = (await db.query<{ n: number }>('select count(*)::int n from reports where id = $1', [x.id])).rows[0].n
    check('S1.1', 'The SOS is stored before the phone hears "received"', '5 people, 2 children, water at the roof, GPS, phone number', 'HTTP 200, the ID under "received", 1 row in the database', `HTTP ${r.code}, received ${r.body.received.includes(x.id)}, ${rec} row`, r.code === 200 && r.body.received[0] === x.id && rec === 1)
    let w = await world(); const i = caseOf(w, x.id)
    check('S1.2', 'The engine makes a case with a place, a priority and reasons', 'The same SOS', 'A case in Fulgazi, named Critical or High, with reasons for both scores', `${i.code}, ${i.union_id}, priority ${i.priority} (${band(i)}), reliability ${i.reliability}, ${i.priority_reasons.length} + ${i.reliability_reasons.length} reasons`, i.union_id === 'fulgazi' && ['critical', 'high'].includes(band(i)) && i.priority_reasons.length >= 4 && i.reliability_reasons.length >= 2)
    const s = plan(w).suggestions[0]
    check('S1.3', 'The control room gets a suggestion with reasons', '1 boat with 8 seats, 1 shelter with 60 places', 'Boat 1 to Fulgazi School, with reasons, nothing sent yet', `${w.teams.find((t) => t.id === s.team_id)!.name} to ${w.shelters.find((q) => q.id === s.shelter_id)!.name}: ${s.reasons.map((q) => q.en).join('; ')}. Tasks: ${w.assignments.length}`, s.team_id === boat.id && !!s.shelter_id && w.assignments.length === 0)
    const steps = [`${(await citizen(x.id)).incident}`]
    await go({ type: 'approve', incident_id: i.id, team_id: s.team_id, shelter_id: s.shelter_id, people: s.people }); const id = (await world()).assignments[0].id; steps.push((await citizen(x.id)).job!.status)
    const crewSees = (await as<{ w: World }>('crew', "select load_world('drill') w"))[0].w.assignments.length
    await go({ type: 'accept', assignment_id: id }, 'crew')
    for (const st of ['on_way', 'arrived'] as const) { await go({ type: 'progress', assignment_id: id, status: st }, 'crew'); steps.push((await citizen(x.id)).job!.status) }
    await go({ type: 'progress', assignment_id: id, status: 'done', people_rescued: 5 }, 'crew'); const end = await citizen(x.id); steps.push(`${end.job!.status}/${end.incident}`)
    check('S1.4', 'Admin sends, crew works, and the family sees every step', 'Approve, accept, on the way, arrived, 5 rescued', 'The crew sees 1 task; the family sees open, approved, on_way, arrived, done/rescued', `Crew sees ${crewSees} task; family saw ${steps.join(', ')}`, crewSees === 1 && steps.join() === 'open,approved,on_way,arrived,done/rescued')
    w = await world(); const sh = w.shelters[0], t = w.teams[0]
    check('S1.5', 'The books agree at the end', 'The finished task', 'Shelter 5 inside and 0 reserved, boat free, case rescued with 5 people', `Shelter ${sh.occupied} inside, ${sh.reserved} reserved; boat ${t.status}; case ${w.incidents[0].status} with ${w.incidents[0].rescued_count}`, sh.occupied === 5 && sh.reserved === 0 && t.status === 'free' && w.incidents[0].status === 'rescued' && w.incidents[0].rescued_count === 5)
  })

  it('S2 duplicate SOS', async () => {
    const a = [0, 1, 2, 3].map((k) => sos({ ...at(near(F, k * 25)), people: 6, water_level: 4, phone: `0171100010${k}`, ...(k === 3 ? { carried_by: 'Boat 2' } : {}) })); await send(...a.slice(0, 2)); await send(a[2]); await send(a[3])
    let w = await world(); let i = caseOf(w, a[0].id)
    check('S2.1', 'Four people report the same house', '4 phones within 75 m, 6 people, water at the chest; one carried by a boat', '1 case, 4 reports kept, 4 separate sources', `${w.incidents.length} case, ${w.reports.filter((r) => r.incident_id === i.id).length} reports kept, ${i.source_count} sources, reliability ${i.reliability}`, w.incidents.length === 1 && w.reports.filter((r) => r.incident_id === i.id).length === 4 && i.source_count === 4)
    const why = w.reports.filter((r) => r.match_score != null).map((r) => `${Math.round(r.match_score! * 100)}%`)
    check('S2.2', 'Each join has a number behind it', 'The same reports', '3 joins, each at 67% or more', `Match ${why.join(', ')}`, why.length === 3 && w.reports.every((r) => r.match_score == null || r.match_score >= 0.67))
    const b = sos({ ...at(near(F, 340)), people: 2, sick: 1, water_level: 2, danger: 'medical', phone: '01711000200' }); await send(b); w = await world()
    const n = nearby(w, caseOf(w, b.id))[0]
    check('S2.3', 'A different emergency close by stays separate, and the reason is shown', '2 people, 1 sick, water at the knee, about 300 m away', '2 cases, with the reasons', `${w.incidents.length} cases. ${Math.round(n.match.score * 100)}% match: ${n.match.reasons.map((r) => r.en).join('; ')}`, w.incidents.length === 2 && n.verdict === 'separate' && n.match.reasons.some((r) => r.key === 'other_danger'))
    const words = 'We are 7 people stuck on the roof, please send a boat', c = sos({ ...at(F), people: 7, raw_text: words, lat: near(F, 1500).lat }), d = sos({ ...at(U('sonagazi')), people: 7, raw_text: words }); await send(c); await send(d); w = await world()
    check('S2.4', 'The same words from two places are two emergencies', 'The same sentence from Fulgazi and Sonagazi', 'Two different cases', `${caseOf(w, c.id).code} and ${caseOf(w, d.id).code}`, caseOf(w, c.id).id !== caseOf(w, d.id).id)
    await db.query('select reset_drill()'); const post = 'ফুলগাজী বাজারের পাশে ৯ জন মানুষ ছাদে আটকা পড়েছে সবাই শেয়ার করুন'
    for (let k = 0; k < 5; k++) await go({ type: 'report', report: { channel: 'social', raw_text: post } }); w = await world(); i = w.incidents[0]
    check('S2.5', 'One post copied five times is one source', 'The same Facebook text typed in 5 times', '1 case, 1 source, marked as copied', `${w.incidents.length} case, ${i.source_count} source, ${i.reliability_reasons.find((r) => r.key === 'copied')?.en ?? 'not marked'}`, w.incidents.length === 1 && i.source_count === 1 && i.reliability_reasons.some((r) => r.key === 'copied'))
  })

  it('S3 conflicting reports', async () => {
    const a = sos({ ...at(F), people: 5, water_level: 5, phone: '01711000301' }), b = sos({ ...at(near(F, 20)), people: 5, water_level: 1, phone: '01711000302' }); await send(a); let w = await world(); const before = caseOf(w, a.id)
    await send(b); w = await world(); let i = caseOf(w, a.id)
    check('S3.1', 'Two neighbours disagree about the water', 'First "roof", then another phone says "ankle", same house', '1 case, marked Conflicting, with the reason', `${w.incidents.length} case, "${trust(i)}", ${i.reliability_reasons.find((r) => r.key === 'conflict')?.en ?? 'no reason'} (${i.reliability_reasons.find((r) => r.key === 'conflict')?.points})`, w.incidents.length === 1 && trust(i) === 'conflicting' && i.reliability_reasons.some((r) => r.key === 'conflict'))
    check('S3.2', 'Until somebody checks, the plan is made for the worse of the two', 'The same case', 'Water stays at the roof, the case stays Critical or High', `Water level ${before.water_level} then ${i.water_level}, priority ${before.priority} then ${i.priority} (${band(i)})`, i.water_level === 5 && ['critical', 'high'].includes(band(i)))
    await go({ type: 'correct', incident_id: i.id, change: { water_level: 2 } }); await go({ type: 'verify', incident_id: i.id, result: 'confirmed', note: 'Called, water at the knee' }); w = await world(); i = caseOf(w, a.id)
    check('S3.3', 'A phone call settles it', 'The operator calls, sets "knee" and presses Confirmed', 'Water at the knee, Verified, the check is written down', `Water level ${i.water_level}, "${trust(i)}", ${w.verifications.length} check by ${w.verifications[0]?.by_name}`, i.water_level === 2 && trust(i) === 'verified' && w.verifications.length === 1)
    const c = sos({ ...at(M), people: 3, phone: '01711000303' }), d = sos({ ...at(near(M, 15)), people: 20, phone: '01711000304' }); await send(c); await send(d); w = await world(); const r = w.reports.find((x) => x.id === d.id)!
    check('S3.4', 'When the difference is too big, a person is asked', '3 people, then 20 people from the same spot', 'Not joined by the machine; the Inbox asks', `Report is "${r.status}", ${Math.round((r.match_score ?? 0) * 100)}% match`, r.status === 'review' && r.suggested_incident_id === caseOf(w, c.id).id)
    await go({ type: 'report', report: { channel: 'social', raw_text: 'সোনাগাজীতে ২০০ জন মানুষ ডুবে যাচ্ছে', union_id: 'sonagazi' } }); w = await world(); i = w.incidents.find((x) => x.people === 200)!
    check('S3.5', 'A rumour is not treated as a fact', 'One Facebook post: "200 people drowning in Sonagazi"', 'May be misleading, call first, counted as 20, no team suggested, not deleted', `"${trust(i)}", ${plan(w).waiting.find((x) => x.incident_id === i.id)?.why.en}; ${i.priority_reasons.find((x) => x.key === 'people')?.en}; case ${i.status}`, trust(i) === 'misleading' && plan(w).waiting.some((x) => x.incident_id === i.id && x.why.key === 'call_first') && !plan(w).suggestions.some((s) => s.incident_id === i.id) && i.status === 'open')
  })

  it('S4 inaccurate location', async () => {
    await team('Boat 1', M)
    const a = sos({ union_id: 'munshirhat', people: 4, water_level: 4, phone: '01711000401' }); await send(a); let w = await world(); const i = caseOf(w, a.id)
    check('S4.1', 'Only the union is known', 'No GPS, "Munshirhat" chosen from the list', 'A wide circle on the map, no boat, one question to ask', `Circle ${i.radius_m} m, ${plan(w).suggestions.length} suggestions, "${plan(w).waiting[0]?.why.en}"`, (i.radius_m ?? 0) > 800 && plan(w).suggestions.length === 0)
    await go({ type: 'verify', incident_id: i.id, result: 'confirmed' }); await go({ type: 'correct', incident_id: i.id, change: { ...near(M, 400), radius_m: 80 } }); w = await world()
    check('S4.2', 'The operator corrects the place by hand', 'A tap on the map during the call', 'The circle shrinks and a boat is suggested', `Circle ${caseOf(w, a.id).radius_m} m, ${plan(w).suggestions.length} suggestion, ${plan(w).suggestions[0]?.minutes} min`, caseOf(w, a.id).radius_m === 80 && plan(w).suggestions.length === 1)
    const b = sos({ lat: 48.85, lng: 2.35, radius_m: 20, loc_source: 'gps', union_id: 'lemua' }); await send(b); w = await world(); const r = w.reports.find((x) => x.id === b.id)!
    check('S4.3', 'GPS outside the area is not believed', 'A point in Paris, union Lemua chosen', 'The union is used instead', `Union ${r.union_id}, source ${r.loc_source}`, r.union_id === 'lemua' && r.loc_source === 'union')
    const c = sos({ danger: null, people: null, water_level: null, raw_text: 'kothay achi jani na, please help' } as never); await send(c); w = await world()
    check('S4.4', 'No place at all', '"I do not know where I am, please help"', 'Not lost: a case without a place that asks for a call, and no boat', `Case ${caseOf(w, c.id).code}: "${plan(w).waiting.find((x) => x.incident_id === caseOf(w, c.id).id)?.why.en}"`, plan(w).waiting.some((x) => x.incident_id === caseOf(w, c.id).id && x.why.key === 'no_place'))
    const d = sos({ union_id: 'lemua', people: 4, water_level: 3, phone: '01711000405' }); await send(d); w = await world()
    check('S4.5', 'Two vague reports are never joined by the machine', 'A second report that names only Lemua', 'A separate case', `${caseOf(w, b.id).code} and ${caseOf(w, d.id).code}`, caseOf(w, b.id).id !== caseOf(w, d.id).id)
  })

  const six = () => [
    ['House collapsing, 6 people, 3 children', sos({ ...at(near(F, 0)), people: 6, children: 3, water_level: 4, danger: 'building' })], ['Drowning, 4 people', sos({ ...at(near(F, 1300)), people: 4, water_level: 5, danger: 'drowning' })],
    ['Sick person, 3 people', sos({ ...at(near(F, 2600)), people: 3, sick: 1, water_level: 3, danger: 'medical' })], ['Trapped, 8 people, water at the waist', sos({ ...at(near(F, -1300)), people: 8, water_level: 3 })],
    ['Trapped, 2 people, water at the knee', sos({ ...at(near(F, -2600)), people: 2, water_level: 2 })], ['No food, 5 people, water at the ankle', sos({ ...at(near(F, 0, 2200)), people: 5, water_level: 1, danger: 'food' })],
  ] as [string, ReturnType<typeof sos>][]
  it('S5 several emergencies at once', async () => {
    for (let k = 0; k < 6; k++) await team(`Boat ${k + 1}`, near(F, 300 * k, -500), { capacity: 10, can_treat: k === 5 }); await go({ type: 'resource', row: { name: 'First aid', kind: 'medkit', qty: 1, team_id: (await world()).teams.find((t) => t.name === 'Boat 6')!.id } }, 'admin')
    const list = six(); await send(...list.map((x) => x[1])); const w = await world(), order = [...w.incidents].sort((a, b) => b.priority_raw - a.priority_raw), name = (i: Incident) => list.find((x) => caseOf(w, x[1].id).id === i.id)![0]
    check('S5.1', 'Six different emergencies arrive in the same second', list.map((x) => x[0]).join('; '), '6 cases; collapsing house and drowning first, hunger and knee-deep water last', order.map((i) => `${name(i)}: ${i.priority} (${band(i)})`).join('; '), order.length === 6 && order.slice(4).every((i) => i.danger === 'food' || i.water_level === 2) && order.slice(0, 2).every((i) => ['building', 'drowning'].includes(i.danger)))
    const p = plan(w), boats = new Set(p.suggestions.map((s) => s.team_id)), sick = p.suggestions.find((s) => w.incidents.find((i) => i.id === s.incident_id)!.sick > 0)!
    check('S5.2', 'Six boats are free', '6 boats, one with first aid', 'One boat for each case that a boat can reach, and first aid goes to the sick person', `${p.suggestions.length} suggestions, ${boats.size} different boats; the sick person gets ${w.teams.find((t) => t.id === sick.team_id)!.name} (${sick.reasons.map((r) => r.en).join('; ')}); ${p.waiting.map((x) => x.why.en).join('; ') || 'nobody waits'}`, boats.size === p.suggestions.length && sick.medkit && p.suggestions.length + p.waiting.length === 6)
  })

  it('S6 not enough teams', async () => {
    await team('Boat A', near(F, 600)); await team('Boat B', near(F, 900, 200)); const list = six(); await send(...list.map((x) => x[1]))
    let w = await world(), p = plan(w); const name = (id: string) => list.find((x) => caseOf(w, x[1].id).id === id)![0]
    check('S6.1', 'Six cases, two boats', 'The six cases above, Boat A and Boat B with 8 seats each', '2 suggestions for danger to life, 4 cases wait and each one says why', `Goes: ${p.suggestions.map((s) => name(s.incident_id)).join(' and ')}. Waits: ${p.waiting.map((x) => `${name(x.incident_id)} (${x.why.en})`).join('; ')}`, p.suggestions.length === 2 && p.waiting.length === 4 && p.suggestions.every((s) => ['building', 'drowning'].includes(w.incidents.find((i) => i.id === s.incident_id)!.danger)))
    for (const s of p.suggestions) await go({ type: 'approve', incident_id: s.incident_id, team_id: s.team_id, shelter_id: null, people: s.people }); w = await world(); p = plan(w)
    check('S6.2', 'Both boats are away', 'The two suggestions approved', 'No third team is invented; the rest stay on the list', `${p.suggestions.length} suggestions, ${p.waiting.length} waiting: ${[...new Set(p.waiting.map((x) => x.why.en))].join('; ')}`, p.suggestions.length === 0 && p.waiting.length === 4)
    const id = w.assignments[0].id; await go({ type: 'progress', assignment_id: id, status: 'done', people_rescued: 6 }); w = await world(); p = plan(w)
    check('S6.3', 'One boat comes back', 'Boat A finishes', 'It is suggested at once for the next best case', `Next: ${name(p.suggestions[0].incident_id)}, ${p.suggestions[0].reasons[0].en.toLowerCase()}`, p.suggestions.length === 1)
    await db.query('select reset_drill()'); const big = sos({ ...at(F), people: 14, water_level: 4 }); await team('Small', near(F, 200), { capacity: 6 }); await team('Large', near(F, 2500), { capacity: 10 }); await send(big); w = await world(); p = plan(w)
    check('S6.4', 'One boat is too small', '14 people, boats with 6 and 10 seats', 'Both boats go, and together they take all 14', p.suggestions.map((s) => `${w.teams.find((t) => t.id === s.team_id)!.name} takes ${s.people}`).join(', '), p.suggestions.length === 2 && p.suggestions.reduce((s, x) => s + x.people, 0) === 14)
    await db.query('select reset_drill()'); const ill = sos({ ...at(F), people: 3, sick: 1, water_level: 3, danger: 'medical' }); await team('Near, no first aid', near(F, 300)); const kit = await team('Has first aid', near(F, 1200), { can_treat: true }); await go({ type: 'resource', row: { name: 'Kit', kind: 'medkit', qty: 1, team_id: kit.id } }, 'admin'); await send(ill); w = await world(); p = plan(w)
    check('S6.5', 'The nearest boat is not always sent, and the reason is written', 'A sick person; the nearer boat has no first aid', 'The boat with first aid, and why', `${w.teams.find((t) => t.id === p.suggestions[0].team_id)!.name}: ${p.suggestions[0].reasons.map((r) => r.en).join('; ')}`, p.suggestions[0].team_id === kit.id && p.suggestions[0].reasons.some((r) => r.key === 'closer'))
  })

  it('S7 conditions change', async () => {
    const boat = await team('Boat 1', near(F, 2500)); await crewOf('crew', boat.id); const a = sos({ ...at(F), people: 5, water_level: 2, phone: '01711000701', device_id: 'phone-a' }); await send(a); let w = await world(); const one = caseOf(w, a.id)
    await send(sos({ ...at(F), people: 5, water_level: 5, phone: '01711000701', device_id: 'phone-a' })); w = await world(); let i = caseOf(w, a.id)
    check('S7.1', 'The water rises', 'The same phone: knee, later roof', 'Priority goes up, trust does not fall, the change is explained', `Priority ${one.priority} then ${i.priority}, reliability ${one.reliability} then ${i.reliability}, "${JSON.parse(i.priority_change!).en}"`, i.priority > one.priority && i.reliability >= one.reliability && i.previous_priority === one.priority)
    const s = plan(w).suggestions[0]; await go({ type: 'approve', incident_id: s.incident_id, team_id: s.team_id, shelter_id: null, people: 5 }); let job = (await world()).assignments[0]; await go({ type: 'progress', assignment_id: job.id, status: 'on_way' }, 'crew')
    const mid = job.route[Math.floor(job.route.length / 2)], half = job.route.length > 2 ? { lat: mid[0], lng: mid[1] } : { lat: (job.route[0][0] + job.route.at(-1)![0]) / 2, lng: (job.route[0][1] + job.route.at(-1)![1]) / 2 }
    await go({ type: 'road_blocked', assignment_id: job.id, ...half, affects: 'water', label: 'Fallen bridge' }, 'crew'); w = await world(); const now = w.assignments[0]
    check('S7.2', 'The way is blocked while the boat is moving', 'The crew presses "Blocked" halfway', 'A new way around, or the boat is released and the case is open again', `Task ${now.status} (${now.note}), ${job.minutes} min before, ${now.minutes} min now, ${w.road_blocks.length} closed way on every map`, w.road_blocks.length === 1 && ((now.note === 'new_route' && now.route.length > 2) || (now.status === 'cancelled' && w.incidents[0].status === 'open')))
    await db.query('select reset_drill()'); const b = await team('Boat 1', near(F, 500)); const low = sos({ ...at(near(F, 3000)), people: 2, water_level: 2 }); await send(low); w = await world(); await go({ type: 'approve', incident_id: caseOf(w, low.id).id, team_id: b.id, shelter_id: null, people: 2 }); job = (await world()).assignments[0]
    const worse = sos({ ...at(near(F, 300)), people: 7, children: 3, water_level: 5, danger: 'drowning' }); await send(worse); w = await world(); const mv = plan(w).moves[0]; i = caseOf(w, worse.id)
    check('S7.3', 'A much worse case appears while the only boat is under way', '2 people at the knee; then 7 people drowning nearby', 'The system offers to move the boat and does not move it by itself', `${mv?.reason.en ?? 'no offer'}; the task is still "${w.assignments[0].status}" for the first case`, mv?.to === i.id && w.assignments[0].incident_id === caseOf(w, low.id).id)
    await go({ type: 'move_team', assignment_id: job.id, incident_id: i.id }); w = await world()
    check('S7.4', 'The operator agrees', 'Press "Move"', 'The boat goes to the worse case, the first case is open again', `First case ${caseOf(w, low.id).status}, worse case ${caseOf(w, worse.id).status}`, caseOf(w, low.id).status === 'open' && caseOf(w, worse.id).status === 'assigned')
  })

  it('a server clock that runs ahead of the database does not keep an SOS waiting', async () => {
    const x = { id: crypto.randomUUID() }, ahead = new Date(Date.now() + 8000).toISOString(), q = queueFor(blankReport({ id: x.id, mode: 'drill', channel: 'app', received_at: ahead }))
    const claimed = async (next: string) => { // the database compares this time with its own clock
      await db.query("insert into reports (id, mode, channel, raw_text, created_at, received_at, loc_source, status) values ($1, 'drill', 'app', '', $2, $2, 'none', 'saved') on conflict do nothing", [x.id, ahead]); await db.query('delete from processing_queue')
      await db.query("insert into processing_queue (report_id, mode, attempts, next_try_at, state, created_at, urgent) values ($1, 'drill', 0, $2, 'waiting', now(), true)", [x.id, next])
      const t = crypto.randomUUID(), n = (await db.query('select * from claim_queue($1, 5)', [t])).rows.length; await db.query('select release_worker($1)', [t]); return n
    }
    expect(await claimed(ahead)).toBe(0); expect(await claimed(q.next_try_at)).toBe(1)
  })
  it('S8 network failure', async () => {
    const levels: object[] = []
    for (const loss of [0, 0.3, 0.6]) {
      await db.query('select reset_drill()'); await db.query('delete from rate_hits'); const g = seeded(800 + loss * 10); let wrong = 0, tries = 0, lostAnswers = 0, all = 0, got = 0, most = 0; const ids: string[] = []
      for (let k = 0; k < 40; k++) {
        const box = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (x: string) => box.get(x) ?? null, setItem: (x: string, v: string) => box.set(x, v) }); vi.resetModules()
        const s = await import('@/lib/store'); for (const o of await s.outbox()) await s.dropOut(o.id)
        // First there is no network at all.
        vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch') }); const mine: string[] = []
        for (let q = 0; q <= k % 3; q++) mine.push((await s.writeReport({ people: 3, water_level: 4, danger: 'trapped', ...at(near(U(k % 2 ? 'fulgazi' : 'munshirhat'), (k % 20) * 500 - 5000, q * 700)) }, 'drill')).id)
        await s.sendNow(); if ((await s.outbox()).some((o) => o.received_at)) wrong++
        // Then a bad one: the question or the answer gets lost on the way.
        vi.stubGlobal('fetch', async (u: string, o: RequestInit) => {
          if (g.r() < loss) throw new TypeError('Failed to fetch')
          const r = await report(new Request(`http://test${u}`, { ...o, headers: { ...(o.headers as object), 'x-forwarded-for': `10.1.${k}.1` } }))
          if (g.r() < loss) { lostAnswers++; throw new TypeError('Failed to fetch') }
          return r
        })
        let n = 0; for (; n < 60; n++) { if ((await s.outbox()).every((o) => o.received_at)) break; await s.sendNow(); const said = (await s.outbox()).filter((o) => o.received_at).map((o) => o.id); if (said.length) { const have = (await db.query<{ n: number }>('select count(*)::int n from reports where id = any($1)', [said])).rows[0].n; if (have !== said.length) wrong++ } }
        tries += n; most = Math.max(most, n); all += mine.length; got += (await s.outbox()).filter((o) => o.received_at).length; ids.push(...mine)
      }
      await settle(); const stored = (await db.query<{ n: number; d: number }>("select count(*)::int n, count(distinct id)::int d from reports where mode = 'drill'")).rows[0]
      levels.push({ loss, phones: 40, sos: all, delivered: got, stored: stored.n, twice: stored.n - stored.d + Math.max(0, stored.n - all), wrong, lostAnswers, meanTries: Math.round((tries / 40) * 10) / 10, mostTries: most })
      check(`S8.${levels.length}`, loss ? `A bad network: ${loss * 100}% of requests and ${loss * 100}% of answers are lost` : 'No network, then a good one', `40 phones, ${all} SOS written with no network`, 'All arrive, each once, and no phone says "received" too early', `${got} of ${all} arrived, ${stored.n} rows, ${lostAnswers} answers lost after saving, ${wrong} false "received"; on average ${Math.round((tries / 40) * 10) / 10} tries, at most ${most}`, got === all && stored.n === all && wrong === 0)
    }
    extra.sync = levels; vi.unstubAllGlobals()
  }, 110000)

  it('S9 who may do what', async () => {
    const t1 = await team('Boat 1', near(F, 500)), t2 = await team('Boat 2', near(F, 900)); await crewOf('crew', t1.id); await crewOf('other', t2.id)
    const a = sos({ ...at(F), phone: '01711000901', sender_name: 'Test Person', water_level: 4 }), b = sos({ ...at(near(M, 2000)), phone: '01711000902', water_level: 4 }); await send(a, b); const w = await world(), i = caseOf(w, a.id), approve = { type: 'approve', incident_id: i.id, team_id: t1.id, shelter_id: null, people: 4 }
    const no = await go(approve, ''), fake = await go(approve, 'made-up-token')
    check('S9.1', 'Nobody without a valid sign-in can decide', 'Approve with no token, then with a made-up one', 'HTTP 401 twice, no task', `HTTP ${no.code} and ${fake.code}, ${(await world()).assignments.length} tasks`, no.code === 401 && fake.code === 401 && (await world()).assignments.length === 0)
    const crew = await go(approve, 'crew'), vol = await go(approve, 'volunteer'), v2 = await go({ type: 'verify', incident_id: i.id, result: 'false' }, 'crew')
    check('S9.2', 'Crew and volunteers cannot do the work of the control room', 'Approve by a crew and a volunteer; "False" by a crew', 'Refused three times', `HTTP ${crew.code}, ${vol.code}, ${v2.code}: "${crew.why}"`, [crew, vol, v2].every((x) => x.code === 409) && (await world()).assignments.length === 0)
    await go(approve); const job = (await world()).assignments[0], theirs = await go({ type: 'progress', assignment_id: job.id, status: 'done', people_rescued: 4 }, 'other')
    check('S9.3', 'A crew cannot touch the task of another crew', 'Boat 2 tries to finish the task of Boat 1', 'Refused, the task does not change', `HTTP ${theirs.code}: "${theirs.why}", task ${(await world()).assignments[0].status}`, theirs.code === 409 && (await world()).assignments[0].status === 'approved')
    const adm = await Promise.all((['operator', 'crew', 'volunteer'] as const).map(async (x) => (await staff(J('/api/staff', { email: 'a@example.test', name: 'x', role: 'admin' }, x))).status)), dr = (await drill(J('/api/drill', { do: 'prepare' }, 'operator'))).status, org = await go({ type: 'org', row: { name: 'X', kind: 'ngo', verified: true } }, 'operator')
    check('S9.4', 'Only an admin makes accounts, resets the Drill or trusts an organisation', 'The same requests by an operator, a crew and a volunteer', 'HTTP 403 or refused', `Accounts ${adm.join(', ')}; Drill ${dr}; organisation ${org.code}`, adm.every((x) => x === 403) && dr === 403 && org.code === 409)
    const see = async (x: Who) => { const v = (await as<{ w: World }>(x, "select load_world('drill') w"))[0].w; return [v.incidents.length, v.reports.length] }, c1 = await see('crew'), o1 = await see('operator'), v1 = await see('volunteer')
    check('S9.5', 'The database itself hides private data', 'The same question to the database by an operator, the crew and a volunteer', 'Operator 2 cases, crew only its own, volunteer none', `Cases and reports: operator ${o1.join('/')}, crew ${c1.join('/')}, volunteer ${v1.join('/')}`, o1.join() === '2,2' && c1.join() === '1,1' && v1.join() === '0,0')
    const anon = await as(null, 'select * from reports').then(() => 'read', (e: Error) => e.message), write = await as('admin', "update incidents set status = 'false'").then(() => 'written', (e: Error) => e.message), pub = JSON.stringify(await citizen(a.id))
    check('S9.6', 'The public sees no private data, and no browser can write', 'Read reports without sign-in; write a table as admin; ask for the SOS status', 'Refused, refused, and a status without name or phone', `"${anon}"; "${write}"; status holds a name or phone: ${/01711|Test Person/.test(pub)}`, /denied/.test(anon) && /denied/.test(write) && !/01711|Test Person/.test(pub))
  })

  it('S10 data integrity', async () => {
    const t = await team('Boat 1', near(F, 500)); await crewOf('crew', t.id); await go({ type: 'shelter', row: { name: 'School', lat: F.lat, lng: F.lng, capacity: 30 } }, 'admin')
    const a = sos({ ...at(F), people: 4, water_level: 4 }); for (let k = 0; k < 6; k++) await send(a); await Promise.all([1, 2, 3, 4].map(() => report(J('/api/report', { mode: 'drill', reports: [a] })))); await settle()
    const n = (await db.query<{ r: number; i: number; q: number }>("select (select count(*)::int from reports) r, (select count(*)::int from incidents where mode = 'drill') i, (select count(*)::int from incident_reports where removed_at is null) q")).rows[0]
    check('S10.1', 'The same SOS sent ten times', '6 times in a row, 4 times at once', '1 report, 1 case, 1 link', `${n.r} report, ${n.i} case, ${n.q} link`, n.r === 1 && n.i === 1 && n.q === 1)
    let w = await world(); const i = w.incidents[0], ap = { type: 'approve', incident_id: i.id, team_id: t.id, shelter_id: w.shelters[0].id, people: 4 }, two = await Promise.all([go(ap), go(ap, 'admin')]); w = await world()
    check('S10.2', 'Two operators press "Send" at the same moment', 'The same boat and case, twice', 'One task, 4 places reserved, the second is told why', `HTTP ${two.map((x) => x.code).sort().join(' and ')}, ${w.assignments.length} task, ${w.shelters[0].reserved} reserved. "${two.find((x) => x.code !== 200)?.why}"`, w.assignments.length === 1 && w.shelters[0].reserved === 4 && two.filter((x) => x.code === 200).length === 1)
    const id = w.assignments[0].id; for (const s of ['on_way', 'arrived'] as const) await go({ type: 'progress', assignment_id: id, status: s }, 'crew'); await go({ type: 'progress', assignment_id: id, status: 'on_way' }, 'crew'); const mid = (await world()).assignments[0].status
    await go({ type: 'progress', assignment_id: id, status: 'done', people_rescued: 4 }, 'crew'); await go({ type: 'progress', assignment_id: id, status: 'done', people_rescued: 4 }, 'crew'); const back = await go({ type: 'progress', assignment_id: id, status: 'cancelled' }, 'crew'), no = await go({ type: 'decline', assignment_id: id, reason: 'crew' }, 'crew'); w = await world()
    check('S10.3', 'Steps in the wrong order or twice', '"On the way" after "Arrived"; "Done" twice; cancel after the end', 'The task never goes back, and 4 people are counted once', `After "on the way": ${mid}; at the end ${w.assignments[0].status}; cancel HTTP ${back.code}, refuse HTTP ${no.code}; rescued ${w.incidents[0].rescued_count}, shelter ${w.shelters[0].occupied}`, mid === 'arrived' && w.assignments[0].status === 'done' && back.code === 409 && no.code === 409 && w.incidents[0].rescued_count === 4 && w.shelters[0].occupied === 4)
    const adm = (await as<{ w: World }>('operator', "select load_world('drill') w"))[0].w, pub = await citizen(a.id), past = (await as<{ b: { past: { status: string; people_rescued: number }[] } }>('crew', 'select team_board() b'))[0].b.past[0]
    check('S10.4', 'Everybody sees the same end', 'The finished task on the three screens', 'Control room, crew and family agree', `Control room: ${adm.incidents[0].status}, ${adm.incidents[0].rescued_count}; crew: ${past.status}, ${past.people_rescued}; family: ${pub.incident}, ${pub.job!.status}`, adm.incidents[0].status === 'rescued' && past.status === 'done' && past.people_rescued === 4 && pub.incident === 'rescued' && pub.job!.status === 'done')
    const del = await db.query('delete from audit_log').then(() => 'deleted', (e: Error) => e.message), log = (await db.query<{ n: number }>("select count(*)::int n from audit_log where mode = 'drill' and target like $1", [`${i.code}%`]).catch(async () => db.query<{ n: number }>('select count(*)::int n from audit_log'))).rows[0].n
    check('S10.5', 'Every decision is written down and cannot be removed', 'Try to delete the log with the highest rights', 'Refused, the entries are still there', `"${del}", ${log} entries`, /audit/.test(del) && log >= 4)
  })
})
