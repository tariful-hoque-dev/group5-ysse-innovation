import 'server-only'
import * as webpush from 'web-push'
import { distanceM } from '@/core/geo'
import type { Checkin, Household, Mode, Patch } from '@/core/types'
import { db, rows, withinLimit } from './db'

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

/** What a notification may say: only its kind and whether it is practice. Never a name, a number or a place, because it is shown on a locked screen. */
export type PushKind = { kind: 'sos' | 'task' | 'status' | 'approved'; mode?: Mode }
/** Sends to the phones of these accounts. A failure here never stops the work that caused it, and a sent message is not proof that somebody has seen it. */
export async function pushTo(users: string[], what: PushKind) {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY
  if (!pub || !priv || !users.length) return
  try {
    const subs = rows(await db().from('user_push').select('*').in('user_id', [...new Set(users)].slice(0, 100))) as { endpoint: string; p256dh: string; auth: string }[] | null
    if (!subs?.length) return
    webpush.setVapidDetails('https://resqnet-bd.vercel.app', pub, priv)
    await Promise.all(subs.map((s) => webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(what), { TTL: 1800, urgency: 'high', timeout: 8000 })
      .catch(async (e) => { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) await db().from('user_push').delete().eq('endpoint', s.endpoint) })))
  } catch (e) { console.warn('push', e instanceof Error ? e.message : 'failed') }
}
export const NEAR_M = 25_000
/** After new reports have become cases: tell the control room and the volunteers near them who are on duty and share their place. Once for each case. */
export async function tellNear(reportIds: string[]) {
  try {
    const rs = rows(await db().from('reports').select('incident_id').in('id', reportIds)) as { incident_id: string | null }[] | null, ids = [...new Set((rs ?? []).map((r) => r.incident_id).filter((x): x is string => !!x))]
    if (!ids.length) return
    const list = rows(await db().from('incidents').select('id, mode, lat, lng, status').in('id', ids)) as { id: string; mode: Mode; lat: number | null; lng: number | null; status: string }[] | null
    for (const i of list ?? []) {
      if (i.status !== 'open' || !(await withinLimit(`near:${i.id}`, 1, 86400))) continue
      const [ts, control] = await Promise.all([
        i.lat == null ? null : db().from('teams').select('id, lat, lng').eq('mode', i.mode).eq('person', true).eq('share', true).eq('status', 'free'),
        // Practice does not wake up the control room.
        i.mode === 'live' ? db().from('profiles').select('user_id').eq('active', true).in('role', ['admin', 'operator']) : null,
      ])
      const near = ((ts ? rows(ts) : null) as { id: string; lat: number; lng: number }[] | null ?? []).map((t) => ({ id: t.id, m: distanceM(t, { lat: i.lat!, lng: i.lng! }) })).filter((t) => t.m <= NEAR_M).sort((a, b) => a.m - b.m).slice(0, 20)
      const people = near.length ? (rows(await db().from('profiles').select('user_id').eq('active', true).eq('role', 'responder').in('team_id', near.map((t) => t.id))) as { user_id: string }[] | null) ?? [] : []
      await pushTo([...people, ...((control ? rows(control) : null) as { user_id: string }[] | null ?? [])].map((x) => x.user_id), { kind: 'sos', mode: i.mode })
    }
  } catch (e) { console.warn('near', e instanceof Error ? e.message : 'failed') }
}
/** After a decision: the volunteer who got a task and the person who waits for help each hear about it. */
export async function tellChange(p: Patch, by: string) {
  const jobs = p.assignments ?? []
  if (!jobs.length) return
  try {
    const mode = jobs[0].mode, mine = jobs.filter((x) => x.status === 'approved' && !x.accepted_at).map((x) => x.team_id), cases = [...new Set(jobs.map((x) => x.incident_id))]
    const [crew, senders] = await Promise.all([
      mine.length ? db().from('profiles').select('user_id').eq('active', true).eq('role', 'responder').in('team_id', mine) : null,
      db().from('reports').select('user_id').in('incident_id', cases).not('user_id', 'is', null),
    ])
    await Promise.all([
      pushTo(((crew ? rows(crew) : null) as { user_id: string }[] | null ?? []).map((x) => x.user_id).filter((x) => x !== by), { kind: 'task', mode }),
      pushTo((rows(senders) as { user_id: string }[] | null ?? []).map((x) => x.user_id).filter((x) => x !== by), { kind: 'status', mode }),
    ])
  } catch (e) { console.warn('change', e instanceof Error ? e.message : 'failed') }
}
