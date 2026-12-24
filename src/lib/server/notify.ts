import 'server-only'
import * as webpush from 'web-push'
import type { Checkin, Household } from '@/core/types'
import { db, rows } from './db'

/** Asks "Are you safe?" by app notification and e-mail. We never claim that a message arrived. */
export async function askHomes(list: Checkin[], origin: string) {
  const ids = list.map((c) => c.household_id)
  // A hundred homes at a time: the IDs travel in the web address, and a long list would be refused as a whole.
  const parts = Array.from({ length: Math.ceil(ids.length / 100) }, (_, k) => ids.slice(k * 100, k * 100 + 100))
  const subs = (await Promise.all(parts.map(async (p) => rows(await db().from('push_subscriptions').select('*').in('household_id', p)) ?? []))).flat()
  const homes = (await Promise.all(parts.map(async (p) => rows(await db().from('households').select('*').in('id', p).returns<Household[]>()) ?? []))).flat()
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY
  if (pub && priv && subs.length) {
    webpush.setVapidDetails(origin.startsWith('https') ? origin : 'https://resqnet-bd.vercel.app', pub, priv)
    await Promise.all(subs.map(async (s) => {
      const c = list.find((x) => x.household_id === s.household_id)!
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ ack: c.id }), { TTL: 3600, urgency: 'high', timeout: 8000 })
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        // Only a clear "this phone is gone" counts as not delivered.
        if (code === 404 || code === 410) {
          await db().from('push_subscriptions').delete().eq('endpoint', s.endpoint)
          await db().from('checkins').update({ delivery: 'undelivered' }).eq('id', c.id).eq('delivery', 'unknown')
        }
      }
    }))
  }
  const url = process.env.MAIL_WEBHOOK_URL, to = homes.filter((h) => h.email).slice(0, 80)
  if (url && to.length) await fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(25000), headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: process.env.MAIL_WEBHOOK_KEY, link: `${origin}/check`, to: to.map((h) => ({ email: h.email, code: h.code })) }),
  }).catch((e) => console.warn('mail', e instanceof Error ? e.name : 'failed'))
}
