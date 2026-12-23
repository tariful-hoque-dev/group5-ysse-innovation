'use client'
import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { makePlan, type Plan } from '@/core/allocate'
import type { Action, Actor } from '@/core/actions'
import type { LatLng, Mode, World } from '@/core/types'

/** The control room does not care where its data lives: the server, or a Drill inside this browser. */
export type Desk = {
  world: World; mode: Mode; kind: 'server' | 'sandbox'; now: string; who: Actor
  act: (a: Action) => Promise<boolean>; busy: boolean
  forwarder: string | null; loadedAt: string | null
}
const C = createContext<(Desk & { plan: Plan }) | null>(null)
export function DeskProvider({ value, children }: { value: Desk; children: ReactNode }) {
  const minute = value.now.slice(0, 16)
  const plan = useMemo(() => makePlan(value.world, value.now), [value.world, minute]) // eslint-disable-line react-hooks/exhaustive-deps
  const v = useMemo(() => ({ ...value, plan }), [value, plan])
  return <C.Provider value={v}>{children}</C.Provider>
}
/** Lets a form ask for one tap on the map. */
export const PickContext = createContext<(cb: (p: LatLng) => void) => void>(() => {})
export const usePick = () => useContext(PickContext)
export const useDesk = () => useContext(C)!
