import { mobile, weakPassword } from '@/core/account'
import { codeHash } from '@/lib/server/codes'
import { db, rows, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route, sameSecret } from '@/lib/server/http'
import { latinDigits } from '@/core/text'

/** A new password with the code. Every wrong answer sounds the same, and five of them end the code. */
export const POST = route(async (req) => {
  const b = await body(req), phone = mobile(typeof b.phone === 'string' ? b.phone : ''), code = latinDigits(typeof b.code === 'string' ? b.code : '').replace(/\D/g, ''), password = typeof b.password === 'string' ? b.password : ''
  if (!phone) throw new Bad('১১ সংখ্যার সঠিক মোবাইল নম্বর লিখুন', 'Enter a correct mobile number with 11 digits')
  const weak = weakPassword(password, phone)
  if (weak) throw new Bad(weak.bn, weak.en)
  if (!(await withinLimit(`reset:${caller(req)}`, 30, 3600)) || !(await withinLimit(`reset-one:${phone}`, 10, 3600))) return refuse(429, 'অনেকবার চেষ্টা হয়েছে। এক ঘণ্টা পরে আবার করুন।', 'Too many tries. Please try again in an hour.')
  const wrong = () => refuse(400, 'কোডটি ঠিক নেই বা মেয়াদ শেষ। আবার কোড চান।', 'The code is wrong or too old. Ask for a new one.')
  const p = rows(await db().from('profiles').select('user_id, role, active').eq('phone', phone).maybeSingle())
  if (!p?.active || !(p.role === 'citizen' || p.role === 'responder')) return wrong()
  const c = rows(await db().from('reset_codes').select('*').eq('user_id', p.user_id).maybeSingle())
  if (!c?.code_hash || c.used_at || !c.expires_at || Date.parse(c.expires_at) < Date.now() || c.tries >= 5) return wrong()
  // The try is counted before the code is looked at. Two guesses at the same moment cannot share one count.
  const counted = rows(await db().from('reset_codes').update({ tries: c.tries + 1 }).eq('user_id', p.user_id).eq('tries', c.tries).select('user_id')) as unknown[] | null
  if (!counted?.length || !sameSecret(codeHash(p.user_id, code), c.code_hash)) return wrong()
  const used = rows(await db().from('reset_codes').update({ used_at: new Date().toISOString(), code_hash: null }).eq('user_id', p.user_id).eq('tries', c.tries + 1).select('user_id')) as unknown[] | null
  if (!used?.length) return wrong()
  const { error } = await db().auth.admin.updateUserById(p.user_id, { password })
  if (error) throw new Error(error.message)
  return json({ ok: true })
})
