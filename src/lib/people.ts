'use client'
import { useCallback, useEffect, useState } from 'react'
import type { Account } from '@/core/account'
import { token } from './auth'

export type Reset = { user_id: string; asked_at: string; expires_at: string | null }
/** All accounts, for an admin only. The server refuses everybody else, so an operator never even asks. */
export function usePeople(on: boolean) {
  const [v, set] = useState<{ people: Account[]; resets: Reset[] } | null>(null), [fail, setFail] = useState(false)
  const load = useCallback(async () => {
    if (!on) return
    try {
      const r = await fetch('/api/volunteers', { headers: { authorization: `Bearer ${(await token()) ?? ''}` }, signal: AbortSignal.timeout(20000) }), j = await r.json()
      if (!j.ok) throw 0
      set({ people: j.people, resets: j.resets }); setFail(false)
    } catch { setFail(true) }
  }, [on])
  useEffect(() => { void load(); if (!on) return; const k = setInterval(() => { if (!document.hidden) void load() }, 60000); return () => clearInterval(k) }, [load, on])
  return { people: v?.people ?? null, resets: v?.resets ?? [], fail: fail && !v, load }
}
export type People = ReturnType<typeof usePeople>
