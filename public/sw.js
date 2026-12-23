/* ResQNet offline helper. Pages and code are kept on the phone, so SOS, QR and tasks open with no signal. */
const V = 'resqnet-v3'
const PAGES = ['/', '/sos', '/map', '/my', '/family', '/profile', '/alerts', '/carry', '/register', '/check', '/team', '/drill', '/results', '/about']
const FILES = ['/logo.webp', '/mark.webp', '/icons/192.png', '/manifest.webmanifest']

async function keep(page, given) {
  const c = await caches.open(V), res = given || (await fetch(page, { cache: 'no-cache' }))
  if (!res.ok || res.redirected) return
  const html = await res.clone().text(), seen = new Set()
  // The map and other late parts are named only inside the scripts, so those are read too.
  const take = async (text) => {
    const next = [...new Set(text.match(/static\/[\w./-]+?\.(?:js|css|woff2)/g) || [])].map((x) => '/_next/' + x).filter((x) => !seen.has(x) && seen.add(x))
    await Promise.all(next.map(async (u) => {
      let r = await c.match(u)
      if (!r) { r = await fetch(u); if (!r.ok) return; await c.put(u, r.clone()) }
      if (u.endsWith('.js')) await take(await r.text())
      if (u.endsWith('.css')) await fonts(c, u, await r.text())
    }))
  }
  await take(html)
  // The page itself comes last: a saved page always has all its parts.
  await c.put(page, res)
}
async function fonts(c, css, body) {
  const urls = [...body.matchAll(/url\(([^)]+)\)/g)].map((m) => new URL(m[1].replace(/["']/g, ''), new URL(css, location.origin)).href).filter((u) => u.startsWith(location.origin))
  await Promise.all(urls.map(async (u) => { if (!(await c.match(u))) { const r = await fetch(u); if (r.ok) await c.put(u, r) } }))
}
self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil((async () => {
    const c = await caches.open(V)
    await Promise.allSettled(FILES.map((f) => c.add(f)))
    for (const p of PAGES) await keep(p).catch(() => {})
  })())
})
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('message', (e) => { if (e.data === 'refresh') e.waitUntil(Promise.allSettled(PAGES.map(keep))) })

self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (u.pathname.startsWith('/_next/static/') || FILES.includes(u.pathname)) {
    e.respondWith((async () => {
      const c = await caches.open(V), hit = await c.match(e.request, { ignoreSearch: false })
      if (hit) return hit
      const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r
    })())
    return
  }
  if (e.request.mode === 'navigate') {
    // A very slow network must not leave a person looking at a white screen.
    e.respondWith((async () => {
      const c = await caches.open(V), saved = await c.match(u.pathname)
      const net = fetch(e.request)
      e.waitUntil(net.then((r) => r.ok && !r.redirected && PAGES.includes(u.pathname) && keep(u.pathname, r.clone())).catch(() => {}))
      if (!saved) return net.catch(async () => (await c.match('/')) ?? Response.error())
      const slow = new Promise((ok) => setTimeout(() => ok(saved), 3500))
      return Promise.race([net.catch(() => saved), slow])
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
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data.json() } catch { /* empty message */ }
  e.waitUntil((async () => {
    await noteAsked().catch(() => {})
    await self.registration.showNotification('আপনি কি নিরাপদ? · Are you safe?', { body: 'এক চাপে জানান। Tap to answer.', icon: '/icons/192.png', badge: '/icons/badge.png', tag: 'resqnet-check', requireInteraction: true })
    // The phone has it now, so the control room may say "delivered".
    if (d.ack) await fetch('/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ack: d.ack }) }).catch(() => {})
  })())
})
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(clients.openWindow('/check')) })
