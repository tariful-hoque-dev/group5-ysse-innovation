import type { NoGps, Spot } from '@/ui/place'

/** Good enough to stop looking at once. */
const EXACT_M = 60
/**
 * Asks twice at the same time: the GPS chip, which is exact but often gets nothing inside a house, and the network
 * (Wi-Fi and towers), which answers in a second or two. The best answer wins. A rough one waits a moment for a better one.
 * `early` hears every better answer on the way, so a map can move at once.
 * The browser's own clock starts only after the person has answered its question, so we keep a second one.
 */
export const askGps = (ms = 20000, wait = 20000, early?: (s: Spot) => void) => new Promise<Spot>((ok, no) => {
  const geo = typeof navigator === 'undefined' ? undefined : navigator.geolocation
  let best: Spot | null = null, near = false, rough = false, over = false, failed = 0, slow = false, watch: number | undefined, soon: ReturnType<typeof setTimeout> | undefined
  const close = () => { over = true; clearTimeout(clock); clearTimeout(soon); if (watch != null) geo?.clearWatch(watch) }
  const end = (why: NoGps) => { if (over) return; close(); if (best) ok(best); else no(Object.assign(new Error(why), { why: rough ? 'rough' : why })) }
  const clock = setTimeout(() => end('open'), ms + wait)
  if (!geo) return end('off')
  const take = (p: GeolocationPosition) => {
    if (over) return
    if (p.coords.accuracy > 5000) { rough = true; soon ??= setTimeout(() => end('rough'), Math.min(8000, ms / 2)); return }
    const x = { lat: p.coords.latitude, lng: p.coords.longitude, radius_m: Math.round(p.coords.accuracy) }
    if (!best || x.radius_m < best.radius_m) { best = x; early?.(x) }
    if (best.radius_m <= EXACT_M) end('off')
    else { if (!near) clearTimeout(soon); soon = near ? soon : setTimeout(() => end('off'), Math.min(5000, ms / 2)); near = true }
  }
  const fail = (e: GeolocationPositionError) => { if (over) return; if (e.code === 1) { best = null; return end('denied') } slow ||= e.code === 3; if (++failed >= 2) end(slow ? 'slow' : 'off') }
  let chip = false
  geo.getCurrentPosition(take, fail, { enableHighAccuracy: false, timeout: ms, maximumAge: 60000 })
  // A watch may report the same trouble again and again, so only its first failure counts.
  const id = geo.watchPosition(take, (e) => { if (!chip) { chip = true; fail(e) } }, { enableHighAccuracy: true, timeout: ms, maximumAge: 0 })
  if (over) geo.clearWatch(id); else watch = id
})
