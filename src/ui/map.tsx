'use client'
import { useEffect, useRef, useState } from 'react'
import type * as LT from 'leaflet'
import { UNIONS } from '@/core/geo'
import type { LatLng } from '@/core/types'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'
import { groupPin } from './pins'
import { Sketch } from './sketch'

type River = { n: string; b: string; k: 'r' | 'c'; p: [number, number][] }
// Asked for as soon as this file is read, side by side, so nothing waits for anything else.
export const leaflet = () => import('leaflet'), rivers = () => import('@/data/rivers.json'), roads = () => import('@/core/roads')
if (typeof window !== 'undefined') for (const f of [leaflet, rivers, roads]) f().catch(() => {})
export type Pin = LatLng & { id: string; kind: 'incident' | 'team' | 'shelter' | 'block' | 'river' | 'me'; html: string; label: string; radius?: number; tone?: string; selected?: boolean; onClick?: () => void; onDrag?: (p: LatLng, zoom: number) => void }
export type Line = { id: string; pts: [number, number][]; tone: 'plan' | 'active' }

type Inside = { _animatingZoom?: boolean; _animateZoom?: () => void; _onZoomTransitionEnd?: () => void; _moveStart?: () => unknown; _redraw?: () => void; _ctx?: unknown }
/** Leaflet still finishes a zoom or a drawing after its map is gone, for example when somebody leaves the page in the middle of it. These two stop that. */
export const safeCanvas = (r: LT.Renderer) => { const x = r as unknown as Inside, draw = x._redraw; x._redraw = function (this: Inside) { if (this._ctx) draw?.call(this) }; return r }
export const takeDown = (m: LT.Map) => { const x = m as unknown as Inside; m.stop(); x._animatingZoom = false; m.remove(); x._moveStart = () => x; x._animateZoom = x._onZoomTransitionEnd = () => {} }

