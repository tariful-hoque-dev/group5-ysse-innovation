'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type * as LT from 'leaflet'
import { boxOf, district, districtAt, districtOf, DISTRICTS, DIVISIONS, divisionLines, findDistricts, HOME, outline, shapeOf, type District } from '@/core/districts'
import { unionById } from '@/core/geo'
import { FFWC, FLOODS } from '@/data/floods'
import { HOSPITALS } from '@/data/hospitals'
import { useAgo, useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { leaflet, safeCanvas, takeDown } from '../map'
import { dotPin, nameTag, placePin, roundPin, sosPin, squarePin } from '../pins'
import { useAlerts } from './alerts'
import { Finder } from './finder'
import { FIRST_ON, KIND, Layers, RISK_TONE, stepOf, type On } from './layers'
import { Panel, type Own } from './panel'

/** From this zoom on single places are shown, below it only one number for a district. */
const NEAR = 9, NAMES = 7.9
const middle = (list: readonly District[]): [number, number] => { const a = list.reduce((s, d) => s + d.area, 0); return [list.reduce((s, d) => s + d.at[0] * d.area, 0) / a, list.reduce((s, d) => s + d.at[1] * d.area, 0) / a] }

/**
 * All 64 districts and 8 divisions with their official borders. Every district can be tapped, searched and filtered.
 * Risk, history, alerts and our own cases are separate layers, because a risk is not a flood and an unchecked report is not a confirmed one.
 */
export default function CountryMap({ own, staff = false, onHome, onCase, className = '' }: { own: Own; staff?: boolean; onHome?: () => void; onCase?: (id: string) => void; className?: string }) {
  const { t, n, lang } = useLang(), ago = useAgo(), bn = lang === 'bn', alerts = useAlerts()
  const box = useRef<HTMLDivElement>(null), map = useRef<LT.Map | null>(null), L = useRef<typeof LT | null>(null)
  const land = useRef(new Map<string, LT.Polygon>()), ring = useRef<LT.Polygon | null>(null), names = useRef<LT.LayerGroup | null>(null), marks = useRef<LT.LayerGroup | null>(null), areas = useRef<LT.LayerGroup | null>(null)
  const [ready, setReady] = useState(false), [fail, setFail] = useState(false), [turn, setTurn] = useState(0), [zoom, setZoom] = useState(6), [sel, setSel] = useState<string | null>(null), [text, setText] = useState(''), [div, setDiv] = useState<string | null>(null), [on, setOn] = useState<On>({ ...FIRST_ON, help: staff }), [street, setStreet] = useState(false), [sheet, setSheet] = useState(false)
  const found = useMemo(() => findDistricts(text, div), [text, div]), pick = district(sel), known = own.known

  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  /** Brings districts into the part of the map that no panel covers. */
  const look = useCallback((list: readonly District[], panel: boolean, jump = false) => {
    const m = map.current; if (!m) return
    m.invalidateSize({ animate: false }); const s = m.getSize(), wide = s.x > 620 || innerHeight <= 480
    m.fitBounds(boxOf(list), { paddingTopLeft: [14, 14], paddingBottomRight: panel ? (wide ? [Math.min(390, Math.round(s.x * 0.7)), 14] : [14, Math.round(s.y * 0.56)]) : [14, 30], maxZoom: 10, animate: !jump && !calm() })
  }, [])
  const chosen = useRef<string | null>(null); useEffect(() => { chosen.current = sel }, [sel])
  const go = useCallback((d: District) => { if (chosen.current === d.id) look([d], true); setSel(d.id); setSheet(false); setText(''); setDiv((x) => (x && x !== d.div ? null : x)) }, [look])
  const reset = () => { setSel(null); setText(''); setDiv(null); setSheet(false); look(DISTRICTS, false) }
  const act = useRef({ go, onCase }); useEffect(() => { act.current = { go, onCase } })

  useEffect(() => {
    let dead = false
    leaflet().then((mod) => {
      const l = (mod as unknown as { default?: typeof LT }).default ?? mod
      if (dead || !box.current || map.current) return
      L.current = l
      const m = l.map(box.current, { preferCanvas: true, renderer: safeCanvas(l.canvas({ padding: 0.4 })), zoomControl: false, minZoom: 5.5, maxZoom: 15, zoomSnap: 0.25, maxBounds: [[17.5, 84.5], [29.5, 96.5]] }); map.current = m
      l.control.zoom({ position: 'bottomright', zoomInTitle: t('কাছে', 'Closer'), zoomOutTitle: t('দূরে', 'Farther') }).addTo(m)
      m.attributionControl.setPrefix(false).addAttribution('Borders: BBS / OCHA (CC BY 3.0 IGO)')
      look(DISTRICTS, false, true)
      for (const d of DISTRICTS) {
        const p = l.polygon(shapeOf(d), { color: '#7f90a1', weight: 0.9, fillColor: '#fff', fillOpacity: 1, bubblingMouseEvents: false, smoothFactor: 0.6 }).addTo(m)
        p.on('click', () => act.current.go(d)).on('mouseover', () => p.setStyle({ weight: 2.6, color: '#014c2b' }).bringToFront()).on('mouseout', () => p.setStyle({ weight: 0.9, color: '#7f90a1' }))
        land.current.set(d.id, p)
      }
      areas.current = l.layerGroup().addTo(m)
      l.polyline(outline(), { color: '#5b6d7f', weight: 1.1, interactive: false, smoothFactor: 0.6 }).addTo(m)
      l.polyline(divisionLines(), { color: '#33465a', weight: 1.9, interactive: false, smoothFactor: 0.6 }).addTo(m)
      names.current = l.layerGroup().addTo(m); marks.current = l.layerGroup().addTo(m)
      m.on('click', () => setSel(null)).on('zoomend', () => setZoom(m.getZoom())); setZoom(m.getZoom())
      const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(box.current); m.on('unload', () => ro.disconnect())
      setReady(true)
    }).catch(() => { if (!dead) setFail(true) })
    return () => { dead = true; if (map.current) takeDown(map.current); map.current = null; land.current.clear(); ring.current = null; setReady(false) }
  }, [turn]) // eslint-disable-line react-hooks/exhaustive-deps

  // Colour of the land. A district outside the chosen division, or outside the search, steps back.
  useEffect(() => {
    if (!ready) return
    const hit = new Set(found.map((d) => d.id)), some = (!!div || !!text.trim()) && hit.size > 0
    for (const d of DISTRICTS) { const faded = some && !hit.has(d.id); land.current.get(d.id)?.setStyle({ fillColor: on.risk && d.risk != null ? RISK_TONE[stepOf(d.risk)] : '#fff', fillOpacity: (faded ? 0.25 : 1) * (street ? 0.45 : 1) }) }
  }, [ready, on.risk, found, div, text, street])
  useEffect(() => {
    const l = L.current, m = map.current; if (!ready || !l || !m || !street) return
    const x = l.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m)
    return () => { x.remove() }
  }, [ready, street])
  // The chosen district gets its own line above every other border.
  useEffect(() => {
    const l = L.current, m = map.current; if (!ready || !l || !m) return
    const d = district(sel); if (!d) return
    const p = l.polygon(shapeOf(d), { color: '#014c2b', weight: 4, fill: false, interactive: false, smoothFactor: 0.6 }).addTo(m); ring.current = p
    look([d], true) // after the panel has taken its place
    return () => { p.remove() }
  }, [ready, sel, look])
  const far = zoom < NAMES, near = zoom >= NEAR
  useEffect(() => {
    const l = L.current, g = names.current; if (!ready || !l || !g) return
    g.clearLayers()
    const put = (at: [number, number], name: string, kind: 'district' | 'division' | 'chosen') => l.marker(at, { icon: l.divIcon({ html: nameTag(name, kind), iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: kind === 'chosen' ? 9000 : -500 }).addTo(g)
    if (far) { if (!div) for (const v of DIVISIONS) put(middle(DISTRICTS.filter((d) => d.div === v.id)), bn ? v.bn : v.en, 'division'); else for (const d of DISTRICTS) if (d.div === div && d.id !== sel) put(d.at, bn ? d.bn : d.en, 'district') }
    else for (const d of DISTRICTS) if (d.id !== sel) put(d.at, bn ? d.bn : d.en, 'district')
    if (pick) put(pick.at, bn ? pick.bn : pick.en, 'chosen')
  }, [ready, far, bn, sel, div, pick])
  useEffect(() => {
    const l = L.current, g = marks.current, a = areas.current; if (!ready || !l || !g || !a) return
    g.clearLayers(); a.clearLayers()
    const pin = (at: [number, number], html: string, label: string, click?: () => void, z = 0) => { const k = l.marker(at, { icon: l.divIcon({ html, iconSize: [0, 0] }), title: label, alt: label, keyboard: !!click, interactive: !!click, zIndexOffset: z }).addTo(g); if (click) k.on('click', click) }
    if (on.affected && known) for (const [id, u] of known.unions) { const x = u.sure ? unionById(id) : null; if (x && !x.wide) l.polygon(x.poly, { color: '#c9655f', weight: 1, fillColor: '#f0a5a0', fillOpacity: 0.85, interactive: false }).addTo(a) }
    if (on.history) for (const x of FLOODS) { const d = district(x.d)!; pin([d.at[0] + 0.1, d.at[1]], dotPin('drop', KIND[x.kind].tone, x.kind === 'flash', false), `${bn ? d.bn : d.en}: ${bn ? KIND[x.kind].bn : KIND[x.kind].en}`, () => act.current.go(d)) }
    if (on.alerts) for (const x of alerts.list) { const d = districtAt(x); pin([x.lat, x.lng], squarePin('alert', '#855200'), t('GDACS বন্যা সতর্কতা', 'GDACS flood alert'), d ? () => act.current.go(d) : undefined, 6000) }
    if (on.help && near) {
      for (const h of HOSPITALS) pin([h.lat, h.lng], placePin('hospital', '#2b7ba6'), bn ? h.bn : h.en, () => {})
      for (const s of known?.spots ?? []) pin([s.lat, s.lng], s.kind === 'shelter' ? placePin('shelter', '#014c2b') : s.kind === 'team' ? roundPin(s.icon, s.busy ? '#25865a' : '#014c2b', s.busy) : squarePin(s.icon, '#014c2b'), n(bn ? s.bn : s.en), () => {}, s.kind === 'team' ? 500 : 0)
    }
    if (on.cases && known) {
      if (!near) for (const [id, k] of known.by) { const d = district(id); if (k.open && d) pin([d.at[0] + 0.09, d.at[1]], sosPin(n(k.open), !k.sure), t(`${d.bn}: ${n(k.open)}টি SOS চালু, নিশ্চিত ${n(k.sure)}`, `${d.en}: ${k.open} open SOS, ${k.sure} confirmed`), () => act.current.go(d), 7000) }
      else if (known.cases) for (const c of known.cases) l.circleMarker([c.lat, c.lng], { radius: 7, color: '#d93636', weight: 2.5, fillColor: c.sure ? '#d93636' : '#fff', fillOpacity: 1, bubblingMouseEvents: false }).addTo(g).bindTooltip(`${c.code}: ${c.sure ? t('নিশ্চিত', 'confirmed') : t('এখনো নিশ্চিত নয়', 'not confirmed yet')}`, { direction: 'top', offset: [0, -6] }).on('click', () => act.current.onCase?.(c.id))
      else for (const [id, k] of known.unions) { const u = unionById(id); if (u) pin([u.lat, u.lng], sosPin(n(k.open), !k.sure), t(`${u.bn}: ${n(k.open)}টি SOS চালু, নিশ্চিত ${n(k.sure)}`, `${u.en}: ${k.open} open SOS, ${k.sure} confirmed`), () => act.current.go(district(districtOf(id))!), 7000) }
    }
    ring.current?.bringToFront()
  }, [ready, on, near, known, alerts.list, bn, n, t, sel])

  const clock = alerts.at ? t(`দেখা হয়েছে ${ago(alerts.at)}`, `checked ${ago(alerts.at)}`) : ''
  const alertLine = alerts.state === 'busy' ? t('GDACS-এ দেখা হচ্ছে…', 'Asking GDACS…') : alerts.state === 'away' ? t('GDACS-এর খবর আনা যায়নি। সতর্কতা আছে কি না, জানা নেই।', 'GDACS could not be reached. Whether there is an alert is not known.')
    : alerts.list.length ? t(`GDACS-এ বাংলাদেশের ${n(alerts.list.length)}টি চালু বন্যা সতর্কতা আছে (${clock})।`, `GDACS has ${alerts.list.length} current flood ${alerts.list.length === 1 ? 'alert' : 'alerts'} for Bangladesh (${clock}).`) : t(`GDACS-এ বাংলাদেশের কোনো বন্যা সতর্কতা নেই (${clock})।`, `GDACS has no flood alert for Bangladesh (${clock}).`)
  return (
    <div className={`@container min-h-0 ${className}`}>
      <div className="flex h-full min-h-0 flex-col @3xl:flex-row">
        <div className={`${pick ? '[@media(max-height:480px)]:hidden' : ''} relative z-[1200] shrink-0 border-b border-line bg-white @3xl:flex @3xl:w-[330px] @3xl:flex-col @3xl:border-r @3xl:border-b-0`}>
          <div className="px-3 pt-2.5 [@media(max-height:480px)]:pb-2.5 @3xl:px-4 @3xl:pt-4">
            <div className="flex gap-2"><Finder text={text} setText={setText} found={found} sel={sel} onPick={go} />
              <div className="shrink-0 @3xl:hidden"><button type="button" className="btn !px-3" aria-expanded={sheet} onClick={() => { setSheet(!sheet); setSel(null) }}><Icon name="layers" size={20} />{t('স্তর', 'Layers')}</button></div></div>
            <div className="scroll-x -mx-3 px-3 py-2 [@media(max-height:480px)]:!hidden @3xl:mx-0 @3xl:flex-wrap @3xl:px-0" role="group" aria-label={t('বিভাগ বেছে নিন', 'Choose a division')}>
              <button type="button" className="chip" aria-pressed={!div} onClick={() => { setDiv(null); setSel(null); look(DISTRICTS, false) }}>{t('সব বিভাগ', 'All divisions')} <span className="tnum text-soft">{n(DISTRICTS.length)}</span></button>
              {DIVISIONS.map((v) => { const list = DISTRICTS.filter((d) => d.div === v.id); return <button type="button" key={v.id} className="chip" aria-pressed={div === v.id} onClick={() => { const next = div === v.id ? null : v.id; setDiv(next); setSel(null); setText(''); look(next ? list : DISTRICTS, false) }}>{bn ? v.bn : v.en} <span className="tnum text-soft">{n(list.length)}</span></button> })}
            </div>
          </div>
          <div className={`${sheet ? 'block' : 'hidden'} absolute inset-x-0 top-full max-h-[58dvh] overflow-y-auto overscroll-contain border-b border-line bg-white px-4 pb-2 shadow-2 @3xl:static @3xl:block @3xl:max-h-none @3xl:min-h-0 @3xl:flex-1 @3xl:border-t @3xl:border-b-0 @3xl:shadow-none`} tabIndex={0} role="group" aria-label={t('স্তর ও চিহ্নের অর্থ', 'Layers and what the marks mean')}>
            <Layers on={on} set={setOn} staff={staff} street={street} setStreet={setStreet} alertLine={alertLine} />
            <p className="pt-2 pb-1 text-[14px] text-soft">{t('সীমানা: বাংলাদেশ পরিসংখ্যান ব্যুরো, OCHA-র মাধ্যমে, জুন ২০২৫। ম্যাপ হালকা করতে সীমানা সামান্য সরল করা।', 'Borders: Bangladesh Bureau of Statistics through OCHA, June 2025. Slightly simplified to keep the map light.')}</p>
          </div>
        </div>
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <p role="status" className={`${pick ? 'hidden @3xl:block' : ''} shrink-0 border-b border-line bg-white px-3 py-1.5 text-[14px] leading-snug [@media(max-height:480px)]:hidden`}>{own.drill && <b className="text-warndark">{t('মহড়া: SOS ও দল বানানো।', 'Drill: SOS and teams are made up.')} </b>}<span className={alerts.list.length ? 'font-semibold text-warndark' : ''}>{alertLine}</span> <a className="font-semibold text-deep underline" href={FFWC} target="_blank" rel="noreferrer">{t('নদীর অবস্থা: FFWC', 'Rivers: FFWC')}</a></p>
        <div className={`relative isolate min-h-0 flex-1 overflow-hidden bg-[#dfe5ec] ${street ? 'paper' : ''}`}>
          <div ref={box} className="absolute inset-0" role="region" aria-label={t('বাংলাদেশের ৬৪ জেলার ম্যাপ', 'Map of the 64 districts of Bangladesh')} />
          {ready && (sel || div || text || Math.abs(zoom - 6) > 1.6) && !pick && <div className="absolute bottom-14 left-2 z-[900] @3xl:bottom-3 @3xl:left-3"><button type="button" className="btn btn-small shadow-1" onClick={reset}><Icon name="globe" size={18} />{t('সারা দেশ', 'Whole country')}</button></div>}
          {on.risk && !pick && <p className="absolute bottom-6 left-2 z-[800] flex items-center gap-1.5 rounded bg-white/95 px-2 py-1 text-[13px] @3xl:hidden">{t('ঝুঁকি কম', 'Low risk')}<span aria-hidden className="flex">{RISK_TONE.map((c) => <i key={c} className="h-3 w-4 border-y border-[#8fa0b0]" style={{ background: c }} />)}</span>{t('বেশি', 'high')}</p>}
          {!ready && <div className="absolute inset-0 z-[1000] grid place-items-center bg-[#dfe5ec]">{fail ? <p role="alert" className="card max-w-[320px] px-4 py-3">{t('ম্যাপ আনা যায়নি।', 'The map could not be opened.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={() => { setFail(false); setTurn((x) => x + 1) }}>{t('আবার চেষ্টা', 'Try again')}</button></p> : <p role="status" className="rounded-full bg-white px-4 py-2 text-[15px] font-medium shadow-sm">{t('ম্যাপ আসছে…', 'The map is opening…')}</p>}</div>}
          {pick && <div className="absolute inset-x-0 bottom-0 z-[1100] flex h-[55%] flex-col justify-end [@media(max-height:480px)]:left-auto [@media(max-height:480px)]:h-full [@media(max-height:480px)]:w-[380px] [@media(max-height:480px)]:max-w-full @3xl:inset-x-auto @3xl:top-3 @3xl:right-3 @3xl:bottom-7 @3xl:h-auto @3xl:w-[370px] @3xl:justify-start"><Panel key={pick.id} d={pick} own={own} alerts={alerts} here={alerts.list.filter((a) => districtAt(a)?.id === pick.id)} onClose={() => { setSel(null); requestAnimationFrame(() => look([pick], false)) }} onPick={go} onHome={onHome} /></div>}
        </div></div>
      </div>
    </div>
  )
}
