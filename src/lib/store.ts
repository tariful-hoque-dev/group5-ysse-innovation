'use client'
import { supa } from './auth'
import { newId } from '@/core/id'
import { blankReport } from '@/core/pipeline'
import type { Mode, Report } from '@/core/types'

/** A small database on the phone. It keeps working with no signal at all. */
let open: Promise<IDBDatabase> | null = null
function idb() {
  open ??= new Promise((ok, no) => {
    const r = indexedDB.open('resqnet', 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('outbox', { keyPath: 'id' }); r.result.createObjectStore('kv') }
    r.onsuccess = () => { r.result.onclose = () => { open = null }; ok(r.result) }
    r.onerror = () => no(r.error)
    setTimeout(() => no(new Error('The store did not open')), 4000)
  })
  // A failed opening is not remembered, so the next call tries again.
  open.catch(() => { open = null })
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
export type Outgoing = { id: string; report: Report; own: boolean; saved_at: string; handed_at: string | null; sms_opened_at: string | null; received_at: string | null; error: string | null; loose?: boolean; photo?: Blob | null; photo_at?: string | null; photo_no?: string | null; /** The sender said on this phone that no help is needed any more. */ cancelled_at?: string | null; cancel_told?: boolean }

const bell = typeof window === 'undefined' ? null : new EventTarget()
export const onOutbox = (fn: () => void) => { bell?.addEventListener('change', fn); return () => bell?.removeEventListener('change', fn) }
const ring = () => bell?.dispatchEvent(new Event('change'))

/** When the phone has no room or blocks its store, an SOS lives here until it is sent. It is lost if the page closes, and the page says so. */
const held = new Map<string, Outgoing>()
export const outbox = async () => [...(await run<Outgoing[]>('outbox', 'readonly', (s) => s.getAll()).catch(() => [])).filter((o) => !held.has(o.id)), ...held.values()].sort((a, b) => b.saved_at.localeCompare(a.saved_at))
export async function saveOut(o: Outgoing) {
  const put = (x: Outgoing) => run('outbox', 'readwrite', (s) => s.put({ ...x, loose: false })).then(() => { held.delete(o.id); return true }, () => false)
  // When the phone is full, the photo gives way so that the SOS itself is kept.
  if (!(await put(o)) && !(o.photo && (await put({ ...o, photo: null, photo_no: JSON.stringify({ bn: 'এই ফোনে জায়গা নেই, তাই ছবি রাখা যায়নি', en: 'There is no room on this phone, so the photo was not kept' }) })))) held.set(o.id, { ...o, loose: true })
  ring()
}
export async function dropOut(id: string) { held.delete(id); await run('outbox', 'readwrite', (s) => s.delete(id)).catch(() => {}); ring() }
export async function mark(id: string, change: Partial<Outgoing>) {
  const o = held.get(id) ?? (await run<Outgoing | undefined>('outbox', 'readonly', (s) => s.get(id)).catch(() => undefined))
  if (o) await saveOut({ ...o, ...change })
}
let guest = ''
export function deviceId() {
  try { let d = localStorage.getItem('rq-device'); if (!d) localStorage.setItem('rq-device', (d = newId())); return d } catch { return (guest ||= newId()) }
}
/** The account this phone is signed in with, also with no internet. */
export const keptUser = () => { try { return (JSON.parse(localStorage.getItem('rq-auth') ?? 'null') as { user?: { id?: string } } | null)?.user?.id ?? null } catch { return null } }
/** The sign-in that goes along with an SOS. It has three seconds: an SOS never waits for an account. */
async function pass(): Promise<{ id: string; key: string } | null> {
  if (!keptUser()) return null
  const r = await Promise.race([supa()?.auth.getSession().catch(() => null), new Promise<null>((ok) => setTimeout(() => ok(null), 3000))]), s = r?.data.session
  return s ? { id: s.user.id, key: s.access_token } : null
}
export async function writeReport(r: Partial<Report>, mode: Mode, photo: Blob | null = null): Promise<Outgoing> {
  const report = blankReport({ channel: 'app', ...r, mode, device_id: deviceId(), user_id: keptUser() })
  const o: Outgoing = { id: report.id, report, own: true, saved_at: report.created_at, handed_at: null, sms_opened_at: null, received_at: null, error: null, ...(photo ? { photo, photo_at: null } : {}) }
  await saveOut(o)
  return o
}

/** "I no longer need help." With no internet a waiting SOS is stopped here and never leaves the phone. One that arrived is closed by the control room's own rules. */
export async function cancelSos(o: Outgoing): Promise<{ ok: true; result: 'closed' | 'kept' | 'over' } | { ok: false; bn: string; en: string }> {
  const now = new Date().toISOString()
  // While it is being sent nobody knows yet whether it arrives, so that is waited for.
  if (busy) await busy
  const fresh = (await outbox()).find((x) => x.id === o.id) ?? o
  if (!fresh.received_at) { await mark(o.id, { cancelled_at: now }); return { ok: true, result: 'closed' } }
  const off = { ok: false as const, bn: 'ইন্টারনেট নেই। এই SOS আগেই কন্ট্রোল রুমে পৌঁছেছে, তাই বাতিল করতে ইন্টারনেট লাগবে, অথবা ৯৯৯-এ জানান।', en: 'No internet. This SOS has already reached the control room, so cancelling needs internet, or tell 999.' }
  if (!navigator.onLine) return off
  try {
    const me = await pass(), res = await fetch('/api/report/cancel', { method: 'POST', headers: { 'content-type': 'application/json', ...(me ? { authorization: `Bearer ${me.key}` } : {}) }, body: JSON.stringify({ id: o.id, device: o.report.device_id }), signal: AbortSignal.timeout(20000) }), j = await res.json()
    if (!j.ok) return { ok: false, bn: j.error.bn, en: j.error.en }
    if (j.result !== 'kept') await mark(o.id, { cancelled_at: now })
    return { ok: true, result: j.result }
  } catch { return off }
}

let busy: Promise<number> | null = null, again = false
/** Sends everything that is still on this phone. Safe to call at any time; copies are ignored by the server. */
export function sendNow(): Promise<number> {
  // An SOS written while an earlier one is still on its way gets its own turn right after.
  if (busy) { again = true; return busy }
  busy = (async () => {
    let sent = 0
    try {
      const me = await pass()
      // An SOS that somebody wrote with another account, or with none, does not become mine because I am signed in now.
      for (const mode of ['live', 'drill'] as const) for (const own of me ? [true, false] : [false]) {
        const list = (await outbox()).filter((o) => !o.received_at && !o.cancelled_at && o.report.mode === mode && (!me || (o.own && o.report.user_id === me.id) === own)).reverse()
        for (let k = 0; k < list.length; k += 20) {
          const part = list.slice(k, k + 20)
          try {
            const res = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json', ...(own && me ? { authorization: `Bearer ${me.key}` } : {}) }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ mode, reports: part.map((o) => o.report) }) })
            const j = await res.json()
            if (!res.ok) { for (const o of part) await mark(o.id, { error: JSON.stringify(j.error ?? null) }); continue }
            for (const id of j.received as string[]) { await mark(id, { received_at: j.at, error: null }); sent++ }
          } catch { /* no network: everything stays saved and is tried again */ }
        }
      }
    } finally { busy = null; void sendPhotos(); if (again) { again = false; void sendNow() } }
    return sent
  })()
  return busy
}
const waitsForPhoto = (o: Outgoing) => !!o.photo && !!o.received_at && !o.photo_at && !o.photo_no
/** Photos go after the SOS itself, one at a time. A picture the server cannot use is not sent again. */
let sending = false
async function sendPhotos() {
  if (sending) return
  sending = true
  try { for (const o of (await outbox()).filter(waitsForPhoto)) {
    try {
      const res = await fetch(`/api/photo?report=${o.id}`, { method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-device': o.report.device_id ?? '' }, body: o.photo!, signal: AbortSignal.timeout(30000) })
      if (res.ok) await mark(o.id, { photo_at: new Date().toISOString() })
      else if (res.status < 500 && res.status !== 429) await mark(o.id, { photo_no: JSON.stringify((await res.json().catch(() => null))?.error ?? null) })
      else return
    } catch { return /* no network: tried again later */ }
  } } finally { sending = false }
}
/** Makes a phone photo small enough for a weak network. Drawing it again also removes the hidden place and phone details. */
export async function smallPhoto(f: Blob): Promise<Blob> {
  const url = URL.createObjectURL(f)
  try {
    const img = new Image(); img.src = url; await img.decode()
    for (const [side, q] of [[1280, 0.7], [960, 0.6], [720, 0.5]] as const) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q))
      if (b && b.size < 600_000) return b
    }
    throw new Error('too large')
  } finally { URL.revokeObjectURL(url) }
}
let started = false
export function keepSending() {
  if (started) return
  started = true
  /** An SOS may have arrived without its answer coming back. So a cancelling is also told to the server, which ignores an SOS it does not know. */
  const tell = async () => {
    for (const o of await outbox().catch(() => [])) if (o.cancelled_at && !o.received_at && !o.cancel_told) {
      const r = await fetch('/api/report/cancel', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: o.id, device: o.report.device_id }), signal: AbortSignal.timeout(20000) }).catch(() => null)
      if (r && r.status < 500 && r.status !== 429) await mark(o.id, { cancel_told: true })
    }
  }
  const go = async () => { if (navigator.onLine) void tell(); if (navigator.onLine && (await outbox().catch(() => [])).some((o) => (!o.received_at && !o.cancelled_at) || waitsForPhoto(o))) void sendNow() }
  // The phone says "online" a moment before the line really works, so one try is not enough. Nothing is sent twice: go() looks first.
  addEventListener('online', () => { for (const s of [0, 2, 5, 10]) setTimeout(go, s * 1000) })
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
