import { rough, shortName, type NearPerson, type Skill } from '@/core/account'
import type { TeamKind } from '@/core/types'
import { db, rows, whoIs, withinLimit } from '@/lib/server/db'
import { json, refuse, route } from '@/lib/server/http'

/**
 * Volunteers who are on duty and chose to share their place. For people with an account only.
 * The place is rounded to about one kilometre and there is no phone number. The distance is worked out on the asking phone, so it does not have to tell us where it is.
 */
export const GET = route(async (req) => {
  const who = await whoIs(req)
  if (!who) return refuse(401, 'আগে লগইন করুন', 'Please log in first')
  if (!(await withinLimit(`near-ask:${who.user_id}`, 60, 600))) return refuse(429, 'একটু ধীরে', 'Please slow down')
  const mode = new URL(req.url).searchParams.get('mode') === 'drill' ? 'drill' : 'live'
  const ts = rows(await db().from('teams').select('id, kind, lat, lng, status, seen_at').eq('mode', mode).eq('person', true).eq('share', true).in('status', ['free', 'busy']).gt('seen_at', new Date(Date.now() - 45 * 60e3).toISOString()).limit(500)) as { id: string; kind: TeamKind; lat: number; lng: number; status: 'free' | 'busy'; seen_at: string }[] | null
  const ps = ts?.length ? (rows(await db().from('profiles').select('name, team_id, skills, district, volunteer_no').eq('active', true).eq('approval', 'approved').eq('role', 'responder').in('team_id', ts.map((t) => t.id))) as { name: string; team_id: string; skills: Skill[]; district: string | null; volunteer_no: string | null }[] | null) ?? [] : []
  const list: NearPerson[] = ps.map((p) => { const t = ts!.find((x) => x.id === p.team_id)!; return { name: shortName(p.name), kind: t.kind, status: t.status, skills: p.skills, district: p.district, lat: rough(t.lat), lng: rough(t.lng), seen_at: t.seen_at, no: p.volunteer_no } })
  return json({ ok: true, list, at: new Date().toISOString() })
})
