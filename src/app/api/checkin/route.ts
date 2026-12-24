import { after } from 'next/server'
import { answerCheckin } from '@/core/actions'
import { inServiceArea } from '@/core/geo'
import type { Household, Water } from '@/core/types'
import { real, text, UUID, whole } from '@/lib/clean'
import { change, db, rows, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route, sameSecret, sha } from '@/lib/server/http'
import { processQueue } from '@/lib/server/worker'
export const maxDuration = 60

/** Answers from a registered home, delivery receipts from its phone, and its notification address. */
export const POST = route(async (req) => {
  const b = await body(req)
  if (typeof b.ack === 'string') {
    if (UUID.test(b.ack)) await db().from('checkins').update({ delivery: 'delivered' }).eq('id', b.ack).eq('delivery', 'unknown')
    return json({ ok: true })
  }
  const code = text(b.code, 8)?.toUpperCase() ?? '', token = text(b.token, 60) ?? ''
  // Counted for each phone and ID together, so somebody who guesses cannot lock the family out.
  if (!(await withinLimit(`check:${code}:${caller(req)}`, 40, 600))) return refuse(429, 'একটু পরে আবার চেষ্টা করুন', 'Please try again a little later')
  const home = rows(await db().from('households').select('*').eq('code', code).maybeSingle<Household>())
  const key = home ? rows(await db().from('household_keys').select('token_hash').eq('household_id', home.id).maybeSingle()) : null
  if (!home || !key || !sameSecret(sha(token), key.token_hash)) return refuse(403, 'এই ফোনে এই আইডি খোলা নেই', 'This ID is not open on this phone')

  const s = b.subscription as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | undefined
  if (s) {
    if (!/^https:\/\//.test(s.endpoint ?? '') || !s.keys?.p256dh || !s.keys.auth) throw new Bad('নোটিফিকেশন চালু করা যায়নি', 'Notifications could not be turned on')
    const { error } = await db().from('push_subscriptions').upsert({ endpoint: s.endpoint!.slice(0, 600), household_id: home.id, p256dh: s.keys.p256dh.slice(0, 200), auth: s.keys.auth.slice(0, 100) })
    if (error) throw new Error(error.message)
    await db().from('households').update({ has_push: true }).eq('id', home.id)
    return json({ ok: true })
  }
  const answer = b.answer
  if (answer !== 'safe' && answer !== 'help' && answer !== 'water') throw new Bad('উত্তর বেছে নিন', 'Choose an answer')
  const lat = real(b.lat), lng = real(b.lng)
  await change(home.mode, (w) => answerCheckin(w, home, answer, whole(b.water_level, 5) as Water, new Date().toISOString(), lat != null && lng != null && inServiceArea({ lat, lng }) ? { lat, lng } : null, typeof b.report_id === 'string' && UUID.test(b.report_id)))
  if (answer === 'help' && !b.report_id) after(() => processQueue())
  return json({ ok: true })
})
