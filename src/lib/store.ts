'use client'
import { newId } from '@/core/id'
import { blankReport } from '@/core/pipeline'
import type { Mode, Report } from '@/core/types'

/** A small database on the phone. It keeps working with no signal at all. */
let open: Promise<IDBDatabase> | null = null
function idb() {
  open ??= new Promise((ok, no) => {
    const r = indexedDB.open('resqnet', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('outbox', { keyPath: 'id' }); r.result.createObjectStore('kv') }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
  return open
}
async function run<T>(store: 'outbox' | 'kv', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await idb()
  return new Promise((ok, no) => {
    const tx = d.transaction(store, mode), r = fn(tx.objectStore(store))
    tx.oncomplete = () => ok(r.result)
    tx.onerror = tx.onabort = () => no(tx.error)
  })
}
export const kvGet = <T,>(k: string) => run<T | undefined>('kv', 'readonly', (s) => s.get(k)).catch(() => undefined)
export const kvSet = (k: string, v: unknown) => run('kv', 'readwrite', (s) => s.put(v, k))
export const kvDel = (k: string) => run('kv', 'readwrite', (s) => s.delete(k))

/** The true state of a report. 'received' is set only after the server says so. */
export type Outgoing = { id: string; report: Report; own: boolean; saved_at: string; handed_at: string | null; sms_opened_at: string | null; received_at: string | null; error: string | null }

const bell = typeof window === 'undefined' ? null : new EventTarget()
export const onOutbox = (fn: () => void) => { bell?.addEventListener('change', fn); return () => bell?.removeEventListener('change', fn) }
const ring = () => bell?.dispatchEvent(new Event('change'))

export const outbox = async () => (await run<Outgoing[]>('outbox', 'readonly', (s) => s.getAll())).sort((a, b) => b.saved_at.localeCompare(a.saved_at))
export async function saveOut(o: Outgoing) { await run('outbox', 'readwrite', (s) => s.put(o)); ring() }
export async function dropOut(id: string) { await run('outbox', 'readwrite', (s) => s.delete(id)); ring() }
export async function mark(id: string, change: Partial<Outgoing>) {
  const o = await run<Outgoing | undefined>('outbox', 'readonly', (s) => s.get(id))
  if (o) await saveOut({ ...o, ...change })
}
export function deviceId() {
  try { let d = localStorage.getItem('rq-device'); if (!d) localStorage.setItem('rq-device', (d = newId())); return d } catch { return 'no-storage' }
}
export async function writeReport(r: Partial<Report>, mode: Mode): Promise<Outgoing> {
  const report = blankReport({ channel: 'app', ...r, mode, device_id: deviceId() })
  const o: Outgoing = { id: report.id, report, own: true, saved_at: report.created_at, handed_at: null, sms_opened_at: null, received_at: null, error: null }
  await saveOut(o)
  return o
}

let busy: Promise<number> | null = null
/** Sends everything that is still on this phone. Safe to call at any time; copies are ignored by the server. */
export function sendNow(): Promise<number> {
  busy ??= (async () => {
    let sent = 0
    try {
      for (const mode of ['live', 'drill'] as const) {
        const list = (await outbox()).filter((o) => !o.received_at && o.report.mode === mode).reverse()
        for (let k = 0; k < list.length; k += 20) {
          const part = list.slice(k, k + 20)
          try {
            const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ mode, reports: part.map((o) => o.report) }) })
            const j = await res.json()
            if (!res.ok) { for (const o of part) await mark(o.id, { error: JSON.stringify(j.error ?? null) }); continue }
            for (const id of j.received as string[]) { await mark(id, { received_at: j.at, error: null }); sent++ }
          } catch { /* no network: everything stays saved and is tried again */ }
        }
      }
    } finally { busy = null }
    return sent
  })()
  return busy
}
let started = false
export function keepSending() {
  if (started) return
  started = true
  const go = async () => { if (navigator.onLine && (await outbox().catch(() => [])).some((o) => !o.received_at)) void sendNow() }
  addEventListener('online', go)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void go() })
  setInterval(go, 20000)
  void go()
}

export type MyHome = { code: string; token: string; mode: Mode; people: number; name: string; union_id: string; lat: number | null; lng: number | null; phone?: string; address?: string; children?: number; elderly?: number; sick?: number; contact_name?: string; contact_phone?: string; joined?: boolean }
/** The last answer to "Are you safe?" from this phone. */
export type LastSay = { answer: 'safe' | 'help' | 'water'; at: string }
/** Relatives saved by the family. They stay on this phone only. */
export type Member = { id: string; name: string; relation: string; phone: string }
export const myHome = (mode: Mode) => kvGet<MyHome>(`home:${mode}`)
