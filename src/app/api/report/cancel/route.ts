import { withdraw } from '@/core/actions'
import type { Mode } from '@/core/types'
import { UUID } from '@/lib/clean'
import { change, db, rows, whoIs, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route, sameSecret } from '@/lib/server/http'
import { tellChange } from '@/lib/server/notify'

/** "I no longer need help." Only the phone or the account that sent the SOS can say it. */
export const POST = route(async (req) => {
  const b = await body(req)
  if (typeof b.id !== 'string' || !UUID.test(b.id)) throw new Bad('SOS পাওয়া যায়নি', 'The SOS was not found')
  if (!(await withinLimit(`cancel:${caller(req)}`, 60, 600))) return refuse(429, 'একটু ধীরে', 'Please slow down')
  const r = rows(await db().from('reports').select('id, mode, device_id, user_id').eq('id', b.id).maybeSingle()), who = req.headers.has('authorization') ? await whoIs(req).catch(() => null) : null
  const mine = !!r && ((!!r.user_id && r.user_id === who?.user_id) || (typeof b.device === 'string' && !!r.device_id && sameSecret(b.device, r.device_id)))
  if (!mine) return refuse(403, 'এই SOS এই ফোন থেকে পাঠানো হয়নি', 'This SOS was not sent from this phone')
  let result = 'over'
  const patch = await change(r.mode as Mode, (w) => { const x = withdraw(w, r.id, new Date().toISOString()); result = x.result; return x.patch })
  // The volunteer who was on the way hears at once that nobody waits any more.
  await tellChange(patch, who?.user_id ?? '')
  return json({ ok: true, result })
})
