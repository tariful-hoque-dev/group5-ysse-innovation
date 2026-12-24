import { after } from 'next/server'
import { cleanReport, UUID } from '@/lib/clean'
import { Bad, body, caller, json, refuse, route } from '@/lib/server/http'
import { db, rows as read, withinLimit } from '@/lib/server/db'
import { processQueue } from '@/lib/server/worker'
import { queueFor } from '@/core/pipeline'
import type { Mode } from '@/core/types'
export const maxDuration = 60

/** Saves reports from phones. "Received" is answered only after the database has them. */
export const POST = route(async (req) => {
  const b = await body(req, 60000), list = Array.isArray(b.reports) ? b.reports.slice(0, 30) : []
  const mode: Mode = b.mode === 'drill' ? 'drill' : 'live', now = new Date().toISOString()
  const rows = list.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object').map((r) => cleanReport(r, mode, r.carried_by ? 'qr' : 'app', now))
  if (!rows.length) throw new Bad('কোনো রিপোর্ট পাওয়া যায়নি', 'No report was sent')
  const ip = caller(req), device = rows[0].device_id ?? ip
  // Many phones share one address behind a mobile network, so that limit is high.
  if (!(await withinLimit(`report:${device}`, 20, 600)) || !(await withinLimit(`report-ip:${ip}`, 400, 600)))
    return refuse(429, 'অনেকবার পাঠানো হয়েছে। জরুরি হলে 999 নম্বরে ফোন করুন বা SMS পাঠান।', 'Too many tries. If it is urgent, call 999 or send the SMS.')
  // A report that arrives twice is counted once.
  const a = await db().from('reports').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
  if (a.error) throw new Error(a.error.message)
  const q = await db().from('processing_queue').upsert(rows.map(queueFor), { onConflict: 'report_id', ignoreDuplicates: true })
  if (q.error) throw new Error(q.error.message)
  after(() => processQueue())
  return json({ ok: true, received: rows.map((r) => r.id), at: now })
})

/** What the sender may know about their own report. The ID is long and random, so it cannot be guessed. */
export const GET = route(async (req) => {
  const ids = (new URL(req.url).searchParams.get('ids') ?? '').split(',').filter((x) => UUID.test(x)).slice(0, 20)
  if (!ids.length) return json({ ok: true, reports: [] })
  const rs = read(await db().from('reports').select('id, status, incident_id, received_at').in('id', ids)) ?? []
  const inc = [...new Set(rs.map((r) => r.incident_id).filter(Boolean))]
  const [cases, jobs] = await Promise.all([
    db().from('incidents').select('id, code, status, merged_into, verify').in('id', inc),
    db().from('assignments').select('incident_id, status, minutes, updated_at, teams(name, kind), shelters(name)').in('incident_id', inc).neq('status', 'cancelled').order('updated_at', { ascending: false }),
  ])
  const is = read(cases), as = read(jobs)
  return json({
    ok: true,
    reports: rs.map((r) => {
      const i = is?.find((x) => x.id === r.incident_id), mine = (as ?? []).filter((x) => x.incident_id === r.incident_id)
      // The team that is working now. A finished task is shown only when the whole case is finished.
      const a = mine.find((x) => x.status !== 'done') ?? (i?.status === 'rescued' ? mine[0] : undefined)
      return { id: r.id, received_at: r.received_at, code: i?.code ?? null, incident: i?.status ?? null, seen: !!i && i.verify !== 'none', job: a ? { status: a.status, minutes: a.minutes, updated_at: a.updated_at, team: a.teams, shelter: a.shelters } : null }
    }),
  })
})
