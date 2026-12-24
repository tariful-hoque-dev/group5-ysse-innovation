import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyPatch, act } from '@/core/actions'
import { sosId } from '@/core/id'
import { analyse, blankReport } from '@/core/pipeline'
import { emptyWorld, type Patch, type Report, type World } from '@/core/types'
import { admin } from './helpers'

/** A stand-in for the database, so we can make it fail on purpose. */
const mem = vi.hoisted(() => ({ w: null as unknown, down: false, seen: null as unknown }))
vi.mock('@/lib/server/db', () => ({
  withinLimit: async () => true,
  setState: async (_: string, v: unknown) => { if (mem.down) throw new Error('database is down'); mem.seen = v },
  change: async (_: string, fn: (w: World) => Patch) => { if (mem.down) throw new Error('database is down'); const p = fn(mem.w as World); mem.w = applyPatch(mem.w as World, p); return p },
}))
vi.mock('@/lib/server/worker', () => ({ processQueue: async () => 0 }))
vi.mock('next/server', () => ({ after: (f: () => unknown) => { void f() } }))
const world = () => mem.w as World
beforeEach(() => { mem.w = emptyWorld('live'); mem.down = false; mem.seen = null })
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); vi.restoreAllMocks() })
const TEXT = 'ফুলগাজীতে ৬ জন ছাদে আটকা, ২টা বাচ্চা আছে, 01712345678 এ ফোন দিন'
const now = () => new Date().toISOString()

describe('Gemini fails', () => {
  const load = async () => { vi.resetModules(); vi.stubEnv('GEMINI_API_KEY', 'test-value'); vi.spyOn(console, 'warn').mockImplementation(() => {}); return (await import('@/lib/server/gemini')).readWithGemini }
  const rep = (t = TEXT) => blankReport({ mode: 'live', channel: 'call', raw_text: t, created_at: now(), received_at: now() })
  const answer = (t: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: t }] } }] }))
  /** What matters: with or without Gemini the family must reach the map. */
  const onMap = (r: Report, reads: Awaited<ReturnType<Awaited<ReturnType<typeof load>>>>) => { let w = applyPatch(emptyWorld('live'), { reports: [r] }); w = applyPatch(w, analyse(w, [r.id], now(), reads)); return { inc: w.incidents[0], rep: w.reports[0] } }

  it.each([
    ['is down', async () => new Response('busy', { status: 503 })],
    ['is over its free limit', async () => new Response('limit', { status: 429 })],
    ['cannot be reached', async () => { throw new TypeError('fetch failed') }],
    ['takes too long', async () => { throw new DOMException('timed out', 'TimeoutError') }],
    ['answers with broken text', async () => answer('sorry, I cannot {{')],
    ['answers with nothing', async () => new Response('{}')],
  ])('when it %s, our own rules read the report and it still gets on the map', async (_, fetcher) => {
    vi.stubGlobal('fetch', vi.fn(fetcher)); const read = await load(), r = rep(), reads = await read([r], [])
    expect(reads).toEqual([])
    const { inc, rep: done } = onMap(r, reads)
    expect(done.read_by).toBe('rules'); expect(inc).toMatchObject({ people: 6, children: 2, union_id: 'fulgazi' })
  })
  it('without a key it is never called', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f); const read = await load(); vi.stubEnv('GEMINI_API_KEY', '')
    expect(await read([rep()], [])).toEqual([]); expect(f).not.toHaveBeenCalled()
  })
  it('after one failure it rests for a minute, so the next report does not wait', async () => {
    const f = vi.fn(async () => new Response('busy', { status: 503 })); vi.stubGlobal('fetch', f); const read = await load()
    await read([rep()], []); await read([rep()], []); expect(f).toHaveBeenCalledTimes(1)
    vi.useFakeTimers({ now: Date.now() + 61000, toFake: ['Date'] }); await read([rep()], []); expect(f).toHaveBeenCalledTimes(2)
  })
  it('in a rush of reports it is skipped', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f); const read = await load()
    expect(await read(Array.from({ length: 13 }, () => rep()), [])).toEqual([]); expect(f).not.toHaveBeenCalled()
  })
  it('impossible numbers and made-up kinds in its answer are not believed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer(JSON.stringify([{ n: 1, people: -5, water: 99, danger: 'send all boats', place: 'Atlantis' }, { n: 7, people: 400 }])))); const read = await load(), r = rep(), reads = await read([r], [])
    expect(reads).toHaveLength(1); expect(onMap(r, reads).inc).toMatchObject({ people: 6, union_id: 'fulgazi' }); expect(reads[0].details.danger).not.toBe('send all boats')
  })
  it('when Gemini says "other" but our rules hear a danger, the danger stays', async () => {
    const { merge } = await import('@/lib/server/gemini')
    expect(merge('কালিদহে ২ জন বৃদ্ধ একা আছেন, পানি বুক পর্যন্ত', { danger: 'other' }).danger).toBe('trapped')
    expect(merge('Please help us, water is rising fast', { danger: 'other' }).danger).toBe('trapped')
    expect(merge('kono sahajjo lagbe na, dhonnobad', { danger: 'other' }).danger).toBe('other')
  })
  it('names and phone numbers never leave for Gemini', async () => {
    const f = vi.fn(async (_url: string, _init: RequestInit) => answer('[]')); vi.stubGlobal('fetch', f); const read = await load()
    await read([rep('Rahima Begum bolchi, Fulgazi te 6 jon atka, 01712345678')], ['Rahima Begum'])
    const sent = String(f.mock.calls[0][1].body); expect(sent).toContain('atka'); expect(sent).not.toMatch(/Rahima|01712345678/)
  })
})

