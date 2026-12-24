import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFamily } from '@/core/citizen'
import { askGps } from '@/lib/gps'
import { chromeLink, inApp } from '@/lib/inapp'

type Ok = (p: unknown) => void
type No = (e: { code: number }) => void
const at = (accuracy: number, latitude = 23.1) => ({ coords: { latitude, longitude: 91.4, accuracy } })
/** A made-up phone: `net` is what Wi-Fi and towers do, `chip` is what the GPS chip does. */
function phone(net: (ok: Ok, no: No) => void, chip: (ok: Ok, no: No) => void) {
  const clearWatch = vi.fn()
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: net, watchPosition: (ok: Ok, no: No) => { chip(ok, no); return 7 }, clearWatch } })
  return clearWatch
}
const late = (ms: number, f: () => void) => void setTimeout(f, ms)
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('finding the place of a phone', () => {
  it('uses the network inside a house, where the GPS chip gets nothing', async () => {
    vi.useFakeTimers(); const clear = phone((ok) => late(1500, () => ok(at(80))), (_, no) => late(20000, () => no({ code: 3 })))
    const p = askGps(); await vi.advanceTimersByTimeAsync(1500 + 5000)
    expect((await p).radius_m).toBe(80); expect(clear).toHaveBeenCalledWith(7)
  })
  it('prefers the exact chip when it answers a moment later', async () => {
    vi.useFakeTimers(); phone((ok) => late(1000, () => ok(at(900, 23.0))), (ok) => late(3000, () => ok(at(12, 23.1))))
    const seen: number[] = [], p = askGps(20000, 20000, (x) => seen.push(x.radius_m)); await vi.advanceTimersByTimeAsync(1000); expect(seen).toEqual([900]); await vi.advanceTimersByTimeAsync(2000); expect(seen).toEqual([900, 12]); expect(await p).toMatchObject({ radius_m: 12, lat: 23.1 })
  })
  it('answers at once when the first answer is exact', async () => { phone((ok) => ok(at(20)), () => {}); expect((await askGps()).radius_m).toBe(20) })
  it('says why when nothing works', async () => {
    phone((_, no) => no({ code: 1 }), () => {}); await expect(askGps()).rejects.toMatchObject({ why: 'denied' })
    phone((_, no) => no({ code: 3 }), (_, no) => { no({ code: 3 }); no({ code: 3 }) }); await expect(askGps()).rejects.toMatchObject({ why: 'slow' })
    phone((_, no) => no({ code: 2 }), (_, no) => no({ code: 2 })); await expect(askGps()).rejects.toMatchObject({ why: 'off' })
    vi.stubGlobal('navigator', {}); await expect(askGps()).rejects.toMatchObject({ why: 'off' })
  })
  it('one part failing does not stop the other, and one failure repeated is still one', async () => {
    vi.useFakeTimers(); phone((ok) => late(4000, () => ok(at(50))), (_, no) => { late(100, () => no({ code: 2 })); late(200, () => no({ code: 2 })); late(300, () => no({ code: 2 })) })
    const p = askGps(); await vi.advanceTimersByTimeAsync(4000); expect((await p).radius_m).toBe(50)
  })
  it('a very rough area is not used, and a question nobody answers ends', async () => {
    vi.useFakeTimers(); phone((ok) => late(500, () => ok(at(9000))), () => {}); const a = expect(askGps()).rejects.toMatchObject({ why: 'rough' }); await vi.advanceTimersByTimeAsync(9000); await a
    phone(() => {}, () => {}); const b = expect(askGps()).rejects.toMatchObject({ why: 'open' }); await vi.advanceTimersByTimeAsync(40000); await b
  })
})
describe('the small browser inside other apps', () => {
  const MSG = 'Mozilla/5.0 (Linux; Android 13; SM-A135F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/480.0;]'
  it('is recognised, and real browsers are left alone', () => {
    expect(inApp(MSG)).toEqual({ name: 'Messenger', android: true })
    expect(inApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/22B83 [FBAN/MessengerForiOS;FBAV/480.0]')).toEqual({ name: 'Messenger', android: false })
    expect(inApp('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')).toBeNull()
    expect(inApp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBeNull()
  })
  it('takes the registered family along to Chrome, and keeps its key out of the part a server could see', () => {
    const home = { mode: 'live' as const, code: 'RQ59142', token: 'abcdefghijklmnop1234', people: 4, union_id: 'feni-municipality', name: 'আয়েশা #1; x', lat: null, lng: null }
    const link = chromeLink({ host: 'resqnet-bd.vercel.app', pathname: '/register', search: '' }, home), cut = link.lastIndexOf('#Intent;'), data = new URL(link.slice(0, cut).replace('intent:', 'https:'))
    expect(data.pathname).toBe('/family'); expect(readFamily(data.hash.slice(1))).toMatchObject({ code: 'RQ59142', token: home.token, people: 4, name: home.name })
    expect(link.slice(cut)).not.toContain(home.token)
    expect(chromeLink({ host: 'x.app', pathname: '/sos', search: '?mode=drill' })).toMatch(/^intent:\/\/x\.app\/sos\?mode=drill#Intent;scheme=https;/)
  })
})
