import { after } from 'next/server'
import { json, route } from '@/lib/server/http'
import { processQueue, tidy } from '@/lib/server/worker'
export const maxDuration = 60
/** The database wakes this once a minute when something is still waiting. It cannot add or read anything. */
export const POST = route(async () => { after(async () => { await processQueue(); await tidy() }); return json({ ok: true }) })