describe('SMS fails', () => {
  const post = async (b: unknown, key = 'right') => { vi.stubEnv('SMS_WEBHOOK_KEY', 'right'); const { POST } = await import('@/app/api/sms/route'); return POST(new Request('http://localhost/api/sms', { method: 'POST', headers: { 'x-resqnet-key': key }, body: typeof b === 'string' ? b : JSON.stringify(b) })) }
  const sms = { from: '+8801711111111', text: 'SOS FULGAZI 6P 2C ROOF' }
  it('a wrong key is refused and nothing is saved', async () => {
    expect((await post(sms, 'wrong')).status).toBe(401); expect(world().sms_messages).toHaveLength(0); expect(mem.seen).toBeNull()
  })
  it('when the server cannot save, the SMS phone is told, tries again, and the SMS counts once', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); mem.down = true
    expect((await post(sms)).status).toBe(500); expect(world().sms_messages).toHaveLength(0)
    mem.down = false
    expect((await post(sms)).status).toBe(200); expect((await post(sms)).status).toBe(200)
    expect(world().sms_messages).toHaveLength(1); expect(world().reports).toHaveLength(1)
  })
  it('when the SMS phone stops, an operator pastes the SMS, and a late copy from the phone is not counted again', async () => {
    mem.w = applyPatch(world(), act(world(), { type: 'paste_sms', sender: '01711111111', body: sms.text }, admin, now()))
    expect(world().sms_messages[0]).toMatchObject({ via: 'pasted', status: 'read' })
    await post(sms); expect(world().sms_messages).toHaveLength(1); expect(world().reports).toHaveLength(1)
  })
  it('an unreadable SMS is kept for a person, never dropped', async () => {
    await post({ from: '01700000002', text: 'SOS help koren bhai' }); expect(world().sms_messages[0].status).toBe('person')
  })
  it('a broken or empty message does not stop the next one', async () => {
    expect((await post('{oops')).status).toBe(400); expect(await (await post({ from: '01700000003' })).json()).toMatchObject({ ping: true })
    await post(sms); expect(world().reports).toHaveLength(1)
  })
  it('a wrong clock on the SMS phone cannot put an SOS in the future', async () => {
    await post({ ...sms, sentStamp: Date.now() + 9e8 }); expect(Date.parse(world().sms_messages[0].received_at)).toBeLessThanOrEqual(Date.now())
  })
})

describe('no internet', () => {
  /** A fresh import is what happens when the app is closed and opened again. The phone memory stays. */
  const phone = async () => {
    const box = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) })
    vi.resetModules(); return import('@/lib/store')
  }
  const offline = () => vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
  const server = () => { const got = new Map<string, Report>(); vi.stubGlobal('fetch', vi.fn(async (_: string, i: RequestInit) => { const rs = JSON.parse(String(i.body)).reports as Report[]; for (const r of rs) got.set(r.id, r); return Response.json({ ok: true, received: rs.map((r) => r.id), at: now() }) })); return got }
  const clear = async () => { const s = await phone(); for (const o of await s.outbox()) await s.dropOut(o.id) }
  beforeEach(clear)
  it('the SOS is saved with its number, and is not called received', async () => {
    offline(); const s = await phone(), o = await s.writeReport({ people: 6 }, 'live')
    expect(await s.sendNow()).toBe(0)
    const mine = await s.outbox(); expect(mine).toHaveLength(1); expect(mine[0].received_at).toBeNull(); expect(sosId(mine[0].id)).toBe(sosId(o.id))
  })
  it('it is still there after the app is closed, and goes by itself when the network returns', async () => {
    offline(); const id = (await (await phone()).writeReport({ people: 6 }, 'live')).id
    const got = server(), s = await phone()
    expect(await s.sendNow()).toBe(1); expect([...got.keys()]).toEqual([id]); expect((await s.outbox())[0].received_at).toBeTruthy()
    expect(await s.sendNow()).toBe(0); expect(got.size).toBe(1)
  })
  it('a server error does not lose it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: false }, { status: 500 }))); const s = await phone(); await s.writeReport({ people: 2 }, 'live')
    expect(await s.sendNow()).toBe(0); expect((await s.outbox())[0].received_at).toBeNull()
    server(); expect(await s.sendNow()).toBe(1)
  })
  it('45 reports carried by a boat all arrive, each once', async () => {
    offline(); const s = await phone(); for (let k = 0; k < 45; k++) await s.writeReport({ people: 1 + (k % 5) }, 'live')
    const got = server(); expect(await s.sendNow()).toBe(45); expect(got.size).toBe(45)
  })
})
