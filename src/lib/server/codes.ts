import 'server-only'
import { randomInt } from 'node:crypto'
import { db, rows } from './db'
import { sha } from './http'

const MINUTES = 30
/** The fingerprint also holds the person, so the same digits mean nothing for anybody else. */
export const codeHash = (user: string, code: string) => sha(`reset|${user}|${code}`)
/** Eight digits that work once, for half an hour. We keep only their fingerprint. */
export async function newCode(user: string, by: string): Promise<string> {
  const code = String(randomInt(0, 1e8)).padStart(8, '0'), now = Date.now()
  rows(await db().from('reset_codes').upsert({ user_id: user, asked_at: new Date(now).toISOString(), code_hash: codeHash(user, code), expires_at: new Date(now + MINUTES * 60e3).toISOString(), tries: 0, issued_by: by, used_at: null }, { onConflict: 'user_id' }))
  return code
}
export async function sendCode(email: string, code: string, origin: string) {
  await fetch(process.env.MAIL_WEBHOOK_URL!, { method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: process.env.MAIL_WEBHOOK_KEY, link: `${origin}/reset`, reset: { email, code, minutes: MINUTES } }) })
    .catch((e) => console.warn('mail', e instanceof Error ? e.name : 'failed'))
}
