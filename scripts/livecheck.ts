/**
 * Measures the live server with made-up Drill reports. It never touches real reports.
 * npm run livecheck -- https://your-site [reports]
 * Afterwards an admin presses "Prepare a new Drill" to clear them.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { crowd } from '../src/core/crowd'

const args = process.argv.slice(2).filter((a) => a !== '--'), site = args.find((a) => a.startsWith('http')) ?? 'http://localhost:3210', count = Number(args.find((a) => /^\d+$/.test(a)) ?? 1000)
const env = Object.fromEntries((existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]))
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), post = (path: string, b: unknown, h = {}) => fetch(site + path, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) })
type Row = { id: string; status?: string; code: string | null; incident: string | null }
const look = async (ids: string[]) => {
  const parts = Array.from({ length: Math.ceil(ids.length / 20) }, (_, k) => ids.slice(k * 20, k * 20 + 20)), out: Row[] = []
  for (let k = 0; k < parts.length; k += 10) out.push(...(await Promise.all(parts.slice(k, k + 10).map(async (p) => ((await (await fetch(`${site}/api/report?ids=${p.join(',')}`)).json()) as { reports: Row[] }).reports ?? []))).flat())
  return out
}
const one = async () => {
  const id = randomUUID(), t = Date.now()
  const r = await post('/api/report', { mode: 'drill', reports: [{ id, created_at: new Date().toISOString(), device_id: `live-${id.slice(0, 8)}`, people: 4, water_level: 4, danger: 'trapped', lat: 23.118, lng: 91.435, radius_m: 40, loc_source: 'gps' }] })
  if (!r.ok) throw new Error(`report ${r.status} ${await r.text()}`)
  while (Date.now() - t < 90000) { if ((await look([id]))[0]?.code) return (Date.now() - t) / 1000; await wait(400) }
  throw new Error('the report never reached the map')
}
const smsTime = async () => {
  const before = Date.now(), r = await post('/api/sms', { from: `017${String(Date.now()).slice(-8)}`, text: 'DRILL SOS PARSHURAM 5P 1C CHEST' }, { 'x-resqnet-key': env.SMS_WEBHOOK_KEY })
  if (!r.ok) throw new Error(`sms ${r.status}`)
  return (Date.now() - before) / 1000
}
const appSeconds = await one(); console.log('one app report on the map after', appSeconds.toFixed(1), 's')
const smsSave = env.SMS_WEBHOOK_KEY ? await smsTime() : null; console.log('one SMS saved after', smsSave?.toFixed(1) ?? 'no key', 's')

const c = crowd(Date.now() % 1e6, count, new Date(Date.now() - 1800e3).toISOString(), 'drill', 0.4), t0 = Date.now(), failed: number[] = []
const packs = Array.from({ length: Math.ceil(count / 25) }, (_, k) => c.reports.slice(k * 25, k * 25 + 25))
await Promise.all(packs.map(async (p) => { for (let k = 0; k < 4; k++) { const r = await post('/api/report', { mode: 'drill', reports: p }).catch(() => null); if (r?.ok) return; failed.push(r?.status ?? 0); await wait(1500 * (k + 1)) } }))
const saveSeconds = (Date.now() - t0) / 1000, ids = c.reports.map((r) => r.id)
console.log(count, 'reports saved in', saveSeconds.toFixed(1), 's, tries that failed:', failed.length, [...new Set(failed)])
let rows: Row[] = [], allRead = 0
while (Date.now() - t0 < 300000) { rows = await look(ids); const n = rows.filter((r) => r.code).length; console.log(Math.round((Date.now() - t0) / 1000), 's:', rows.length, 'saved,', n, 'on the map'); if (n >= count * 0.985) { allRead ||= (Date.now() - t0) / 1000; break } await wait(4000) }
const lost = count - rows.length, out = { madeAt: new Date().toISOString(), reports: count, lost, saveSeconds: Math.round(saveSeconds), allReadSeconds: Math.round(allRead), onMap: rows.filter((r) => r.code).length, appSeconds: Math.round(appSeconds * 10) / 10 }
console.log(out)
if (site.startsWith('https')) writeFileSync('src/data/live.json', JSON.stringify(out, null, 1))
