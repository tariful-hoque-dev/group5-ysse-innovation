import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import { Refused } from '@/core/actions'

export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
export const refuse = (status: number, bn: string, en: string) => json({ ok: false, error: { bn, en } }, status)
export const sha = (s: string) => createHash('sha256').update(s).digest('hex')
export const sameSecret = (a: string, b: string | undefined) => !!b && timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)))
/** We never store an address, only a short fingerprint of it for counting. */
export const caller = (req: Request) => sha(`rq|${(req.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim()}`).slice(0, 16)

export function route(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try { return await fn(req) } catch (e) {
      if (e instanceof Refused) return refuse(409, e.bn, e.en)
      if (e instanceof Bad) return refuse(400, e.bn, e.en)
      console.error('api', new URL(req.url).pathname, e instanceof Error ? e.message : e)
      return refuse(500, 'সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।', 'Something went wrong on the server. Please try again.')
    }
  }
}
export class Bad extends Error { constructor(readonly bn: string, readonly en: string) { super(en) } }
export async function body(req: Request, max = 20000): Promise<Record<string, unknown>> {
  const t = await req.text()
  if (t.length > max) throw new Bad('তথ্য অনেক বড়', 'The request is too large')
  try { const v = JSON.parse(t); if (v && typeof v === 'object' && !Array.isArray(v)) return v } catch { /* handled below */ }
  throw new Bad('তথ্য পড়া যায়নি', 'The request could not be read')
}
