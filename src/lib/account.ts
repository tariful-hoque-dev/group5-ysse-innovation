'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { landing, type Account } from '@/core/account'
import type { Actor } from '@/core/actions'
import { supa } from './auth'
import { keptUser, kvDel, kvGet, kvSet } from './store'

/** Names, phone numbers and places of people in danger do not stay on a phone after the staff member has left it.
 *  Updates that were not sent yet go only when the person chooses to sign out, never because a sign-in ran out. */
export const forgetWork = (unsent = false) => Promise.all([...(unsent ? ['todo'] : []), 'field', 'board', 'me'].map((k) => kvDel(k).catch(() => {})))
export type Me = Actor & { user_id: string } & Partial<Account>

// A sign-in lasts an hour and is renewed online. A boat with no signal must not lose its task when it runs out, so keptUser() is believed until the server says no.
/** One answer for the whole app: undefined while we look, null when nobody is signed in. */
let who: Account | null | undefined, asked = 0, started = false
const ears = new Set<() => void>()
const put = (a: Account | null) => { if (JSON.stringify(a) === JSON.stringify(who)) return; who = a; for (const f of ears) f() }
let busy: Promise<void> | null = null
/** The answer is remembered, so a phone still opens as the same person with no signal. */
export const refreshAccount = () => (busy ??= (async () => {
  const s = supa()
  if (!s) return put(null)
  const saved = await kvGet<Account>('me'), mine = !!saved && saved.user_id === keptUser()
  if (mine && who === undefined) put(saved)
  const { data } = await s.auth.getSession(), id = data.session?.user.id
  if (!id) { if (!(mine && keptUser())) put(null); return }
  const { data: p, error } = await s.from('profiles').select('*').eq('user_id', id).maybeSingle()
  if (error) { if (saved?.user_id !== id) put(null); return }
  asked = Date.now()
  if (!p?.active) { put(null); await forgetWork(); return }
  // Somebody who no longer works here also loses what was saved for the work.
  if (p.role === 'citizen' && saved && saved.role !== 'citizen') await forgetWork(true)
  put(p as Account); await kvSet('me', p).catch(() => {})
})().catch(() => { if (who === undefined) put(null) }).finally(() => { busy = null }))
function start() {
  if (started) { if (Date.now() - asked > 60000) void refreshAccount(); return }
  started = true
  void refreshAccount()
  supa()?.auth.onAuthStateChange((e) => { if (e === 'SIGNED_OUT') { void forgetWork(); put(null) } })
  // An approval by the admin is seen when the person comes back to the app.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - asked > 60000) void refreshAccount() })
  addEventListener('online', () => void refreshAccount())
}
const hear = (f: () => void) => { ears.add(f); return () => { ears.delete(f) } }
export function useAccount(): Account | null | undefined {
  const a = useSyncExternalStore(hear, () => who, () => undefined)
  useEffect(start, [])
  return a
}
/** Signs in and says where to go. The words for a wrong password never tell whether the account exists. */
export async function signIn(address: string, password: string): Promise<{ ok: true; to: string } | { ok: false; why: 'net' | 'wrong' | 'off' | 'busy' }> {
  const s = supa()
  if (!s) return { ok: false, why: 'net' }
  const r = await s.auth.signInWithPassword({ email: address, password }).catch(() => null)
  if (!r || (r.error && !r.error.status)) return { ok: false, why: 'net' }
  if (r.error) return { ok: false, why: r.error.status === 400 ? 'wrong' : 'busy' }
  const p = await s.from('profiles').select('*').eq('user_id', r.data.user.id).maybeSingle()
  if (p.error || !p.data?.active) { await s.auth.signOut({ scope: 'local' }); return { ok: false, why: p.error ? 'net' : 'off' } }
  const a = p.data as Account
  await kvSet('me', a).catch(() => {})
  try { localStorage.removeItem('rq-guest'); if (a.phone && !localStorage.getItem('rq-phone')) localStorage.setItem('rq-phone', a.phone) } catch { /* private mode */ }
  return { ok: true, to: landing(a.role) }
}
export async function signOut() {
  const { turnOffAccountPush } = await import('./push')
  // The next person on this phone must not get this person's messages.
  await Promise.race([turnOffAccountPush().catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))])
  await supa()?.auth.signOut({ scope: 'local' }).catch(() => {})
  await forgetWork(true)
  location.assign('/')
}
