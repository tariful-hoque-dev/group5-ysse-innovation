/*
 * ResQNet offline helper. Pages and code are kept on the phone, so SOS, QR and tasks open with no signal.
 * Saving takes about 13 seconds on a phone line. If the line is cut before that, it goes on from the same place the next time there is internet:
 * the page asks for it ("save") each time it opens, comes back to the front or gets its line back. A page counts as saved only with all its parts.
 */
const V = 'resqnet-v5'
const PAGES = ['/', '/sos', '/my', '/carry', '/map', '/family', '/profile', '/alerts', '/register', '/check', '/team', '/drill', '/results', '/about', '/numbers', '/info', '/navigate', '/floods', '/volunteers', '/login', '/signup', '/reset', '/settings']
const FILES = ['/logo.webp', '/mark.webp', '/scene-map.svg', '/scene-lens.svg', '/icons/192.png', '/manifest.webmanifest', '/services.json']

/** Looks in the newest store first, then in what an older version of the app has left. */
const find = async (url) => (await (await caches.open(V)).match(url)) ?? (await caches.match(url))

async function keep(page, build) {
  const c = await caches.open(V), res = await fetch(page, { cache: 'no-cache' })
  if (!res.ok || res.redirected) throw new Error(page)
  const html = await res.text(), seen = new Set()
  // One part, from the phone if it is there. A name that does not exist on the server is no part of the page.
  const part = async (u) => {
    const mine = await c.match(u); if (mine) return mine
    const r = (await caches.match(u)) ?? (await fetch(u))
    if (r.status >= 500) throw new Error(u)
    if (!r.ok) return null
    await c.put(u, r.clone()); return r
  }
  // The map and other late parts are named only inside the scripts, so those are read too.
  const take = async (text) => {
    const next = [...new Set(text.match(/static\/[\w./-]+?\.(?:js|css|woff2)/g) || [])].map((x) => '/_next/' + x).filter((x) => !seen.has(x) && seen.add(x))
    await Promise.all(next.map(async (u) => {
      const r = await part(u); if (!r) return
      if (u.endsWith('.js')) await take(await r.text())
      if (u.endsWith('.css')) for (const m of (await r.text()).matchAll(/url\(([^)]+)\)/g)) { const f = new URL(m[1].replace(/["']/g, ''), new URL(u, location.origin)); if (f.origin === location.origin) await part(f.pathname) }
    }))
  }
  await take(html)
  // The page itself comes last: a saved page always has all its parts.
  const headers = new Headers(res.headers); headers.set('x-saved-build', build); headers.delete('content-encoding'); headers.delete('content-length')
  await c.put(page, new Response(html, { headers }))
}

let build = '', busy = null
const tell = async () => {
  let have = 0; for (const p of PAGES) if (await find(p)) have++
  for (const c of await self.clients.matchAll({ includeUncontrolled: true })) c.postMessage({ saved: have, of: PAGES.length })
  return have
}
/** Saves what is missing or older than the app that asked. One run at a time. */
const save = () => (busy ??= (async () => {
  const c = await caches.open(V), of = build
  await tell()
  await Promise.all(FILES.map(async (f) => { if (!(await c.match(f))) await c.add(f).catch(() => {}) }))
  let fresh = 0
  for (const p of PAGES) {
    if ((await c.match(p))?.headers.get('x-saved-build') === of) { fresh++; continue }
    try { await keep(p, of); fresh++; await tell() } catch { if (!navigator.onLine) break }
  }
  // The store of an older version is thrown away only when nothing in it is needed any more.
  if (fresh === PAGES.length) for (const k of await caches.keys()) if (k !== V) await caches.delete(k)
})().catch(() => {}).finally(() => { busy = null }))

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('message', (e) => { if (e.data?.save) { const other = build && build !== e.data.save; build = e.data.save; e.waitUntil(other && busy ? busy.then(save) : busy ? tell() : save()) } })

/** Shown for a page that is not on the phone yet. It never pretends to be another page. */
const missing = async () => new Response(`<!doctype html><html lang="bn"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ResQNet</title>
<style>body{margin:0 auto;max-width:480px;padding:40px 16px;font:17px/1.5 system-ui,sans-serif;color:#13241B}h1{font-size:21px;margin:0 0 6px}p{margin:0 0 20px;color:#52665B}a{display:flex;min-height:52px;align-items:center;justify-content:center;margin-top:12px;border:1px solid #C9D8CF;border-radius:8px;color:#014C2B;font-weight:700;text-decoration:none}a.r{background:#C62828;border-color:#C62828;color:#fff}</style>
<h1>এই পাতাটি এখনো ফোনে জমা হয়নি</h1><p>ইন্টারনেট এলে অ্যাপটি একবার খুলে রাখুন, তখন বাকি পাতাগুলো জমা হবে।<br>This page is not on your phone yet. Open the app once when there is internet.</p>
${(await find('/sos')) ? '<a class="r" href="/sos">SOS</a>' : ''}<a href="tel:999">৯৯৯ · Call 999</a><a href="/">হোম · Home</a></html>`, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } })

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (u.pathname.startsWith('/_next/static/') || FILES.includes(u.pathname)) {
    e.respondWith((async () => {
      const hit = await find(u.pathname); if (hit) return hit
      const r = await fetch(e.request); if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(V).then((c) => c.put(u.pathname, copy)).catch(() => {})) } return r
    })())
    return
  }
  if (e.request.mode === 'navigate') {
    // A very slow network must not leave a person looking at a white screen.
    e.respondWith((async () => {
      const saved = await find(u.pathname), net = fetch(e.request)
      if (!saved) return net.catch(missing)
      return Promise.race([net.catch(() => saved), new Promise((ok) => setTimeout(() => ok(saved), 3500))])
    })())
  }
})

