import { randomBytes, randomInt } from 'node:crypto'
import { areaAt } from '@/core/districts'
import { inBangladesh, unionById } from '@/core/geo'
import { newId } from '@/core/id'
import { phoneKey } from '@/core/text'
import type { Household, Mode } from '@/core/types'
import { real, text, whole } from '@/lib/clean'
import { commit, db, whoIs, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route, sha } from '@/lib/server/http'

const freshCode = () => `RQ${randomInt(1000, 100000)}`

export const POST = route(async (req) => {
  const b = await body(req), who = await whoIs(req), ip = caller(req)
  if ((!who || who.role === 'citizen') && !(await withinLimit(`home:${ip}`, 60, 3600))) return refuse(429, 'এখন অনেক নিবন্ধন হচ্ছে। একটু পরে চেষ্টা করুন।', 'Too many registrations right now. Please try again later.')
  if (b.consent !== true) throw new Bad('সম্মতি দিতে হবে', 'Consent is needed')
  const lat = real(b.lat), lng = real(b.lng), spot = lat != null && lng != null && inBangladesh({ lat, lng }) ? { lat, lng } : null
  const union = (spot && areaAt(spot)) || unionById(text(b.union_id, 60))
  const name = text(b.head_name, 80), phone = text(b.phone, 20), children = whole(b.children, 100) ?? 0, elderly = whole(b.elderly, 100) ?? 0, sick = whole(b.sick, 100) ?? 0, said = whole(b.people, 100), people = said && Math.max(said, children + elderly, sick)
  if (!name) throw new Bad('নাম লিখুন', 'Enter a name')
  if (!phoneKey(phone)) throw new Bad('সঠিক ফোন নম্বর লিখুন', 'Enter a correct phone number')
  if (!people) throw new Bad('কতজন মানুষ লিখুন', 'Enter the number of people')
  if (!union) throw new Bad('ইউনিয়ন বা জেলা বেছে নিন', 'Choose a union or a district')
  const email = text(b.email, 120)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad('ইমেইল ঠিক নেই', 'The e-mail address is not correct')
  const mode: Mode = b.mode === 'drill' ? 'drill' : 'live', token = randomBytes(18).toString('base64url')
  const row: Household = {
    id: newId(), mode, code: freshCode(), head_name: name, phone: phone!, email, contact_name: text(b.contact_name, 80), contact_phone: text(b.contact_phone, 20),
    people, children, elderly, sick,
    lat: spot?.lat ?? null, lng: spot?.lng ?? null, radius_m: spot ? Math.max(10, whole(b.radius_m, 3000) ?? 50) : null, union_id: union.id, address: text(b.address, 200),
    has_push: false, last_answer: null, last_answer_at: null, created_by: who?.user_id ?? null, created_at: new Date().toISOString(),
  }
  for (let k = 0; ; k++) {
    try { await commit({ households: [row] }); break } catch (e) {
      if ((e as { code?: string }).code !== '23505' || k > 8) throw e
      row.code = freshCode()
    }
  }
  const { error } = await db().from('household_keys').insert({ household_id: row.id, token_hash: sha(token) })
  // Without its key the family could never use this ID, so the half-made registration is taken away again.
  if (error) { await db().from('households').delete().eq('id', row.id); throw new Error(error.message) }
  return json({ ok: true, code: row.code, token, union_id: union.id })
})
