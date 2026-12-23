import 'server-only'
import { randomUUID } from 'node:crypto'
import { CONFIG } from '@/core/config'
import { analyse, context, refresh } from '@/core/pipeline'
import { change, claimQueue, failQueue, loadWorld, releaseWorker, withinLimit } from './db'
import { readWithGemini } from './gemini'

/** Works through the queue in small batches until it is empty or the time is up. */
export async function processQueue(maxMs = 40000): Promise<number> {
  const token = randomUUID(), end = Date.now() + maxMs
  let done = 0
  try {
    while (Date.now() < end) {
      const batch = await claimQueue(token, CONFIG.queue.batch)
      if (!batch.length) break
      const ids = batch.map((b) => b.report_id), mode = batch[0].mode
      try {
        const w = await loadWorld(mode), set = new Set(ids)
        const mine = w.reports.filter((r) => set.has(r.id))
        const names = mine.flatMap((r) => { const h = w.households.find((x) => x.code === r.household_code); return h ? [h.head_name, h.contact_name ?? ''] : [] })
        const reads = await readWithGemini(mine, names)
        await change(mode, (world) => analyse(world, ids, new Date().toISOString(), reads))
        done += ids.length
      } catch (e) {
        await failQueue(ids, e instanceof Error ? e.message : 'failed')
        // One bad report must not hold back the others: try them one by one.
        if (ids.length > 1) for (const id of ids) {
          try { await change(mode, (world) => analyse(world, [id], new Date().toISOString())); done++ } catch { /* it stays in the queue */ }
        }
      }
    }
  } finally { await releaseWorker(token).catch(() => {}) }
  return done
}

/** Waiting makes a case more urgent. Every five minutes the open cases are scored again. */
export async function tidy() {
  if (!(await withinLimit('tidy', 1, 300))) return
  for (const mode of ['live', 'drill'] as const) await change(mode, (w) => { const c = context(w, new Date().toISOString(), 'clock'); refresh(c); return c.d.patch }).catch(() => {})
}
