import { mobile, phoneAddress, weakPassword } from '@/core/account'
import { cleanProfile } from '@/lib/server/account'
import { db, rows, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route } from '@/lib/server/http'

/**
 * A new account. It is always a citizen, whatever the request says: a volunteer starts to work only after an admin has said yes,
 * and an admin is never made here. The phone number is not checked by SMS, so an admin phones a volunteer before the approval.
 */
export const POST = route(async (req) => {
  const b = await body(req)
  // Many phones share one address behind a mobile network, so the limit for one address is not low.
  if (!(await withinLimit(`signup:${caller(req)}`, 40, 3600)) || !(await withinLimit('signup-all', 600, 3600))) return refuse(429, 'এখন অনেক অ্যাকাউন্ট খোলা হচ্ছে। একটু পরে চেষ্টা করুন।', 'Many accounts are being made right now. Please try again a little later.')
  const as = b.as === 'volunteer' ? 'volunteer' : 'user', phone = mobile(typeof b.phone === 'string' ? b.phone : ''), password = typeof b.password === 'string' ? b.password : ''
  if (b.consent !== true) throw new Bad('সম্মতি দিতে হবে', 'Consent is needed')
  if (!phone) throw new Bad('১১ সংখ্যার সঠিক মোবাইল নম্বর লিখুন', 'Enter a correct mobile number with 11 digits')
  const p = cleanProfile({ email: null, contact_name: null, contact_phone: null, place: null, district: null, ...b, name: b.name ?? '' }, as === 'volunteer')
  if (as === 'volunteer' && (!p.kind || !p.district)) throw new Bad('কাজের জেলা আর কীভাবে যাবেন, দুটোই লাগবে', 'Your district and how you move are both needed')
  const weak = weakPassword(password, phone)
  if (weak) throw new Bad(weak.bn, weak.en)
  const taken = () => refuse(409, 'এই নম্বরে আগেই অ্যাকাউন্ট আছে। লগইন করুন, বা পাসওয়ার্ড ভুলে গেলে নতুন করে নিন।', 'This number already has an account. Log in, or ask for a new password if you forgot it.')
  if (rows(await db().from('profiles').select('user_id').eq('phone', phone).maybeSingle())) return taken()
  const { data, error } = await db().auth.admin.createUser({ email: phoneAddress(phone), password, email_confirm: true })
  if (error || !data.user) { if (error?.status === 422 || error?.code === 'email_exists') return taken(); throw new Error(error?.message ?? 'no user') }
  const made = await db().from('profiles').insert({ user_id: data.user.id, role: 'citizen', ...p, phone, approval: as === 'volunteer' ? 'pending' : null })
  // An account without a profile could never be used, so the half-made one is taken away again.
  if (made.error) { await db().auth.admin.deleteUser(data.user.id); if (made.error.code === '23505') return taken(); throw new Error(made.error.message) }
  return json({ ok: true })
})
