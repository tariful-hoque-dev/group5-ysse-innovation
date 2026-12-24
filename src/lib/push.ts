'use client'
import { inApp } from './inapp'
import { post } from './post'
import type { MyHome } from './store'
const raw = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
/** Why notifications are not on. Each has its own way to fix it. */
export type NoPush = 'inapp' | 'iphone' | 'none' | 'blocked' | 'skipped' | 'net'
export const isIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
/** Known before asking: some browsers can never show a notification. */
export function pushStop(): NoPush | null {
  if (inApp(navigator.userAgent)) return 'inapp'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIphone() ? 'iphone' : 'none'
  return Notification.permission === 'denied' ? 'blocked' : null
}
async function subscribe(): Promise<PushSubscription | NoPush> {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, stop = pushStop()
  if (stop) return stop
  if (!key) return 'none'
  try {
    const say = await Notification.requestPermission()
    if (say !== 'granted') return say === 'denied' ? 'blocked' : 'skipped'
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((ok) => setTimeout(() => ok(null), 15000))])
    if (!reg) return 'net'
    return (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw(key) }))
  } catch { return navigator.onLine ? 'none' : 'net' }
}
/** For an account: a new SOS nearby, a task, or news about the person's own SOS. */
export async function turnOnAccountPush(): Promise<'on' | NoPush> {
  const sub = await subscribe()
  if (typeof sub === 'string') return sub
  const r = await post('/api/account/push', { subscription: sub.toJSON() })
  return r.ok ? 'on' : 'net'
}
export async function turnOffAccountPush() {
  const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription().catch(() => null)
  if (sub) await post('/api/account/push', { subscription: { endpoint: sub.endpoint }, off: true })
}
/** For a registered family: the question "Are you safe?". */
export async function turnOnPush(home: MyHome): Promise<'on' | NoPush> {
  const sub = await subscribe()
  if (typeof sub === 'string') return sub
  try {
    const res = await fetch('/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: home.code, token: home.token, subscription: sub.toJSON() }) })
    return res.ok ? 'on' : 'net'
  } catch { return 'net' }
}
