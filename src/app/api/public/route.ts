import { db, rows } from '@/lib/server/db'
import { json, route } from '@/lib/server/http'

type Shelter = { capacity: number; occupied: number; reserved: number }
type Block = object
type Level = { station: string }
/** Facts that are safe for everybody: open shelters, closed roads, river levels, and how many cases are open in each union. */
export const GET = route(async (req) => {
  const mode = new URL(req.url).searchParams.get('mode') === 'drill' ? 'drill' : 'live'
  // If one of them fails, the phone keeps what it already has. An empty list would wipe its saved shelters.
  const [s, b, w, i, a, f, h] = (await Promise.all([
    db().from('shelters').select('id, name, lat, lng, capacity, occupied, reserved, has_medical').eq('mode', mode).eq('status', 'open'),
    db().from('road_blocks').select('id, lat, lng, radius_m, affects, label, marked_at').eq('mode', mode).is('cleared_at', null),
    db().from('water_levels').select('station, lat, lng, level_m, danger_m, measured_at, source_url').eq('mode', mode).order('measured_at', { ascending: false }).limit(60),
    db().from('incidents').select('union_id, verify').eq('mode', mode).in('status', ['open', 'assigned']).not('union_id', 'is', null).limit(2000),
    db().from('public_alerts').select('id, level, bn, en, union_ids, source, created_at, ends_at, title_bn, title_en, verified, source_url, steps_bn, steps_en').eq('mode', mode).gt('ends_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(20),
    db().from('flood_marks').select('id, level, verified, name, lat, lng, radius_m, union_id, source, source_url, note, marked_at').eq('mode', mode).is('ended_at', null).order('marked_at', { ascending: false }).limit(200),
    db().from('teams').select('id').eq('mode', mode).eq('person', true).eq('share', true).in('status', ['free', 'busy']).gt('seen_at', new Date(Date.now() - 45 * 60e3).toISOString()).limit(1000),
  ])).map((r) => rows<Record<string, unknown>[] | null>(r) ?? []) as [Shelter[], Block[], Level[], { union_id: string; verify: string }[], object[], object[], object[]]
  // Only a count for a whole union: never a place, a name or a number of one family.
  const areas = new Map<string, { count: number; sure: number }>()
  for (const x of i) { const a = areas.get(x.union_id) ?? { count: 0, sure: 0 }; a.count++; if (x.verify === 'confirmed') a.sure++; areas.set(x.union_id, a) }
  const seen = new Set<string>()
  return json({
    ok: true,
    shelters: s.map(({ capacity, occupied, reserved, ...x }) => ({ ...x, free: Math.max(0, capacity - occupied - reserved) })),
    areas: [...areas].map(([union_id, a]) => ({ union_id, ...a })),
    alerts: a,
    floods: f,
    // Only how many. Where they are is for people with an account.
    helpers: h.length,
    road_blocks: b,
    water_levels: w.filter((x) => !seen.has(x.station) && seen.add(x.station)),
  })
})
