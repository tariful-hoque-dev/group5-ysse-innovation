import { mobile } from '@/core/account'
import { newCode, sendCode } from '@/lib/server/codes'
import { db, rows, withinLimit } from '@/lib/server/db'
import { Bad, body, caller, json, refuse, route } from '@/lib/server/http'

/**
 * "I forgot my password." The answer is the same whether the number has an account or not.
 * The code goes by e-mail when that is set up and the person gave an address. Otherwise an admin sees the request and phones the registered number.
 */
export const POST = route(async (req) => {
  const b = await body(req), phone = mobile(typeof b.phone === 'string' ? b.phone : '')
  if (!phone) throw new Bad('১১ সংখ্যার সঠিক মোবাইল নম্বর লিখুন', 'Enter a correct mobile number with 11 digits')
  if (!(await withinLimit(`forgot:${caller(req)}`, 20, 3600))) return refuse(429, 'অনেকবার চেষ্টা হয়েছে। এক ঘণ্টা পরে আবার করুন।', 'Too many tries. Please try again in an hour.')
  const p = rows(await db().from('profiles').select('user_id, role, active, email').eq('phone', phone).maybeSingle())
  if (p?.active && (p.role === 'citizen' || p.role === 'responder') && (await withinLimit(`forgot-one:${p.user_id}`, 3, 3600))) {
    const old = rows(await db().from('reset_codes').select('expires_at, used_at').eq('user_id', p.user_id).maybeSingle())
    // A code that an admin is reading out right now must not stop working because somebody pressed the button again.
    if (!old?.expires_at || old.used_at || Date.parse(old.expires_at) < Date.now()) {
      const mail = !!p.email && !!process.env.MAIL_WEBHOOK_URL
      if (mail) { const code = await newCode(p.user_id, 'e-mail'); await sendCode(p.email!, code, new URL(req.url).origin) }
      else rows(await db().from('reset_codes').upsert({ user_id: p.user_id, asked_at: new Date().toISOString(), code_hash: null, expires_at: null, tries: 0, issued_by: null, used_at: null }, { onConflict: 'user_id' }))
    }
  }
  return json({ ok: true })
})
