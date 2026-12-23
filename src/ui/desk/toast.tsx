'use client'
import { useCallback, useEffect, useState } from 'react'
export function useToast() {
  const [m, set] = useState('')
  useEffect(() => { if (!m) return; const k = setTimeout(() => set(''), 5500); return () => clearTimeout(k) }, [m])
  const tell = useCallback((s: string) => set(s), [])
  return [m ? <p key={m} role="alert" className="rise fixed bottom-5 left-1/2 z-[2000] w-max max-w-[92vw] -translate-x-1/2 rounded border-2 border-white bg-ink px-5 py-3 font-semibold text-white shadow-[0_6px_24px_#0c2a1c55]">{m}</p> : null, tell] as const
}
