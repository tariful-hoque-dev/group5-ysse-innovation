import { FORECAST_AT, readForecast } from '@/core/forecast'
import { json, refuse, route } from '@/lib/server/http'

const at = `latitude=${FORECAST_AT.map((p) => p.lat).join(',')}&longitude=${FORECAST_AT.map((p) => p.lng).join(',')}`
// One answer serves everybody for an hour, so the free service is asked very little.
const ask = async (url: string) => { const r = await fetch(url, { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`forecast ${r.status}`); return r.json() as Promise<unknown> }
/** Rain and river flow for the next days. When the service is away we say so: no old or invented numbers. */
export const GET = route(async () => {
  try {
    const [rain, river] = await Promise.all([ask(`https://api.open-meteo.com/v1/forecast?${at}&daily=precipitation_sum&forecast_days=6&timezone=Asia%2FDhaka`), ask(`https://flood-api.open-meteo.com/v1/flood?${at}&daily=river_discharge&forecast_days=6`).catch(() => null)])
    const f = readForecast(rain, river, new Date(Date.now() + 6 * 3600e3).toISOString().slice(0, 10), new Date().toISOString())
    if (f) return json({ ok: true, forecast: f })
  } catch { /* answered below */ }
  return refuse(503, 'আবহাওয়ার পূর্বাভাস এখন পাওয়া যাচ্ছে না', 'The forecast is not available now')
})
