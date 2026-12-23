'use client'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
let c: SupabaseClient | null = null
export function supa(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return null
  c ??= createClient(url, key, { auth: { storageKey: 'rq-auth' } })
  return c
}
export const token = async () => (await supa()?.auth.getSession())?.data.session?.access_token ?? null
