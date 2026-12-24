import { inBangladesh, readAddress } from '@/core/address'
import { real } from '@/lib/clean'
import { withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route } from '@/lib/server/http'
export const maxDuration = 20

const away = () => refuse(503, 'রাস্তার নাম এখন আনা যায়নি', 'The road name could not be fetched now')
/**
 * The address of a point, from OpenStreetMap (Nominatim). It is free and allows one question a second for the whole app, so
 * our server asks for everybody, waits its turn, and keeps each answer for 30 days. The service sees a point rounded to
 * about 11 metres and our server, never the phone or who asks. Nothing is saved here.
 */
export const POST = route(async (req) => {
  const b = await body(req, 500), lat = real(b.lat), lng = real(b.lng), lang = b.lang === 'en' ? 'en' : 'bn'
  if (lat == null || lng == null || !inBangladesh({ lat, lng })) throw new Bad('জায়গাটি বাংলাদেশের ভেতরে নয়', 'The place is not in Bangladesh')
  if (!(await withinLimit(`address:${caller(req)}`, 60, 600))) return refuse(429, 'অনেকবার চেষ্টা হয়েছে। একটু পরে আবার করুন।', 'Too many tries. Please try again in a while.')
  let turn = false
  for (let k = 0; k < 5 && !turn; k++) { turn = await withinLimit('address-turn', 1, 1); if (!turn) await new Promise((ok) => setTimeout(ok, 700 + Math.random() * 500)) }
  if (!turn) return away()
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&extratags=1&accept-language=${lang}&lat=${lat.toFixed(4)}&lon=${lng.toFixed(4)}`, { headers: { 'user-agent': 'bd-flood-sos-app/1.0' }, next: { revalidate: 30 * 86400 }, signal: AbortSignal.timeout(7000) })
    const parts = r.ok ? readAddress(await r.json()) : null
    if (parts) return json({ ok: true, parts })
  } catch { /* answered below */ }
  return away()
})
