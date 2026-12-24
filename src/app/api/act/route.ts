import { after } from 'next/server'
import { act, type Action } from '@/core/actions'
import type { Mode } from '@/core/types'
import { cleanAction } from '@/lib/action'
import { cleanReport } from '@/lib/clean'
import { change, whoIs, withinLimit } from '@/lib/server/db'
import { Bad, body, json, refuse, route } from '@/lib/server/http'
import { askHomes, tellChange, tellNear } from '@/lib/server/notify'
import { processQueue } from '@/lib/server/worker'
export const maxDuration = 60

/** Every decision by staff. The rules live in core/actions; this only checks who is asking. */
export const POST = route(async (req) => {
  const who = await whoIs(req)
  if (!who) return refuse(401, 'আবার সাইন ইন করুন', 'Please sign in again')
  if (who.role === 'citizen') return refuse(403, 'এই কাজ শুধু স্বেচ্ছাসেবী আর কন্ট্রোল রুমের', 'Only volunteers and the control room can do this')
  if (!(await withinLimit(`act:${who.user_id}`, 240, 60))) return refuse(429, 'একটু ধীরে', 'Please slow down')
  const b = await body(req), mode: Mode = b.mode === 'drill' ? 'drill' : 'live', now = new Date().toISOString()
  const asked = cleanAction(b.action)
  if (!asked) throw new Bad('তথ্যে ভুল আছে, তাই কাজটি হয়নি। সংখ্যা আর জায়গা দেখে নিন।', 'Something in the request is not correct, so nothing was changed. Check the numbers and the place.')
  let a: Action = asked
  if (a.type === 'report') {
    const ch = who.role === 'volunteer' || who.role === 'responder' ? 'volunteer' : a.report?.channel === 'social' ? 'social' : a.report?.channel === 'org' ? 'org' : 'call'
    const { received_at: _, ...r } = cleanReport((a.report ?? {}) as Record<string, unknown>, mode, ch, now)
    a = { type: 'report', report: { ...r, org_id: ch === 'org' && typeof a.report?.org_id === 'string' ? a.report.org_id : null, device_id: ch === 'social' ? null : ch === 'org' ? `org:${a.report?.org_id}` : `staff:${who.user_id}` } }
  }
  const patch = await change(mode, (w) => act(w, a, who, now))
  if (patch.processing_queue) { const ids = patch.processing_queue.map((x) => x.report_id); after(async () => { await processQueue(); await tellNear(ids) }) }
  if (patch.assignments) after(() => tellChange(patch, who.user_id))
  if (a.type === 'ask_round' && patch.checkins) { const list = patch.checkins; after(() => askHomes(list, new URL(req.url).origin)) }
  if (a.type === 'step' && a.step === 1 && patch.checkins) { const list = patch.checkins; after(() => askHomes(list, new URL(req.url).origin)) }
  return json({ ok: true })
})
