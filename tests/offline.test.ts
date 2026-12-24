import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { beforeEach, describe, expect, it } from 'vitest'

// The real offline helper (public/sw.js) in a small stand-in for a browser. `line` is the internet, `version` is the app on the server.
const O = 'https://app.test', code = readFileSync('public/sw.js', 'utf8')
const V = code.match(/const V = '([^']+)'/)![1], ALL = (code.match(/const PAGES = \[([^\]]+)\]/)![1].match(/'/g) ?? []).length / 2
let stores: Map<string, Map<string, Response>>, on: Record<string, (e: unknown) => void>, line: (path: string) => boolean, version: string, told: { saved: number; of: number }[]
const key = (r: unknown) => new URL(typeof r === 'string' ? r : (r as Request).url, O).pathname
const open = async (n: string) => {
  const s = stores.get(n) ?? stores.set(n, new Map()).get(n)!
  return { match: async (r: unknown) => s.get(key(r))?.clone(), put: async (r: unknown, x: Response) => void s.set(key(r), x), add: async (r: string) => { const x = await fetch(r); if (!x.ok) throw new Error(); s.set(key(r), x) } }
}
const fetch = async (r: unknown) => {
  const p = key(r); if (!line(p)) throw new TypeError('Failed to fetch')
  if (p.endsWith('.js')) return new Response(p.includes('late') ? 'map' : `load("static/chunks/late-${version}.js")`)
  return new Response(p.includes('.') ? 'file' : `<script src="/_next/static/chunks/${p.slice(1) || 'home'}-${version}.js"></script>`)
}
const start = () => {
  on = {}
  const self = { addEventListener: (n: string, f: (e: unknown) => void) => { on[n] = f }, skipWaiting: () => {}, clients: { claim: async () => {}, matchAll: async () => [{ postMessage: (m: { saved: number; of: number }) => told.push(m) }] } }
  const caches = { open, match: async (r: unknown) => { for (const s of stores.values()) { const x = s.get(key(r)); if (x) return x.clone() } }, keys: async () => [...stores.keys()], delete: async (k: string) => stores.delete(k) }
  runInNewContext(code, { self, caches, fetch, location: { origin: O }, navigator: { onLine: true }, URL, Response, Headers, Error, Set, Promise, setTimeout, clients: self.clients })
}
const ask = async (build: string) => { let p: Promise<unknown> = Promise.resolve(); on.message({ data: { save: build }, waitUntil: (x: Promise<unknown>) => { p = x } }); await p }
const visit = async (path: string) => { let p!: Promise<Response>; on.fetch({ request: { url: O + path, method: 'GET', mode: 'navigate' }, respondWith: (x: Promise<Response>) => { p = x }, waitUntil: () => {} }); return (await p).text() }
beforeEach(() => { stores = new Map(); told = []; version = 'a'; line = () => true; start() })

describe('BUG-31: the app opens in airplane mode', () => {
  it('goes on where a cut line has stopped the saving', async () => {
    let left = 5; line = () => left-- > 0
    await ask('a'); expect(told.at(-1)!.saved).toBeLessThan(ALL)
    line = () => true; await ask('a'); expect(told.at(-1)).toEqual({ saved: ALL, of: ALL })
    line = () => false; expect(await visit('/sos?mode=drill')).toContain('sos-a.js'); expect(await visit('/map')).toContain('map-a.js')
  })
  it('never shows the home page in place of a page that is not saved', async () => {
    line = (p) => p === '/' || p.includes('home') || p.includes('late'); await ask('a')
    line = () => false; const t = await visit('/sos')
    expect(t).not.toContain('home-a.js'); expect(t).toContain('This page is not on your phone yet'); expect(t).toContain('tel:999')
  })
  it('counts a page only when all its parts are on the phone', async () => {
    line = (p) => !p.includes('late'); await ask('a'); expect(told.at(-1)!.saved).toBe(0)
  })
  it('keeps the old version until the new one is complete', async () => {
    await ask('a'); stores = new Map([['resqnet-v3', stores.get(V)!]]); version = 'b'; start()
    line = (p) => p !== '/map'; await ask('b'); expect([...stores.keys()]).toContain('resqnet-v3')
    line = () => false; expect(await visit('/map')).toContain('map-a.js'); expect(await visit('/sos')).toContain('sos-b.js')
    line = () => true; await ask('b'); expect([...stores.keys()]).toEqual([V]); expect(told.at(-1)!.saved).toBe(ALL)
  })
})
