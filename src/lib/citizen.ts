'use client'
import { useCallback, useEffect, useState } from 'react'
import { addNotices, areaNotices, sosNotice, sosState, type Notice, type PublicFacts, type Seen } from '@/core/citizen'
import { sosId } from '@/core/id'
import type { Mode } from '@/core/types'
import { kvGet, kvSet, onOutbox, outbox, type Outgoing } from './store'

/** Everything a citizen's page knows, kept on the phone so it is there with no internet. */
type Kept = { facts: Partial<Record<Mode, { at: string; data: PublicFacts }>>; seen: Record<string, Seen>; notices: Notice[]; ready: boolean }
let s: Kept = { facts: {}, seen: {}, notices: [], ready: false }
const bell = typeof window === 'undefined' ? null : new EventTarget()
const put = (x: Partial<Kept>) => { s = { ...s, ...x }; bell?.dispatchEvent(new Event('change')) }
let first: Promise<void> | null = null
const restore = () => (first ??= (async () => {
  const [f, a, n] = await Promise.all([kvGet<Kept['facts']>('facts'), kvGet<Kept['seen']>('seen'), kvGet<Notice[]>('notices')])
  put({ facts: f ?? {}, seen: a ?? {}, notices: n ?? [], ready: true })
})())
async function tell(fresh: Parameters<typeof addNotices>[1]) {
  const next = addNotices(s.notices, fresh)
  if (next !== s.notices) { put({ notices: next }); await kvSet('notices', next).catch(() => {}) }
}
export const addNotice = (x: Omit<Notice, 'read'>) => restore().then(() => tell([x]))

let asking: Promise<void> | null = null
/** A case can be opened again, so a finished SOS is still asked about for two days, and an open one always. */
const KEEP_ASKING = 2 * 864e5
/** Asks about our own SOS reports only. */
export const refreshMine = () => (asking ??= (async () => {
  await restore()
  const mine = (await outbox().catch(() => [])).filter((o) => o.own && o.received_at && !o.cancelled_at), over = (o: Outgoing) => ['done', 'closed'].includes(sosState(true, s.seen[o.id])),
    ask = [...mine.filter((o) => !over(o)), ...mine.filter((o) => over(o) && Date.now() - Date.parse(o.received_at!) < KEEP_ASKING)].slice(0, 20)
  if (ask.length && navigator.onLine) try {
    const j = await (await fetch(`/api/report?ids=${ask.map((o) => o.id).join(',')}`, { signal: AbortSignal.timeout(15000) })).json()
    if (j.ok) { const seen = { ...s.seen, ...Object.fromEntries((j.reports as Seen[]).map((r) => [r.id, r])) }; put({ seen }); await kvSet('seen', seen).catch(() => {}) }
  } catch { /* what we had stays */ }
  const now = new Date().toISOString()
  await tell(mine.map((o) => sosNotice({ id: o.id, short: sosId(o.id), mode: o.report.mode, received_at: o.received_at }, s.seen[o.id], now)))
})().finally(() => { asking = null }))
export async function refreshFacts(mode: Mode) {
  await restore()
  if (!navigator.onLine) return false
  try {
    const j = await (await fetch(`/api/public?mode=${mode}`, { signal: AbortSignal.timeout(15000) })).json()
    if (!j.ok) return false
    const facts = { ...s.facts, [mode]: { at: new Date().toISOString(), data: { shelters: j.shelters, road_blocks: j.road_blocks, water_levels: j.water_levels, areas: j.areas ?? [], alerts: j.alerts ?? [], floods: j.floods ?? [], helpers: j.helpers ?? 0 } } }
    put({ facts }); await kvSet('facts', facts).catch(() => {})
    if (mode === 'live') await tell(areaNotices(facts.live!.data, 'live'))
    return true
  } catch { return false }
}
/** The question "Are you safe?" reaches the phone while the app is closed, so the helper file leaves a note for us. */
async function readAsked() {
  const at = await kvGet<string>('asked')
  if (at) await addNotice({ id: `ask:${at}`, kind: 'family', at, href: '/check', mode: 'live', bn: 'কন্ট্রোল রুম জানতে চায়: আপনি কি নিরাপদ?', en: 'The control room asks: are you safe?' })
}
let started = false
function watch() {
  if (started) return
  started = true
  let k = 0
  const go = () => { if (document.hidden) return; void refreshMine(); void readAsked(); if (k++ % 8 === 0) void refreshFacts('live') }
  go(); setInterval(go, 15000)
  document.addEventListener('visibilitychange', () => { k = 0; go() })
  addEventListener('online', () => { k = 0; go() })
  onOutbox(() => void refreshMine())
}
function useKept() {
  const [v, set] = useState(s)
  useEffect(() => { const f = () => set(s); bell?.addEventListener('change', f); f(); void restore().then(watch); return () => bell?.removeEventListener('change', f) }, [])
  return v
}
export const useUnread = () => useKept().notices.filter((x) => !x.read).length
export function useNotices() {
  const v = useKept(), readAll = useCallback(() => { const n = s.notices.map((x) => ({ ...x, read: true })); put({ notices: n }); void kvSet('notices', n).catch(() => {}) }, [])
  return { list: v.notices, ready: v.ready, readAll }
}
/** Shelters, closed roads and river levels, with the time they were fetched. */
export function useFacts(mode: Mode, ready = true) {
  const v = useKept(), [tried, setTried] = useState(false), f = v.facts[mode]
  const again = useCallback(async () => { const ok = await refreshFacts(mode); setTried(true); return ok }, [mode])
  useEffect(() => { if (ready) void again() }, [ready, again])
  return { data: f?.data ?? null, at: f?.at ?? null, loading: !f && !tried, again }
}
export function useMine() {
  const v = useKept(), [list, set] = useState<Outgoing[] | null>(null)
  useEffect(() => {
    const load = () => void outbox().then((x) => set(x.filter((o) => o.own))).catch(() => set([]))
    load(); return onOutbox(load)
  }, [])
  return { list, seen: v.seen }
}
