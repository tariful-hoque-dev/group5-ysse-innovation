import { after } from 'next/server'
import { takeSms } from '@/core/actions'
import { context } from '@/core/pipeline'
import { readSms } from '@/core/text'
import { text } from '@/lib/clean'
import { change, setState } from '@/lib/server/db'
import { body, json, refuse, route, sameSecret } from '@/lib/server/http'
import { processQueue } from '@/lib/server/worker'
export const maxDuration = 60

/** The Android phone in the control room forwards every SMS to this address. */
export const POST = route(async (req) => {
  const b = await body(req)
  const key = req.headers.get('x-resqnet-key') ?? text(b.key, 200) ?? ''
  if (!sameSecret(key, process.env.SMS_WEBHOOK_KEY)) return refuse(401, 'চাবি ঠিক নেই', 'Wrong key')
  const now = new Date().toISOString()
  await setState('forwarder', { at: now })
  const words = text(b.text ?? b.body ?? b.message ?? b.content, 1000), sender = text(b.from ?? b.sender ?? b.phone, 40) ?? 'unknown'
  if (!words) return json({ ok: true, ping: true })
  const n = Number(b.sentStamp ?? b.receivedStamp ?? b.timestamp), t = Number.isFinite(n) && n > 1e12 && n <= Date.now() && n > Date.now() - 2 * 864e5 ? new Date(n).toISOString() : now
  let status = ''
  await change(readSms(words).drill ? 'drill' : 'live', (w) => {
    const c = context(w, now, 'SMS')
    status = takeSms(c, { sender, body: words, received_at: t, via: 'forwarder' }).sms.status
    return c.d.patch
  })
  after(() => processQueue())
  return json({ ok: true, status })
})
