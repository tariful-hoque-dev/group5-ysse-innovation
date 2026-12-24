import { after } from 'next/server'
import { takeSms } from '@/core/actions'
import { blankReport, context, queueFor } from '@/core/pipeline'
import { DRILL_STORY, drillBase } from '@/core/scenario'
import { change, commit, db, rows, setState, whoIs } from '@/lib/server/db'
import { body, json, refuse, route } from '@/lib/server/http'
import { processQueue } from '@/lib/server/worker'
export const maxDuration = 60

/** Prepares the shared Drill and plays its next report. It can only ever touch Drill rows. */
export const POST = route(async (req) => {
  const who = await whoIs(req)
  if (who?.role !== 'admin') return refuse(403, 'শুধু অ্যাডমিন পারবেন', 'Only an admin can do this')
  const b = await body(req), now = new Date().toISOString()
  if (b.do === 'prepare') {
    const { data: old } = await db().from('teams').select('id, name').eq('mode', 'drill')
    const { data: crew } = await db().from('profiles').select('user_id, team_id').in('team_id', (old ?? []).map((t) => t.id))
    const { error } = await db().rpc('reset_drill')
    if (error) throw new Error(error.message)
    // Practice photos go with the practice.
    const { data: pics } = await db().storage.from('sos-photos').list('drill', { limit: 1000 })
    if (pics?.length) await db().storage.from('sos-photos').remove(pics.map((f) => `drill/${f.name}`))
    const { mode: _, ...w } = drillBase('drill', now)
    await commit(w)
    // Phones that belonged to a practice team stay with the team of the same name.
    for (const p of crew ?? []) {
      const name = old!.find((t) => t.id === p.team_id)?.name, t = w.teams.find((x) => x.name === name)
      if (t) await db().from('profiles').update({ team_id: t.id }).eq('user_id', p.user_id)
    }
    await setState('drill_step', { k: 0 })
    return json({ ok: true, left: DRILL_STORY.length })
  }
  const at = rows(await db().from('app_state').select('value').eq('key', 'drill_step').maybeSingle())
  const k = Number((at?.value as { k?: number } | null)?.k ?? 0), e = DRILL_STORY[k]
  if (!e) return refuse(409, 'মহড়ার সব খবর এসে গেছে', 'Every Drill report has been sent')
  await change('drill', (w) => {
    const c = context(w, now, 'Drill')
    if ('sms' in e) takeSms(c, { ...e.sms, received_at: now, via: 'forwarder' })
    else { const r = blankReport({ ...e.report, mode: 'drill', created_at: now, received_at: now }); c.d.put('reports', r); c.d.put('processing_queue', queueFor(r)) }
    return c.d.patch
  })
  await setState('drill_step', { k: k + 1 })
  after(() => processQueue())
  return json({ ok: true, left: DRILL_STORY.length - k - 1, tip: e.tip ?? null })
})
