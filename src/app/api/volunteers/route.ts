import { district } from '@/core/districts'
import { volunteerTeam } from '@/core/actions'
import type { Mode } from '@/core/types'
import { UUID } from '@/lib/clean'
import type { ProfileRow } from '@/lib/server/account'
import { newCode } from '@/lib/server/codes'
import { change, db, rows, whoIs } from '@/lib/server/db'
import { Bad, body, json, refuse, route } from '@/lib/server/http'
import { pushTo } from '@/lib/server/notify'

const onlyAdmin = async (req: Request) => {
  const who = await whoIs(req)
  if (!who) return { no: refuse(401, 'আবার লগইন করুন', 'Please log in again') }
  return who.role === 'admin' ? { who } : { no: refuse(403, 'শুধু অ্যাডমিন পারবেন', 'Only an admin can do this') }
}
/** Everybody with an account, and who waits for a new password. */
export const GET = route(async (req) => {
  const { no } = await onlyAdmin(req)
  if (no) return no
  const [p, c] = await Promise.all([
    db().from('profiles').select('*').order('created_at', { ascending: false }).limit(1000),
    db().from('reset_codes').select('user_id, asked_at, expires_at, used_at').is('used_at', null).gt('asked_at', new Date(Date.now() - 3 * 864e5).toISOString()),
  ])
  return json({ ok: true, people: rows(p) ?? [], resets: rows(c) ?? [] })
})

/** An admin says yes or no to a volunteer, stops one, or gives a person who phoned a code for a new password. */
export const POST = route(async (req) => {
  const { who, no } = await onlyAdmin(req)
  if (no) return no
  const b = await body(req), now = new Date().toISOString()
  if (typeof b.user_id !== 'string' || !UUID.test(b.user_id)) throw new Bad('মানুষটি বেছে নিন', 'Choose a person')
  const p = rows(await db().from('profiles').select('*').eq('user_id', b.user_id).maybeSingle()) as ProfileRow | null
  if (!p) throw new Bad('এই মানুষটিকে পাওয়া যায়নি', 'This person was not found')
  if (b.do === 'code') {
    // A code opens the account, so it is never made for the control room itself.
    if (p.role !== 'citizen' && p.role !== 'responder') return refuse(403, 'কন্ট্রোল রুমের অ্যাকাউন্টে কোড দেওয়া যায় না', 'No code can be made for a control room account')
    if (!p.phone || !p.active) throw new Bad('এই অ্যাকাউন্টে ফোন নম্বর নেই', 'This account has no phone number')
    return json({ ok: true, code: await newCode(p.user_id, who!.name), phone: p.phone })
  }
  if (!p.approval) throw new Bad('ইনি স্বেচ্ছাসেবী হতে চাননি', 'This person did not ask to be a volunteer')
  if (p.role !== 'citizen' && p.role !== 'responder') throw new Bad('ইনি কন্ট্রোল রুমে আছেন', 'This person belongs to the control room')
  const save = async (x: Partial<ProfileRow>) => rows(await db().from('profiles').update({ ...x, reviewed_by: who!.name, reviewed_at: now }).eq('user_id', p.user_id))
  if (b.do === 'approve') {
    const old = p.team_id ? rows(await db().from('teams').select('mode').eq('id', p.team_id).maybeSingle()) : null, mode: Mode = (old?.mode as Mode) ?? (b.mode === 'drill' ? 'drill' : 'live'), d = district(p.district)
    const at = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : d ? { lat: d.at[0], lng: d.at[1] } : null
    if (!at || !p.kind) throw new Bad('কাজের এলাকা জানা নেই', 'The area of work is not known')
    let team = p.team_id
    await change(mode, (w) => { const r = volunteerTeam(w, { id: p.team_id, name: p.name, kind: p.kind!, phone: p.phone, ...at, can_treat: p.skills.includes('medical') || p.skills.includes('first_aid') }, who!.name, now); team = r.team_id; return r.patch })
    let number = p.volunteer_no
    for (let k = 0; !number; k++) {
      const last = rows(await db().from('profiles').select('volunteer_no').not('volunteer_no', 'is', null).order('volunteer_no', { ascending: false }).limit(1)) as { volunteer_no: string }[] | null
      const next = `V-${String(Number(last?.[0]?.volunteer_no.slice(2) ?? 1000) + 1 + k).padStart(5, '0')}`, r = await db().from('profiles').update({ volunteer_no: next }).eq('user_id', p.user_id)
      if (!r.error) number = next; else if (r.error.code !== '23505' || k > 5) throw new Error(r.error.message)
    }
    await save({ role: 'responder', team_id: team, approval: 'approved' })
    await pushTo([p.user_id], { kind: 'approved' })
    return json({ ok: true, volunteer_no: number })
  }
  if (b.do === 'reject' || b.do === 'suspend') {
    const t = p.team_id ? rows(await db().from('teams').select('id, mode, status').eq('id', p.team_id).maybeSingle()) : null
    if (t?.status === 'busy') return refuse(409, 'ইনি এখন উদ্ধারের কাজে আছেন। আগে কাজটি বাতিল করুন।', 'This person is on a rescue. Cancel that task first.')
    // The right goes first. Whatever happens after this line, the person can no longer see or take a case.
    await save({ role: 'citizen', approval: b.do === 'reject' && p.approval === 'pending' ? 'rejected' : 'suspended' })
    if (t) await change(t.mode as Mode, (w) => { const x = w.teams.find((y) => y.id === t.id); return x && (x.status !== 'offline' || x.share) ? { teams: [{ ...x, status: 'offline', share: false, seen_at: null, version: x.version + 1 }] } : {} })
    return json({ ok: true })
  }
  throw new Bad('কী করতে হবে বোঝা যায়নি', 'It is not clear what to do')
})
