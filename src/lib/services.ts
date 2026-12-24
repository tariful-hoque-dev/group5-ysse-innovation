'use client'
import { useEffect, useState } from 'react'
import { readServices, type Service, type ServiceFile } from '@/core/services'

/** The list of hospitals, stations and shelters is one file of the app. It is fetched once and then also opens with no internet. */
let kept: { list: Service[]; at: string } | null = null, asking: Promise<{ list: Service[]; at: string } | null> | null = null
export const loadServices = () => (asking ??= fetch('/services.json').then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<ServiceFile> }).then((f) => (kept = { list: readServices(f), at: f.at })).catch(() => { asking = null; return null }))
export function useServices() {
  const [v, set] = useState(kept), [fail, setFail] = useState(false), [turn, setTurn] = useState(0)
  useEffect(() => {
    let dead = false
    void loadServices().then((x) => { if (dead) return; if (x) { set(x); setFail(false) } else setFail(true) })
    const back = () => setTurn((k) => k + 1); addEventListener('online', back)
    return () => { dead = true; removeEventListener('online', back) }
  }, [turn])
  return { list: v?.list ?? null, at: v?.at ?? null, fail: fail && !v, again: () => setTurn((k) => k + 1) }
}