const inFeni = (p: LatLng) => p.lat > 22.7 && p.lat < 23.35 && p.lng > 91.15 && p.lng < 91.65
/** Our own drawing of Feni. It is part of the app, so the map is there with no internet. Outside Feni it has the borders of the districts, and the street map comes by itself. */
export default function FeniMap({ pins, lines = [], shade, focus, onPick, className = '', street: over, still = false, group = false, fit, near, free = false, calm = false, country = false }: {
  pins: Pin[]; lines?: Line[]; shade?: Record<string, string>; focus?: LatLng | null; onPick?: (p: LatLng, zoom: number) => void; className?: string; street?: boolean; still?: boolean; group?: boolean; fit?: [number, number][] | null
  /** How close `focus` goes. */ near?: number; /** May show a place outside Feni. */ free?: boolean; /** Opens with the whole country. */ country?: boolean; /** Inside a long page: the zoom buttons work, and a finger on the map scrolls the page. */ calm?: boolean
}) {
  const box = useRef<HTMLDivElement>(null), L = useRef<typeof LT | null>(null), map = useRef<LT.Map | null>(null)
  const layer = useRef<LT.LayerGroup | null>(null), areas = useRef(new Map<string, LT.Polygon>()), names = useRef(new Map<string, LT.Tooltip>()), tiles = useRef<LT.TileLayer | null>(null)
  const pick = useRef(onPick), [ready, setReady] = useState(false), [own, setStreet] = useState(false), [beyond, setBeyond] = useState(false), street = (over ?? own) || beyond
  const { lang, t, n } = useLang(), [zoom, setZoom] = useState(0)
  useEffect(() => { pick.current = onPick }, [onPick])
  useEffect(() => {
    let dead = false
    void leaflet().then((mod) => {
      const l = (mod as unknown as { default?: typeof LT }).default ?? mod
      if (dead || !box.current || map.current) return
      L.current = l
      const m = l.map(box.current, { preferCanvas: true, renderer: safeCanvas(l.canvas()), zoomControl: false, minZoom: free ? 6 : 9, ...(still ? { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false } : calm ? { dragging: false, scrollWheelZoom: false, touchZoom: false } : {}), zoomSnap: 0.25, maxZoom: 18, maxBounds: free ? [[19.2, 86.6], [28, 94.1]] : [[22.45, 90.9], [23.6, 91.95]] })
      map.current = m
      if (!still) l.control.zoom({ position: 'bottomright' }).addTo(m)
      m.attributionControl.setPrefix(false).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Unions: BBS/OCHA')
      if (country) m.fitBounds([[20.7, 88.1], [26.6, 92.6]]); else m.fitBounds([[22.76, 91.28], [23.27, 91.54]])
      const land = m.createPane('land'); land.style.zIndex = '210'
      const paint = safeCanvas(l.canvas({ pane: 'land', padding: 0.4 }))
      for (const u of UNIONS) areas.current.set(u.id, l.polygon(u.poly, { renderer: paint, pane: 'land', color: '#b4bfcb', weight: 1, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(m))
      // The unions and the markers come first. Rivers and roads are drawn a moment later, so a slow phone shows the map sooner.
      void Promise.all([rivers(), roads()]).then(([r, road]) => setTimeout(() => {
        if (dead) return
        for (const x of r.default as unknown as River[]) l.polyline(x.p, { renderer: paint, pane: 'land', color: '#85bfe0', weight: x.k === 'r' ? 4 : 1.2, opacity: x.k === 'r' ? 1 : 0.7, interactive: false }).addTo(m)
        for (const e of road.EDGES) l.polyline(e.pts, { renderer: paint, pane: 'land', color: e.cls < 2 ? '#98a4b1' : '#d0d7df', weight: e.cls === 0 ? 3 : e.cls < 3 ? 1.8 : 0.9, interactive: false }).addTo(m)
      }, 30)).catch(() => { /* offline before the first full visit: the unions are still there */ })
      for (const u of UNIONS) names.current.set(u.id, l.tooltip({ permanent: true, direction: 'center', className: 'union-name', interactive: false }).setLatLng([u.lat, u.lng]))
      const label = () => { const show = m.getZoom() >= 11; for (const n of names.current.values()) { if (show) n.addTo(m); else n.remove() } }
      m.on('zoomend', label); m.on('zoomend', () => setZoom(m.getZoom())); label(); setZoom(m.getZoom())
      m.on('click', (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }, m.getZoom()))
      // Outside Feni: the borders of all districts, fetched only when somebody looks there.
      let asked = false
      const far = () => {
        const c = m.getCenter(), out = !inFeni(c); setBeyond(out && m.getZoom() >= 9.5)
        if (asked || !free || (!out && m.getZoom() >= 9)) return
        asked = true
        void import('@/core/districts').then((x) => {
          if (dead) return
          for (const d of x.DISTRICTS) if (d.id !== x.HOME) for (const s of x.shapeOf(d)) l.polyline(s, { renderer: paint, pane: 'land', color: '#7d8b99', weight: 1, interactive: false }).addTo(m)
          const tags = x.DISTRICTS.map((d) => l.tooltip({ permanent: true, direction: 'center', className: 'union-name', interactive: false }).setLatLng(d.at).setContent(lang === 'bn' ? d.bn : d.en)), put = () => { const z = m.getZoom(); for (const g of tags) if (z >= 7.5 && z < 9.5) g.addTo(m); else g.remove() }
          m.on('zoomend', put); put()
        }).catch(() => { asked = false })
      }
      m.on('moveend', far); far()
      layer.current = l.layerGroup().addTo(m)
      const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(box.current)
      m.on('unload', () => ro.disconnect())
      setReady(true)
    })
    const a = areas.current, nm = names.current
    return () => { dead = true; if (map.current) takeDown(map.current); map.current = null; a.clear(); nm.clear() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { for (const u of UNIONS) names.current.get(u.id)?.setContent(lang === 'bn' ? u.bn : u.en) }, [lang, ready])
  useEffect(() => { for (const u of UNIONS) areas.current.get(u.id)?.setStyle({ fillColor: shade?.[u.id] ?? '#fff', fillOpacity: street ? (shade?.[u.id] ? 0.45 : 0) : 1 }) }, [shade, street, ready])
  useEffect(() => {
    if (!ready || !map.current || !L.current) return
    if (street) tiles.current = L.current.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(map.current)
    return () => { tiles.current?.remove(); tiles.current = null }
  }, [street, ready])
  useEffect(() => {
    const l = L.current, g = layer.current
    if (!ready || !l || !g) return
    g.clearLayers()
    for (const x of lines) {
      l.polyline(x.pts, { color: '#fff', weight: 8, opacity: 0.9, interactive: false }).addTo(g)
      l.polyline(x.pts, { color: x.tone === 'active' ? '#25865a' : '#014c2b', weight: 4.5, dashArray: x.tone === 'plan' ? '2 9' : undefined, lineCap: 'round', interactive: false }).addTo(g)
    }
    // Cases that would cover each other become one marker with a number. Zooming in takes them apart.
    const hidden = new Set<string>(), m = map.current
    if (group && m && m.getZoom() < 14) {
      const spots: { x: number; y: number; list: Pin[] }[] = []
      for (const p of pins) {
        if (p.kind !== 'incident' || p.selected) continue
        const q = m.project([p.lat, p.lng]), near = spots.find((s) => Math.hypot(s.x - q.x, s.y - q.y) < 44)
        if (near) near.list.push(p); else spots.push({ x: q.x, y: q.y, list: [p] })
      }
      for (const s of spots) {
        if (s.list.length < 3) continue
        for (const p of s.list) hidden.add(p.id)
        const at: [number, number] = [s.list.reduce((a, p) => a + p.lat, 0) / s.list.length, s.list.reduce((a, p) => a + p.lng, 0) / s.list.length], tone = s.list.find((p) => p.tone === '#d93636')?.tone ?? '#014c2b', name = t(`${n(s.list.length)}টি ঘটনা, চাপ দিলে আলাদা হবে`, `${s.list.length} cases, press to see each one`)
        l.marker(at, { icon: l.divIcon({ html: groupPin(n(s.list.length), tone), iconSize: [0, 0] }), title: name, alt: name, zIndexOffset: 400, keyboard: true }).addTo(g).on('click', () => m.setView(at, Math.min(18, m.getZoom() + 2)))
      }
    }
    for (const p of pins) {
      if (hidden.has(p.id)) continue
      if (p.radius && p.radius > 90) l.circle([p.lat, p.lng], { radius: p.radius, color: p.tone ?? '#014c2b', weight: p.selected ? 2.5 : 1.2, dashArray: '5 5', fillColor: p.tone ?? '#014c2b', fillOpacity: p.selected ? 0.12 : 0.04, interactive: false }).addTo(g)
      const mk = l.marker([p.lat, p.lng], { icon: l.divIcon({ html: p.html, iconSize: [0, 0] }), title: p.label, alt: p.label, zIndexOffset: p.selected ? 1000 : p.kind === 'incident' ? 300 : 0, keyboard: !!p.onClick, draggable: !!p.onDrag, autoPan: !!p.onDrag }).addTo(g)
      const moved = p.onDrag; if (moved) mk.on('dragend', () => { const q = mk.getLatLng(); moved({ lat: q.lat, lng: q.lng }, map.current?.getZoom() ?? 0) })
      if (p.onClick) mk.on('click', p.onClick)
    }
  }, [pins, lines, ready, group, zoom, n, t])
  useEffect(() => { if (ready && fit && fit.length > 1) map.current?.fitBounds(fit, { paddingTopLeft: [40, 90], paddingBottomRight: [40, matchMedia('(min-width: 768px)').matches ? 60 : 300], maxZoom: 15, animate: false }) }, [fit, ready])
  useEffect(() => { if (ready && focus) map.current?.setView([focus.lat, focus.lng], Math.max(map.current.getZoom(), near ?? (still ? 14 : 13)), { animate: !matchMedia('(prefers-reduced-motion: reduce)').matches }) }, [focus, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`relative isolate ${street ? 'paper' : ''} ${className}`}>
      <div ref={box} className="absolute inset-0" />
      {!ready && !still && <div className="absolute inset-0 bg-[#dfe5ec]"><Sketch /></div>}
      {over === undefined && !still && <div className="absolute top-3 right-3 z-[500]"><button type="button" className="btn btn-small shadow-1" aria-pressed={street} onClick={() => setStreet(!street)}><Icon name="layers" size={18} />{street ? t('সহজ ম্যাপ', 'Simple map') : t('রাস্তার ম্যাপ', 'Street map')}</button></div>}
    </div>
  )
}
