import { randomBytes } from 'node:crypto'
import { text, UUID } from '@/lib/clean'
import { db, rows, whoIs } from '@/lib/server/db'
import { Bad, body, json, refuse, route } from '@/lib/server/http'

const ROLES = ['admin', 'operator', 'responder', 'volunteer']
/** Only an admin can add people or change what they may do. */
export const POST = route(async (req) => {
  const who = await whoIs(req)
  if (!who) return refuse(401, 'আবার সাইন ইন করুন', 'Please sign in again')
  if (who.role !== 'admin') return refuse(403, 'শুধু অ্যাডমিন পারবেন', 'Only an admin can do this')
  const b = await body(req), role = ROLES.includes(b.role as string) ? (b.role as string) : null
  const team = typeof b.team_id === 'string' && UUID.test(b.team_id) ? b.team_id : null
  if (typeof b.user_id === 'string' && UUID.test(b.user_id)) {
    if (b.user_id === who.user_id) throw new Bad('নিজের অনুমতি নিজে বদলানো যাবে না', 'You cannot change your own role')
    const done = rows(await db().from('profiles').update({ ...(role ? { role } : {}), ...('team_id' in b ? { team_id: team } : {}), ...(typeof b.active === 'boolean' ? { active: b.active } : {}) }).eq('user_id', b.user_id).select('user_id'))
    if (!done?.length) throw new Bad('এই মানুষটিকে পাওয়া যায়নি', 'This person was not found')
    return json({ ok: true })
  }
  const email = text(b.email, 120), name = text(b.name, 80)
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Bad('ইমেইল ঠিক নেই', 'The e-mail address is not correct')
  if (!name || !role) throw new Bad('নাম আর দায়িত্ব লাগবে', 'Name and role are needed')
  const password = `Rq-${randomBytes(9).toString('base64url')}`
  const { data, error } = await db().auth.admin.createUser({ email, password, email_confirm: true })
  if (error || !data.user) throw new Bad('এই ইমেইলে আগেই অ্যাকাউন্ট আছে বা তৈরি করা যায়নি', 'This e-mail already has an account, or it could not be created')
  const p = await db().from('profiles').insert({ user_id: data.user.id, name, role, team_id: team })
  if (p.error) { await db().auth.admin.deleteUser(data.user.id); throw new Error(p.error.message) }
  return json({ ok: true, password })
})
