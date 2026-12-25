import { mobile, phoneAddress } from '@/core/account'
import { cleanProfile, passwordFits, type ProfileRow } from '@/lib/server/account'
import { change, db, rows, whoIs, withinLimit } from '@/lib/server/db'
import { Bad, body, json, refuse, route } from '@/lib/server/http'

/** A person changes their own account. The role, the approval and the volunteer number are never read from the request. */
export const POST = route(async (req) => {
  const who = await whoIs(req)
  if (!who) return refuse(401, 'আবার লগইন করুন', 'Please log in again')
  if (!(await withinLimit(`profile:${who.user_id}`, 30, 600))) return refuse(429, 'একটু ধীরে', 'Please slow down')
  const b = await body(req), old = rows(await db().from('profiles').select('*').eq('user_id', who.user_id).maybeSingle()) as ProfileRow | null
  if (!old) return refuse(401, 'আবার লগইন করুন', 'Please log in again')
  const p = cleanProfile(b, !!old.approval)
  if (typeof b.phone === 'string') {
    const phone = mobile(b.phone)
    if (!phone) throw new Bad('১১ সংখ্যার সঠিক মোবাইল নম্বর লিখুন', 'Enter a correct mobile number with 11 digits')
    if (phone !== old.phone) {
      // The number is also the way in, so whoever changes it must know the password.
      const { data } = await db().auth.admin.getUserById(who.user_id), address = data.user?.email
      if (old.phone && (!address || typeof b.password !== 'string' || !(await passwordFits(address, b.password)))) throw new Bad('নম্বর বদলাতে সঠিক পাসওয়ার্ড লাগবে', 'The correct password is needed to change the number')
      const no = () => new Bad('এই নম্বরে আরেকটি অ্যাকাউন্ট আছে', 'Another account has this number')
      if (rows(await db().from('profiles').select('user_id').eq('phone', phone).maybeSingle())) throw no()
      if (old.phone) { const r = await db().auth.admin.updateUserById(who.user_id, { email: phoneAddress(phone), email_confirm: true }); if (r.error) throw r.error.status === 422 ? no() : new Error(r.error.message) }
      p.phone = phone
    }
  }
  if (Object.keys(p).length) rows(await db().from('profiles').update(p).eq('user_id', who.user_id))
  // The team of one that belongs to this volunteer carries the same name, number and way of moving.
  const now = { ...old, ...p }
  if (old.team_id && old.approval === 'approved' && ['name', 'phone', 'kind', 'skills'].some((k) => k in p)) {
    const t = rows(await db().from('teams').select('id, mode, person').eq('id', old.team_id).maybeSingle())
    if (t?.person) await change(t.mode as 'live' | 'drill', (w) => {
      const x = w.teams.find((y) => y.id === t.id); if (!x) return {}
      const next = { ...x, name: now.name.slice(0, 80), phone: now.phone, can_treat: now.skills.includes('medical') || now.skills.includes('first_aid'), ...(x.status === 'busy' ? {} : { kind: now.kind ?? x.kind }), version: x.version + 1 }
      return { teams: [next] }
    })
  }
  return json({ ok: true })
})
