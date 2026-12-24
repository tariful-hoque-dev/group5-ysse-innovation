import { latinDigits } from './text'
import type { Role } from './actions'
import type { TeamKind } from './types'

/** 01712345678: one way of writing a Bangladeshi mobile number, whatever the person typed. */
export function mobile(s: string | null | undefined): string | null {
  const d = latinDigits(s ?? '').replace(/[\s().-]/g, '').replace(/^\+?88/, '')
  return /^01[3-9]\d{8}$/.test(d) ? d : null
}
export const isEmail = (s: string) => s.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)
/** People without an e-mail sign in by phone. The account system wants an address, so it gets one that no letter can ever reach. */
export const NO_MAIL = 'phone.resqnet-bd.vercel.app'
export const phoneAddress = (phone: string) => `u${phone}@${NO_MAIL}`
export const realMail = (s: string | null | undefined) => (s && !s.endsWith(`@${NO_MAIL}`) ? s : null)

const COMMON = ['password', '12345678', '123456789', '1234567890', 'qwertyui', 'bangladesh', 'resqnet', '11111111', '00000000', 'abcd1234', 'password1', 'password123']
/** Why a password is not good enough, or null. The same rule runs on the phone and on the server. */
export function weakPassword(p: string, phone?: string | null): { bn: string; en: string } | null {
  if (p.length < 8) return { bn: 'পাসওয়ার্ড অন্তত ৮ অক্ষরের হতে হবে', en: 'The password needs at least 8 characters' }
  if (p.length > 72) return { bn: 'পাসওয়ার্ড ৭২ অক্ষরের বেশি হবে না', en: 'The password can have 72 characters at most' }
  if (!/\d/.test(latinDigits(p)) || !/[^\d\s]/.test(latinDigits(p))) return { bn: 'পাসওয়ার্ডে অক্ষর আর সংখ্যা দুটোই দিন', en: 'Use both letters and numbers in the password' }
  if (COMMON.includes(p.toLowerCase()) || (phone && p.includes(phone.slice(1)))) return { bn: 'এই পাসওয়ার্ড সহজে ধরা যায়। আরেকটি দিন।', en: 'This password is easy to guess. Choose another one.' }
  return null
}
/** The first page after signing in. The server checks every right again, so this is only the way in. */
export const landing = (role: Role) => (role === 'admin' || role === 'operator' || role === 'volunteer' ? '/control' : role === 'responder' ? '/team' : '/')

export const SKILLS = {
  boat: { bn: 'নৌকা চালানো', en: 'Boat handling' }, swim: { bn: 'সাঁতার', en: 'Swimming' }, first_aid: { bn: 'প্রাথমিক চিকিৎসা', en: 'First aid' }, medical: { bn: 'ডাক্তার বা নার্স', en: 'Doctor or nurse' },
  drive: { bn: 'গাড়ি চালানো', en: 'Driving' }, rescue: { bn: 'উদ্ধার প্রশিক্ষণ', en: 'Rescue training' }, radio: { bn: 'যোগাযোগ ও রেডিও', en: 'Communication and radio' }, relief: { bn: 'ত্রাণ বিতরণ', en: 'Relief distribution' },
} as const
export type Skill = keyof typeof SKILLS
export const KIND_LABEL: Record<TeamKind, { bn: string; en: string }> = { boat: { bn: 'নৌকা আছে', en: 'With a boat' }, truck: { bn: 'গাড়ি আছে', en: 'With a truck or car' }, ambulance: { bn: 'অ্যাম্বুলেন্স আছে', en: 'With an ambulance' }, foot: { bn: 'পায়ে হেঁটে', en: 'On foot' } }
export type Approval = 'pending' | 'approved' | 'rejected' | 'suspended'
export const APPROVAL_LABEL: Record<Approval, { bn: string; en: string }> = { pending: { bn: 'যাচাই চলছে', en: 'Waiting for approval' }, approved: { bn: 'অনুমোদিত', en: 'Approved' }, rejected: { bn: 'অনুমোদন হয়নি', en: 'Not approved' }, suspended: { bn: 'আপাতত বন্ধ', en: 'Suspended' } }
export const ROLE_LABEL: Record<Role, { bn: string; en: string }> = { admin: { bn: 'অ্যাডমিন', en: 'Admin' }, operator: { bn: 'অপারেটর', en: 'Operator' }, responder: { bn: 'উদ্ধারকারী', en: 'Volunteer rescuer' }, volunteer: { bn: 'মাঠকর্মী', en: 'Field helper' }, citizen: { bn: 'ব্যবহারকারী', en: 'User' } }
/** Other people see "Karim H.", never the whole name. */
export const shortName = (s: string) => { const w = s.trim().split(/\s+/); return w.length < 2 ? (w[0] ?? '') : `${w[0]} ${[...w[w.length - 1]][0]}.` }
/** About one kilometre. A volunteer's place is shown to others only like this. */
export const rough = (x: number) => Math.round(x * 100) / 100
export type NearPerson = { name: string; kind: TeamKind; status: 'free' | 'busy'; skills: Skill[]; district: string | null; lat: number; lng: number; seen_at: string; no: string | null }
/** One account, as its owner and the admin see it. */
export type Account = {
  user_id: string; name: string; role: Role; team_id: string | null; active: boolean; created_at: string; phone: string | null; email: string | null; contact_name: string | null; contact_phone: string | null
  place: string | null; lat: number | null; lng: number | null; district: string | null; kind: TeamKind | null; skills: Skill[]; about: string | null; volunteer_no: string | null; approval: Approval | null; reviewed_by: string | null; reviewed_at: string | null
}
