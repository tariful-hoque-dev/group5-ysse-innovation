import { photoArrived } from '@/core/actions'
import type { Mode } from '@/core/types'
import { text, UUID } from '@/lib/clean'
import { cleanJpeg } from '@/lib/jpeg'
import { change, db, rows, withinLimit } from '@/lib/server/db'
import { asCaller, Bad, caller, json, refuse, route } from '@/lib/server/http'
export const maxDuration = 30
const MAX = 900_000, STORE = 'sos-photos'

/** One photo for one report, only from the phone that wrote the report. It comes after the SOS, so it can never hold it up. */
export const POST = route(async (req) => {
  const id = (new URL(req.url).searchParams.get('report') ?? '').toLowerCase(), device = text(req.headers.get('x-device'), 60)
  if (!UUID.test(id) || !device) throw new Bad('কোন SOS-এর ছবি, বোঝা যায়নি', 'It is not clear which SOS this photo belongs to')
  if (Number(req.headers.get('content-length') ?? 0) > MAX) return refuse(413, 'ছবিটি অনেক বড়', 'The photo is too large')
  if (!(await withinLimit(`photo:${device}`, 12, 600)) || !(await withinLimit(`photo-ip:${caller(req)}`, 120, 600))) return refuse(429, 'একটু পরে আবার চেষ্টা হবে', 'It will be tried again a little later')
  const r = rows(await db().from('reports').select('id, mode, device_id, photo_path, received_at').eq('id', id).maybeSingle())
  // The same answer for "no such report" and "not your report", so nobody can probe for IDs.
  if (!r || r.device_id !== device) return refuse(404, 'এই SOS পাওয়া যায়নি', 'This SOS was not found')
  if (r.photo_path) return json({ ok: true })
  if (Date.now() - Date.parse(r.received_at) > 2 * 864e5) return refuse(410, 'এই SOS অনেক পুরোনো', 'This SOS is too old for a photo')
  const raw = new Uint8Array(await req.arrayBuffer())
  if (raw.length > MAX) return refuse(413, 'ছবিটি অনেক বড়', 'The photo is too large')
  const clean = cleanJpeg(raw)
  if (!clean) return refuse(415, 'এটি ঠিকমতো JPEG ছবি নয়', 'This is not a proper JPEG photo')
  const path = `${r.mode}/${id}.jpg`, up = await db().storage.from(STORE).upload(path, clean, { contentType: 'image/jpeg', upsert: true })
  if (up.error) throw new Error(up.error.message)
  // The path is written first by itself, so it is kept even when the scoring has to be tried again.
  const w = await db().from('reports').update({ photo_path: path }).eq('id', id)
  if (w.error) throw new Error(w.error.message)
  await change(r.mode as Mode, (world) => photoArrived({ ...world, reports: world.reports.map((x) => (x.id === id ? { ...x, photo_path: null } : x)) }, id, path, new Date().toISOString())).catch(() => {})
  return json({ ok: true })
})

/** Shows a photo to staff. The database itself decides, with the rights of the person who asks. */
export const GET = route(async (req) => {
  const id = new URL(req.url).searchParams.get('report') ?? '', mine = asCaller(req)
  if (!mine || !UUID.test(id)) return refuse(401, 'আবার সাইন ইন করুন', 'Please sign in again')
  const { data: r } = await mine.from('reports').select('photo_path').eq('id', id).maybeSingle()
  if (!r?.photo_path) return refuse(404, 'ছবিটি আপনার জন্য নয় বা নেই', 'There is no photo you may see')
  const f = await db().storage.from(STORE).download(r.photo_path)
  if (f.error || !f.data) return refuse(404, 'ছবিটি পাওয়া যায়নি', 'The photo was not found')
  return new Response(await f.data.arrayBuffer(), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store', 'content-disposition': 'inline', 'x-content-type-options': 'nosniff' } })
})
