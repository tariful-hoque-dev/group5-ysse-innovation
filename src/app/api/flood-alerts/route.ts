import { readGdacs } from '@/core/gdacs'
import { json, refuse, route } from '@/lib/server/http'

const day = (n: number) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10)
/** Floods in Bangladesh that GDACS reports now. One question every half hour serves everybody. When GDACS is away we say so and never "no flood". */
export const GET = route(async () => {
  try {
    const r = await fetch(`https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=FL&fromDate=${day(-7)}&toDate=${day(1)}&alertlevel=red;orange;green`, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(9000) })
    const alerts = r.status === 204 ? [] : r.ok ? readGdacs(await r.json()) : null
    if (alerts) return json({ ok: true, alerts, checked_at: new Date(r.headers.get('date') ?? Date.now()).toISOString() })
  } catch { /* answered below */ }
  return refuse(503, 'এখনকার বন্যার খবর আনা যায়নি', 'Current flood alerts could not be fetched')
})
