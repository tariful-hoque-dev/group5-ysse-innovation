import { db, rows, whoIs, withinLimit } from '@/lib/server/db'
import { Bad, body, json, refuse, route } from '@/lib/server/http'
import { text } from '@/lib/clean'

/** Notifications for an account: a new SOS nearby, a task, or news about the person's own SOS. */
export const POST = route(async (req) => {
  const who = await whoIs(req)
  if (!who) return refuse(401, 'আবার লগইন করুন', 'Please log in again')
  if (!(await withinLimit(`push:${who.user_id}`, 20, 600))) return refuse(429, 'একটু ধীরে', 'Please slow down')
  const b = await body(req), s = (b.subscription ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }, endpoint = text(s.endpoint, 1000), p256dh = text(s.keys?.p256dh, 200), auth = text(s.keys?.auth, 100)
  if (b.off === true && endpoint) { rows(await db().from('user_push').delete().eq('endpoint', endpoint).eq('user_id', who.user_id)); return json({ ok: true }) }
  // Only the push services of the browsers. Otherwise this server could be made to send requests to any address.
  let host = ''; try { const u = new URL(endpoint ?? ''); host = u.protocol === 'https:' && !u.port ? u.hostname : '' } catch { /* not an address */ }
  if (!endpoint || !p256dh || !auth || !/(^|\.)(googleapis\.com|mozilla\.com|windows\.com|apple\.com)$/.test(host)) throw new Bad('নোটিফিকেশন চালু করা যায়নি', 'Notifications could not be turned on')
  // A phone that changes hands belongs to the person who is signed in now.
  rows(await db().from('user_push').upsert({ endpoint, user_id: who.user_id, p256dh, auth }, { onConflict: 'endpoint' }))
  return json({ ok: true })
})