/* Leaves a note in the phone's own store, so the question is also in the app's notification list. */
const noteAsked = () => new Promise((ok, no) => {
  const r = indexedDB.open('resqnet', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('outbox', { keyPath: 'id' }); r.result.createObjectStore('kv') }
  r.onerror = no
  r.onsuccess = () => { const tx = r.result.transaction('kv', 'readwrite'); tx.objectStore('kv').put(new Date().toISOString(), 'asked'); tx.oncomplete = () => { r.result.close(); ok() }; tx.onerror = no }
})
/* The server sends only a kind. These words say nothing about a person or a place, because a locked phone shows them to everybody. */
const SAY = {
  sos: ['কাছে নতুন SOS · New SOS nearby', 'কোথায়, দেখতে খুলুন। Open to see where.', '/team?tab=near'],
  task: ['আপনার জন্য একটি কাজ · A task for you', 'নিতে পারবেন কি না, জানান। Open and answer.', '/team?tab=task'],
  status: ['আপনার SOS-এর নতুন খবর · News about your SOS', 'কী হচ্ছে, দেখতে খুলুন। Open to see it.', '/my'],
  approved: ['আপনি অনুমোদিত স্বেচ্ছাসেবী · You are approved', 'এখন কাজে নামতে পারবেন। You can go on duty now.', '/team?tab=duty'],
}
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data.json() } catch { /* empty message */ }
  e.waitUntil((async () => {
    const x = SAY[d.kind]
    if (x) return self.registration.showNotification((d.mode === 'drill' ? 'মহড়া (Drill): ' : '') + x[0], { body: x[1], icon: '/icons/192.png', badge: '/icons/badge.png', tag: 'resqnet-' + d.kind, renotify: true, data: { to: x[2] } })
    await noteAsked().catch(() => {})
    await self.registration.showNotification('আপনি কি নিরাপদ? · Are you safe?', { body: 'এক চাপে জানান। Tap to answer.', icon: '/icons/192.png', badge: '/icons/badge.png', tag: 'resqnet-check', requireInteraction: true, data: { to: '/check' } })
    // The phone has it now, so the control room may say "delivered".
    if (d.ack) await fetch('/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ack: d.ack }) }).catch(() => {})
  })())
})
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(clients.openWindow(e.notification.data?.to || '/check')) })
