import { db } from '@/lib/server/db'
import { json, route } from '@/lib/server/http'

/** Facts that are safe for everybody: open shelters, closed roads and river levels. */
export const GET = route(async (req) => {
  const mode = new URL(req.url).searchParams.get('mode') === 'drill' ? 'drill' : 'live'
  const [s, b, w] = await Promise.all([
    db().from('shelters').select('id, name, lat, lng, capacity, occupied, reserved, has_medical').eq('mode', mode).eq('status', 'open'),
    db().from('road_blocks').select('id, lat, lng, radius_m, affects, label, marked_at').eq('mode', mode).is('cleared_at', null),
    db().from('water_levels').select('station, lat, lng, level_m, danger_m, measured_at, source_url').eq('mode', mode).order('measured_at', { ascending: false }).limit(60),
  ])
  const seen = new Set<string>()
  return json({
    ok: true,
    shelters: (s.data ?? []).map(({ capacity, occupied, reserved, ...x }) => ({ ...x, free: Math.max(0, capacity - occupied - reserved) })),
    road_blocks: b.data ?? [],
    water_levels: (w.data ?? []).filter((x) => !seen.has(x.station) && seen.add(x.station)),
  })
})
