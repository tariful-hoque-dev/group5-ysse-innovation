'use client'
import { useEffect, useState } from 'react'
import type { Actor, Role } from '@/core/actions'
import { supa, token } from './auth'
import { kvDel, kvGet, kvSet } from './store'

/** Who this phone was signed in as. A sign-in lasts an hour and is renewed online, so a boat with no signal must not lose its task when it runs out. */
const keptUser = () => { try { return (JSON.parse(localStorage.getItem('rq-auth') ?? 'null') as { user?: { id?: string } } | null)?.user?.id ?? null } catch { return null } }

/** Names, phone numbers and places of people in danger do not stay on a phone after the staff member has left it.
 *  Updates that were not sent yet go only when the person chooses to sign out, never because a sign-in ran out. */
export const forgetWork = (unsent = false) => Promise.all([...(unsent ? ['todo'] : []), 'field', 'board', 'me'].map((k) => kvDel(k).catch(() => {})))

export type Me = Actor & { user_id: string }
/** Who is signed in. The answer is remembered, so a rescue phone still opens with no signal. */
export function useStaff() {
  const [me, set] = useState<Me | null | undefined>(undefined)
  useEffect(() => {
    const s = supa()
    if (!s) { set(null); return }
    let dead = false
    const load = async () => {
      const saved = await kvGet<Me>('me'), mine = !!saved && saved.user_id === keptUser()
      if (!dead && mine) set(saved)
      const { data } = await s.auth.getSession(), id = data.session?.user.id
      if (!id) { if (!dead && !(mine && keptUser())) set(null); return }
      const { data: p, error } = await s.from('profiles').select('name, role, team_id, active').eq('user_id', id).maybeSingle()
      if (dead || error) { if (!dead && saved?.user_id !== id) set(null); return }
      const m = p?.active ? { user_id: id, name: p.name as string, role: p.role as Role, team_id: p.team_id as string | null } : null
      set(m); if (m) void kvSet('me', m); else void forgetWork()
    }
    void load()
    const { data } = s.auth.onAuthStateChange((e) => { if (e === 'SIGNED_OUT') { void forgetWork(); set(null) } })
    return () => { dead = true; data.subscription.unsubscribe() }
  }, [])
  return me
}
export type Sent = { ok: true; data: Record<string, unknown> } | { ok: false; network: boolean; signIn?: boolean; bn: string; en: string }
export async function post(path: string, body: unknown): Promise<Sent> {
  const off = { ok: false as const, network: true, bn: 'ইন্টারনেট নেই। কাজটি হয়নি।', en: 'No internet. Nothing was changed.' }
  if (!navigator.onLine) return off
  try {
    const k = await token()
    const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${k ?? ''}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) })
    const j = await res.json()
    return j.ok ? { ok: true, data: j } : { ok: false, network: res.status >= 500 || res.status === 429, signIn: res.status === 401, bn: j.error.bn, en: j.error.en }
  } catch { return off }
}
