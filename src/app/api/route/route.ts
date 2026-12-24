import { inBangladesh } from '@/core/geo'
import { crosses, readOsrm, readValhalla, shapesFor, straightWay, type Avoid, type Way } from '@/core/nav'
import { real } from '@/lib/clean'
import { db, rows, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route } from '@/lib/server/http'
export const maxDuration = 30

const spot = (v: unknown) => { const o = (v ?? {}) as { lat?: unknown; lng?: unknown }, lat = real(o.lat), lng = real(o.lng); if (lat == null || lng == null || !inBangladesh({ lat, lng })) throw new Bad('জায়গা ঠিক নেই', 'The place is not correct'); return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 } }
const AGENT = { 'user-agent': 'flood-shelter-route/1.0', 'content-type': 'application/json' }
/**
 * A way along real roads. The two ends come in the body, not in the address, so they are in no log of ours.
 * The map services get only the two points and the shapes to avoid: no name, no account, and not the address of the phone.
 */
export const POST = route(async (req) => {
  const b = await body(req), from = spot(b.from), to = spot(b.to), walk = b.by === 'foot', mode = b.mode === 'drill' ? 'drill' : 'live'
  if (!(await withinLimit(`way:${caller(req)}`, 60, 600)) || !(await withinLimit('way-all', 300, 60))) return refuse(429, 'এখন অনেক অনুরোধ আসছে। একটু পরে আবার চাপুন।', 'There are many requests right now. Press again shortly.')
  const [bs, fs] = await Promise.all([
    db().from('road_blocks').select('lat, lng, radius_m, affects, label').eq('mode', mode).is('cleared_at', null).neq('affects', 'water').limit(300),
    db().from('flood_marks').select('lat, lng, radius_m, name').eq('mode', mode).eq('verified', true).eq('level', 'flooded').is('ended_at', null).limit(300),
  ])
  const avoid: Avoid[] = [
    ...((rows(bs) ?? []) as { lat: number; lng: number; radius_m: number; label: string }[]).map((x) => ({ lat: x.lat, lng: x.lng, radius_m: Math.max(30, x.radius_m), label: x.label, kind: 'block' as const })),
    ...((rows(fs) ?? []) as { lat: number; lng: number; radius_m: number; name: string }[]).map((x) => ({ lat: x.lat, lng: x.lng, radius_m: x.radius_m, label: x.name, kind: 'flood' as const })),
  ]
  const { polygons, used } = shapesFor(from, to, avoid), done = (w: Omit<Way, 'through' | 'avoided'>, avoided: number) => json({ ok: true, way: { ...w, avoided, through: crosses(w.line, avoid).map((x) => x.label) } satisfies Way })
  const ask = async (shapes: [number, number][][]) => {
    const r = await fetch('https://valhalla1.openstreetmap.de/route', { method: 'POST', headers: AGENT, signal: AbortSignal.timeout(9000), body: JSON.stringify({ locations: [from, to].map((p) => ({ lat: p.lat, lon: p.lng })), costing: walk ? 'pedestrian' : 'auto', units: 'kilometers', language: 'en-US', ...(shapes.length ? { exclude_polygons: shapes } : {}) }) })
    if (!r.ok) throw new Error(`valhalla ${r.status}`)
    return readValhalla(await r.json())
  }
  try { return done(await ask(polygons), used) } catch (e) { console.warn('route', e instanceof Error ? e.message : 'failed') }
  // Perhaps there is no way around the marked places. Then the shortest one is shown, with a warning about what it goes through.
  if (used) try { return done(await ask([]), 0) } catch { /* the next service */ }
  if (!walk) try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=polyline&steps=true`, { headers: AGENT, signal: AbortSignal.timeout(8000) })
    if (r.ok) return done(readOsrm(await r.json()), 0)
  } catch { /* no road service answers */ }
  return done(straightWay(from, to), 0)
})
