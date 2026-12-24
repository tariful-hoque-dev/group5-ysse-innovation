import { db } from '@/lib/server/db'
import { json, route } from '@/lib/server/http'

/** Facts that are safe for everybody: open shelters, closed roads, river levels, and how many cases are open in each union. */
export const GET = route(async (req) => {
  const mode = new URL(req.url).searchParams.get('mode') === 'drill' ? 'drill' : 'live'
  const [s, b, w, i, a] = await Promise.all([
    db().from('shelters').select('id, name, lat, lng, capacity, occupied, reserved, has_medical').eq('mode', mode).eq('status', 'open'),
    db().from('road_blocks').select('id, lat, lng, radius_m, affects, label, marked_at').eq('mode', mode).is('cleared_at', null),
    db().from('water_levels').select('station, lat, lng, level_m, danger_m, measured_at, source_url').eq('mode', mode).order('measured_at', { ascending: false }).limit(60),
    db().from('incidents').select('union_id').eq('mode', mode).in('status', ['open', 'assigned']).not('union_id', 'is', null).limit(2000),
    db().from('public_alerts').select('id, level, bn, en, union_ids, source, created_at, ends_at').eq('mode', mode).gt('ends_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(20),
  ])
  // Only a count for a whole union: never a place, a name or a number of one family.
  const areas = new Map<string, number>()
  for (const x of i.data ?? []) areas.set(x.union_id, (areas.get(x.union_id) ?? 0) + 1)
  const seen = new Set<string>()
  return json({
    ok: true,
    shelters: (s.data ?? []).map(({ capacity, occupied, reserved, ...x }) => ({ ...x, free: Math.max(0, capacity - occupied - reserved) })),
    areas: [...areas].map(([union_id, count]) => ({ union_id, count })),
    alerts: a.data ?? [],
    road_blocks: b.data ?? [],
    water_levels: (w.data ?? []).filter((x) => !seen.has(x.station) && seen.add(x.station)),
  })
})
