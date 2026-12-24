'use client'
import { useEffect, useRef, useState } from 'react'
import type * as LT from 'leaflet'
import { DISTRICTS, divisionLines, shapeOf } from '@/core/districts'
import type { LatLng } from '@/core/types'
import { useLang } from '@/lib/lang'
import { useOnline } from '../kit'
import { leaflet, safeCanvas, takeDown } from '../map'
import { nameTag } from '../pins'

export type Mark = LatLng & { id: string; html: string; label: string; onClick?: () => void; /** Marks of a group that stand too close become one mark with a number. */ group?: boolean; z?: number }
export type Zone = LatLng & { id: string; r: number; color: string; fill: string; dash?: boolean; label: string; onClick?: () => void }
/** A dark line over a white one stays readable on a street map. `known` is false for a straight line that is no road. */
export type Path = { pts: [number, number][]; known: boolean }
/** The newest satellite picture of water, made by NASA from three days. Nobody has checked it on the ground. */
export const SATELLITE = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Combined_Flood_3-Day/default/default/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png'

/** A street map of all Bangladesh with marks, areas and one way on it. With no internet the borders and names of the districts are still there. */
export default function LiteMap({ marks = [], zones = [], path, focus, fit, satellite = false, shade, onPick, still = false, page = false, label, className = '' }: {
  marks?: Mark[]; zones?: Zone[]; path?: Path | null; focus?: (LatLng & { zoom?: number }) | null; fit?: [number, number][] | null; satellite?: boolean; /** A colour for each district. */ shade?: Record<string, string>; onPick?: (p: LatLng) => void
  still?: boolean; /** Inside a long page: a finger on the map scrolls the page, and the buttons zoom. */ page?: boolean; label: string; className?: string
}) {
  const { t, n, lang } = useLang(), online = useOnline(), box = useRef<HTMLDivElement>(null), map = useRef<LT.Map | null>(null), L = useRef<typeof LT | null>(null), top = useRef<LT.LayerGroup | null>(null), under = useRef<LT.LayerGroup | null>(null), names = useRef<LT.LayerGroup | null>(null)
  const [ready, setReady] = useState(false), [fail, setFail] = useState(false), [turn, setTurn] = useState(0), [view, setView] = useState(0), pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])
  useEffect(() => {
    let dead = false
    leaflet().then((mod) => {
      const l = (mod as unknown as { default?: typeof LT }).default ?? mod
      if (dead || !box.current || map.current) return
      L.current = l
      const m = l.map(box.current, { preferCanvas: true, renderer: safeCanvas(l.canvas({ padding: 0.3 })), zoomControl: false, minZoom: 6, maxZoom: 18, zoomSnap: 0.5, maxBounds: [[17.5, 84.5], [29.5, 96.5]], ...(still ? { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false } : page ? { scrollWheelZoom: false, dragging: !matchMedia('(pointer: coarse)').matches } : {}) })
      map.current = m; m.setView([23.75, 90.35], box.current.clientHeight < 420 ? 6 : 6.5)
      if (!still) l.control.zoom({ position: 'bottomright', zoomInTitle: t('কাছে', 'Closer'), zoomOutTitle: t('দূরে', 'Farther') }).addTo(m)
      m.attributionControl.setPrefix(false).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>')
      // Our own borders lie under the street map. They are part of the app, so without internet the map is not an empty grey box.
      const land = m.createPane('land'); land.style.zIndex = '150'
      const paint = safeCanvas(l.canvas({ pane: 'land', padding: 0.4 }))
      for (const d of DISTRICTS) l.polygon(shapeOf(d), { renderer: paint, pane: 'land', color: '#9aa8b6', weight: 0.8, fillColor: '#fff', fillOpacity: 1, interactive: false, smoothFactor: 0.8 }).addTo(m)
      l.polyline(divisionLines(), { renderer: paint, pane: 'land', color: '#5b6d7f', weight: 1.4, interactive: false, smoothFactor: 0.8 }).addTo(m)
      names.current = l.layerGroup().addTo(m); under.current = l.layerGroup().addTo(m); top.current = l.layerGroup().addTo(m)
      m.on('click', (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng })).on('moveend', () => setView((x) => x + 1))
      const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(box.current); m.on('unload', () => ro.disconnect())
      setReady(true)
    }).catch(() => { if (!dead) setFail(true) })
    return () => { dead = true; if (map.current) takeDown(map.current); map.current = null; setReady(false) }
  }, [turn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const l = L.current, m = map.current; if (!ready || !l || !m) return
    const x = l.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, className: 'soft-tiles' }).addTo(m)
    return () => { x.remove() }
  }, [ready, online])
  useEffect(() => {
    const l = L.current, m = map.current; if (!ready || !l || !m || !satellite) return
    const x = l.tileLayer(SATELLITE, { maxNativeZoom: 9, maxZoom: 18, opacity: 0.6, attribution: 'NASA GIBS / LANCE' }).addTo(m)
    return () => { x.remove() }
  }, [ready, satellite])
  useEffect(() => {
    const l = L.current, m = map.current; if (!ready || !l || !m || !shade) return
    const g = l.layerGroup().addTo(m), paint = safeCanvas(l.canvas({ padding: 0.4 }))
    for (const d of DISTRICTS) if (shade[d.id]) l.polygon(shapeOf(d), { renderer: paint, color: '#5b6d7f', weight: 0.8, fillColor: shade[d.id], fillOpacity: 0.55, interactive: false, smoothFactor: 0.8 }).addTo(g)
    return () => { g.remove() }
  }, [ready, shade])
  useEffect(() => {
    const l = L.current, g = names.current; if (!ready || !l || !g) return
    g.clearLayers()
    if (!online) for (const d of DISTRICTS) l.marker(d.at, { icon: l.divIcon({ html: nameTag(lang === 'bn' ? d.bn : d.en, 'district'), iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: -900 }).addTo(g)
  }, [ready, online, lang])
  useEffect(() => {
    const l = L.current, g = under.current; if (!ready || !l || !g) return
    g.clearLayers()
    for (const z of zones) { const c = l.circle([z.lat, z.lng], { radius: z.r, color: z.color, weight: 2, dashArray: z.dash ? '5 6' : undefined, fillColor: z.fill, fillOpacity: 0.32, interactive: !!z.onClick, bubblingMouseEvents: false }).addTo(g); if (z.onClick) c.on('click', z.onClick) }
    if (path) { l.polyline(path.pts, { color: '#fff', weight: 9, opacity: 0.95, interactive: false }).addTo(g); l.polyline(path.pts, { color: '#014c2b', weight: 5, dashArray: path.known ? undefined : '3 10', lineCap: 'round', interactive: false }).addTo(g) }
  }, [ready, zones, path])
  useEffect(() => {
    const l = L.current, m = map.current, g = top.current; if (!ready || !l || !m || !g) return
    g.clearLayers()
    const near = m.getBounds().pad(0.15), zoom = m.getZoom(), put = (at: [number, number], html: string, name: string, click?: () => void, z = 0) => { const k = l.marker(at, { icon: l.divIcon({ html, iconSize: [0, 0] }), title: name, alt: name, keyboard: !!click, interactive: !!click, zIndexOffset: z }).addTo(g); if (click) k.on('click', click) }
    const cells = new Map<string, Mark[]>()
    for (const x of marks) {
      if (!near.contains([x.lat, x.lng])) continue
      if (!x.group || zoom >= 16) { put([x.lat, x.lng], x.html, x.label, x.onClick, x.z ?? 0); continue }
      const p = m.project([x.lat, x.lng]), k = `${Math.floor(p.x / 62)}:${Math.floor(p.y / 62)}`, c = cells.get(k)
      if (c) c.push(x); else cells.set(k, [x])
    }
    for (const c of cells.values()) {
      if (c.length < 3) { for (const x of c) put([x.lat, x.lng], x.html, x.label, x.onClick, x.z ?? 0); continue }
      const at: [number, number] = [c.reduce((s, x) => s + x.lat, 0) / c.length, c.reduce((s, x) => s + x.lng, 0) / c.length]
      put(at, placesPin(n(c.length)), t(`${n(c.length)}টি জায়গা, চাপ দিলে আলাদা হবে`, `${c.length} places, press to see each one`), () => m.setView(at, Math.min(16, zoom + 2)), -100)
    }
  }, [ready, marks, view, n, t])
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => { if (ready && focus) map.current?.setView([focus.lat, focus.lng], focus.zoom ?? Math.max(map.current.getZoom(), 13), { animate: !calm() }) }, [ready, focus])
  useEffect(() => { if (ready && fit && fit.length > 1) map.current?.fitBounds(fit, { padding: [36, 36], maxZoom: 15, animate: false }) }, [ready, fit])
  return (
    <div className={`relative isolate overflow-hidden bg-[#dfe5ec] ${className}`}>
      <div ref={box} className="absolute inset-0" role="region" aria-label={label} />
      {!ready && <div className="absolute inset-0 grid place-items-center">{fail ? <p role="alert" className="card max-w-[320px] px-4 py-3">{t('ম্যাপ আনা যায়নি।', 'The map could not be opened.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={() => { setFail(false); setTurn((x) => x + 1) }}>{t('আবার চেষ্টা', 'Try again')}</button></p> : <p role="status" className="rounded-full bg-white px-4 py-2 text-[15px] font-medium shadow-1">{t('ম্যাপ আসছে…', 'The map is opening…')}</p>}</div>}
    </div>
  )
}
/** Several places close together. White, so it is not mistaken for people in danger. */
const placesPin = (count: string) => `<div style="position:absolute;transform:translate(-50%,-50%);min-width:32px;height:32px;padding:0 7px;border-radius:16px;display:grid;place-items:center;background:#fff;color:#014c2b;border:2px solid #014c2b;box-shadow:0 1px 4px #18243340;font-weight:700;font-size:14px;line-height:1">${count}</div>`
