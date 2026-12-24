'use client'
import { token } from './auth'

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
