import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Mode, Patch, World } from '@/core/types'
import type { Actor, Role } from '@/core/actions'

let admin: SupabaseClient | null = null
export function db(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('SUPABASE_SECRET_KEY is not set')
  admin ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  return admin
}
async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(name, args)
  if (error) throw Object.assign(new Error(error.message), { code: error.code })
  return data as T
}
export const loadWorld = (mode: Mode) => rpc<World>('load_world', { p_mode: mode })
export const commit = (p: Patch) => rpc<null>('commit_patch', { p })
export const claimQueue = (token: string, limit: number) => rpc<{ report_id: string; mode: Mode }[]>('claim_queue', { p_token: token, p_limit: limit })
export const releaseWorker = (token: string) => rpc<null>('release_worker', { p_token: token })
export const failQueue = (ids: string[], error: string) => rpc<null>('fail_queue', { p_ids: ids, p_error: error })
export const withinLimit = (key: string, max: number, seconds: number) => rpc<boolean>('hit_limit', { p_key: key, p_max: max, p_seconds: seconds })

/** Load, decide, write. If somebody else changed a row first, look again and retry. */
export async function change(mode: Mode, decide: (w: World) => Patch | Promise<Patch>, tries = 3): Promise<Patch> {
  for (let k = 1; ; k++) {
    const p = await decide(await loadWorld(mode))
    if (!Object.keys(p).length) return p
    try { await commit(p); return p } catch (e) {
      const code = (e as { code?: string }).code
      if ((code !== '40001' && code !== '23505') || k >= tries) throw e
    }
  }
}

export async function whoIs(req: Request): Promise<(Actor & { user_id: string }) | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!token) return null
  const { data } = await db().auth.getUser(token)
  if (!data.user) return null
  const { data: p } = await db().from('profiles').select('name, role, team_id, active').eq('user_id', data.user.id).maybeSingle()
  return p?.active ? { user_id: data.user.id, name: p.name, role: p.role as Role, team_id: p.team_id } : null
}
export async function setState(key: string, value: unknown) {
  await db().from('app_state').upsert({ key, value, updated_at: new Date().toISOString() })
}
