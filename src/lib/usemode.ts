'use client'
import { useEffect, useState } from 'react'
import type { Mode } from '@/core/types'
/** Drill pages are the same pages with ?mode=drill. The choice is always visible in the address. */
export function useMode(): [Mode, boolean] {
  const [m, set] = useState<Mode>('live'), [ready, setReady] = useState(false)
  useEffect(() => { set(new URLSearchParams(location.search).get('mode') === 'drill' ? 'drill' : 'live'); setReady(true) }, [])
  return [m, ready]
}
