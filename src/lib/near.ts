'use client'
import { useCallback, useEffect, useState } from 'react'
import type { NearPerson } from '@/core/account'
import type { Mode } from '@/core/types'
import { useAccount } from './account'
import { token } from './auth'

export type Near = { state: 'busy' | 'ok' | 'login' | 'away'; list: NearPerson[]; at: string | null; again: () => void }
/** Volunteers on duty who share their place. For people with an account, and asked again every two minutes while the page is open. */
export function useNear(mode: Mode, on = true): Near {
  const me = useAccount(), [v, set] = useState<Omit<Near, 'again'>>({ state: 'busy', list: [], at: null }), id = me?.user_id
  const again = useCallback(async () => {
    if (!id) return
    try {
      const r = await fetch(`/api/near?mode=${mode}`, { headers: { authorization: `Bearer ${(await token()) ?? ''}` }, signal: AbortSignal.timeout(15000) }), j = await r.json()
      if (r.status === 401) return set({ state: 'login', list: [], at: null })
      if (!j.ok) throw 0
      set({ state: 'ok', list: j.list, at: j.at })
    } catch { set((x) => (x.state === 'ok' ? x : { state: 'away', list: [], at: null })) }
  }, [id, mode])
  useEffect(() => {
    if (me === null) set({ state: 'login', list: [], at: null })
    if (!on || !id) return
    void again(); const k = setInterval(() => { if (!document.hidden) void again() }, 120000)
    addEventListener('online', again); return () => { clearInterval(k); removeEventListener('online', again) }
  }, [on, id, me === null, again]) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...v, again: () => void again() }
}
