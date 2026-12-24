import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { isEmail, mobile, SKILLS, type Account, type Skill } from '@/core/account'
import { district } from '@/core/districts'
import { inBangladesh } from '@/core/geo'
import type { TeamKind } from '@/core/types'
import { real, text } from '@/lib/clean'
import { Bad } from './http'

export type ProfileRow = Account
const KINDS: TeamKind[] = ['boat', 'truck', 'ambulance', 'foot']
/** The part of an account that its owner fills in. Only the fields that were sent are looked at, and each one is checked. */
export function cleanProfile(b: Record<string, unknown>, volunteer: boolean) {
  const out: Partial<ProfileRow> = {}, has = (k: string) => k in b
  if (has('name')) { const v = text(b.name, 80); if (!v) throw new Bad('নাম লিখুন', 'Enter your name'); out.name = v }
  if (has('email')) { const v = text(b.email, 120); if (v && !isEmail(v)) throw new Bad('ইমেইল ঠিক নেই', 'The e-mail address is not correct'); out.email = v?.toLowerCase() ?? null }
  if (has('contact_name')) out.contact_name = text(b.contact_name, 80)
  if (has('contact_phone')) { const v = text(b.contact_phone, 20), m = mobile(v); if (v && !m) throw new Bad('জরুরি যোগাযোগের মোবাইল নম্বর ঠিক নেই', 'The mobile number of the emergency contact is not correct'); out.contact_phone = m }
  if (has('place')) out.place = text(b.place, 160)
  if (has('lat') || has('lng')) {
    const lat = real(b.lat), lng = real(b.lng)
    if (lat == null || lng == null) { out.lat = null; out.lng = null }
    else { if (!inBangladesh({ lat, lng })) throw new Bad('জায়গাটি বাংলাদেশের বাইরে', 'The place is outside Bangladesh'); out.lat = lat; out.lng = lng }
  }
  if (has('district')) { const v = text(b.district, 4); if (v && !district(v)) throw new Bad('জেলা ঠিক নেই', 'The district is not correct'); out.district = v }
  if (volunteer) {
    if (has('kind')) { if (!KINDS.includes(b.kind as TeamKind)) throw new Bad('কীভাবে যাবেন, বেছে নিন', 'Choose how you move'); out.kind = b.kind as TeamKind }
    if (has('skills')) out.skills = Array.isArray(b.skills) ? [...new Set(b.skills.filter((x): x is Skill => typeof x === 'string' && Object.hasOwn(SKILLS, x)))] : []
    if (has('about')) out.about = text(b.about, 300)
  }
  return out
}
/** Tries a password in a connection of its own, so nobody's sign-in is touched. */
export async function passwordFits(address: string, password: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !pub) throw new Error('Supabase is not set')
  const { error } = await createClient(url, pub, { auth: { persistSession: false, autoRefreshToken: false } }).auth.signInWithPassword({ email: address, password })
  if (error && error.status !== 400) throw new Error(error.message)
  return !error
}
