'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import type * as LT from 'leaflet'
import { UNIONS } from '@/core/geo'
import { FFWC, FLOODS, type FloodPlace } from '@/data/floods'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'
import { leaflet, safeCanvas, takeDown } from './map'
import { dotPin } from './pins'

const KIND = { flash: { bn: 'পাহাড়ি ঢল', en: 'Flash flood from the hills', tone: '#8a4b08' }, river: { bn: 'নদীর বর্ষার বন্যা', en: 'Monsoon river flood', tone: '#2b7ba6' } }
/** Names that have more room on the left of their mark. */
const SIDE: Record<string, 'left'> = { feni: 'left', chattogram: 'left', dhaka: 'left' }
const ALL: [number, number][] = [[20.6, 88.0], [26.65, 92.7]], outline = () => import('@/data/bd.json')
if (typeof window !== 'undefined') outline().catch(() => {})

/**
 * All of Bangladesh with the places that are known to flood. General risk from past floods, and the map says so.
 * It never uses red, because red means a case that is open now. `open` is the number of open SOS in Feni, or null when that is not known.
 */
export default function FloodMap({ open, onFeni, className = '' }: { open: number | null; onFeni?: () => void; className?: string }) {
  const { t, n, lang } = useLang(), box = useRef<HTMLDivElement>(null), map = useRef<LT.Map | null>(null), L = useRef<typeof LT | null>(null), layer = useRef<LT.LayerGroup | null>(null)
  const [ready, setReady] = useState(false), [sel, setSel] = useState<string | null>(null), [street, setStreet] = useState(false), land = useRef<LT.Polygon[]>([]), pick = useMemo(() => FLOODS.find((x) => x.id === sel), [sel])
  useEffect(() => {
    let dead = false
    void Promise.all([leaflet(), outline()]).then(([mod, bd]) => {
      const l = (mod as unknown as { default?: typeof LT }).default ?? mod
      if (dead || !box.current || map.current) return
      L.current = l
      const m = l.map(box.current, { preferCanvas: true, renderer: safeCanvas(l.canvas({ padding: 0.4 })), zoomControl: false, minZoom: 5.5, maxZoom: 14, zoomSnap: 0.25, maxBounds: [[19, 86], [28, 95]] }); map.current = m
      l.control.zoom({ position: 'bottomright' }).addTo(m)
      m.attributionControl.setPrefix(false).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Border: BBS/OCHA')
      m.fitBounds(ALL)
      for (const r of bd.default as unknown as [number, number][][]) land.current.push(l.polygon(r, { color: '#8fa0b0', weight: 1.4, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(m))
      for (const u of UNIONS) l.polygon(u.poly, { stroke: false, fillColor: '#25865a', fillOpacity: 0.35, interactive: false }).addTo(m)
      layer.current = l.layerGroup().addTo(m); m.on('click', () => setSel(null))
      const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(box.current); m.on('unload', () => ro.disconnect())
      setReady(true)
    }).catch(() => {})
    return () => { dead = true; if (map.current) takeDown(map.current); map.current = null; land.current = [] }
  }, [])
  useEffect(() => {
    if (!ready || !street || !map.current || !L.current) return
    const x = L.current.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(map.current); for (const p of land.current) p.setStyle({ fillOpacity: 0 })
    return () => { x.remove(); for (const p of land.current) p.setStyle({ fillOpacity: 1 }) }
  }, [street, ready])
  useEffect(() => {
    const l = L.current, g = layer.current; if (!ready || !l || !g) return
    g.clearLayers()
    for (const x of FLOODS) {
      const on = x.id === sel, k = KIND[x.kind], name = lang === 'bn' ? x.bn : x.en, big = ['feni', 'chattogram', 'sylhet', 'dhaka'].includes(x.id)
      l.circle([x.lat, x.lng], { radius: 24000, color: k.tone, weight: on ? 2 : 0.8, fillColor: k.tone, fillOpacity: on ? 0.28 : 0.13, interactive: false }).addTo(g)
      const mk = l.marker([x.lat, x.lng], { icon: l.divIcon({ html: dotPin('drop', k.tone, x.kind === 'flash', on), iconSize: [0, 0] }), title: name, alt: name, keyboard: true, zIndexOffset: on ? 9000 : big ? 5000 : 0 }).addTo(g).on('click', () => pickOne.current(x))
      if (big || on) mk.bindTooltip(name, { permanent: true, direction: SIDE[x.id] ?? 'right', offset: SIDE[x.id] ? [-13, 0] : [13, 0], className: 'union-name flood-name', interactive: false })
    }
  }, [ready, sel, lang])
  // The place comes to the upper part of the map, because its card covers the lower part.
  const go = (x: FloodPlace) => {
    setSel(x.id); const m = map.current; if (!m) return
    const z = Math.max(m.getZoom(), 8), q = m.project([x.lat, x.lng], z); m.setView(m.unproject([q.x, q.y + m.getSize().y * 0.27], z), z, { animate: !matchMedia('(prefers-reduced-motion: reduce)').matches })
  }
  const pickOne = useRef(go); useEffect(() => { pickOne.current = go })
  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <p className="flex items-start gap-2 bg-sand px-3 py-2 text-[14.5px] leading-snug font-medium text-warndark"><Icon name="info" size={19} className="mt-px" /><span>{t('আগের বন্যা থেকে সাধারণ ঝুঁকির তথ্য। এটি এখনকার সতর্কতা নয়।', 'General risk from past floods. This is not a warning about now.')} <a className="font-semibold underline" href={FFWC} target="_blank" rel="noreferrer">{t('এখনকার অবস্থা: FFWC', 'For now, see FFWC')}</a></span></p>
      <div className="scroll-x border-b border-line bg-white px-3 py-2" role="group" aria-label={t('এলাকা বেছে নিন', 'Choose a place')}><button type="button" className="chip" aria-pressed={!sel} onClick={() => { setSel(null); map.current?.fitBounds(ALL) }}>{t('সারা দেশ', 'Whole country')}</button>{FLOODS.map((x) => <button type="button" key={x.id} className="chip" aria-pressed={sel === x.id} onClick={() => go(x)}>{lang === 'bn' ? x.bn : x.en}</button>)}</div>
      <div className={`relative isolate min-h-0 flex-1 bg-[#dfe5ec] ${street ? 'paper' : ''}`}>
        <div ref={box} className="absolute inset-0" role="region" aria-label={t('বাংলাদেশের বন্যাপ্রবণ এলাকার ম্যাপ', 'Map of flood-prone places in Bangladesh')} />
        <div className="absolute top-2.5 right-2.5 z-[500]"><button type="button" className="btn btn-small shadow-1" aria-pressed={street} onClick={() => setStreet(!street)}><Icon name="layers" size={18} />{street ? t('সহজ ম্যাপ', 'Simple map') : t('রাস্তার ম্যাপ', 'Street map')}</button></div>
        {pick && (
          <section key={pick.id} aria-live="polite" className="card rise absolute inset-x-3 bottom-6 z-[1100] mx-auto max-w-[440px] p-4 shadow-2">
            <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><h2 className="text-[18px] font-bold">{lang === 'bn' ? pick.bn : pick.en}</h2><p className="text-[15px] font-semibold" style={{ color: KIND[pick.kind].tone }}>{lang === 'bn' ? KIND[pick.kind].bn : KIND[pick.kind].en}</p></div><button type="button" className="btn-icon press -mt-2 -mr-2" aria-label={t('বন্ধ করুন', 'Close')} onClick={() => setSel(null)}><Icon name="cross" size={20} /></button></div>
            <p className="mt-1 text-[15px]">{lang === 'bn' ? pick.factBn : pick.factEn}</p>
            <p className="mt-1 text-[15px] text-soft">{t('নদী', 'Rivers')}: {lang === 'bn' ? pick.riversBn : pick.riversEn}</p>
            <p className="text-[14px] text-soft">{t('উৎস', 'Source')}: <a className="underline" href={pick.url} target="_blank" rel="noreferrer">{pick.source}</a></p>
            <p className="mt-2 border-t border-line pt-2 text-[15px]">{pick.id === 'feni' ? open == null ? t('এখন কয়টি SOS চালু, জানা যায়নি।', 'The number of open SOS is not known now.') : t(`ResQNet-এ এখন চালু SOS: ${n(open)}টি`, `Open SOS in ResQNet now: ${open}`) : t('এই জেলার এখনকার তথ্য ResQNet-এ নেই। বিপদে ৯৯৯।', 'ResQNet has no current data for this district. In danger, call 999.')}</p>
            {pick.id === 'feni' && onFeni && <button type="button" className="btn btn-main mt-3 w-full" onClick={onFeni}><Icon name="map" size={20} />{t('ফেনীর ম্যাপ খুলুন', 'Open the map of Feni')}</button>}
          </section>
        )}
      </div>
      <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 border-t border-line bg-white px-3 py-2 text-[14px]" aria-label={t('চিহ্নের অর্থ', 'What the marks mean')}>
        <li className="flex items-center gap-2"><span className="grid size-5 place-items-center rounded-full border-2 bg-white" style={{ borderColor: KIND.flash.tone, color: KIND.flash.tone }}><Icon name="drop" size={13} /></span>{lang === 'bn' ? KIND.flash.bn : KIND.flash.en}</li>
        <li className="flex items-center gap-2"><span className="grid size-5 place-items-center rounded-sm text-white" style={{ background: KIND.river.tone }}><Icon name="drop" size={13} /></span>{lang === 'bn' ? KIND.river.bn : KIND.river.en}</li>
        <li className="flex items-center gap-2"><span aria-hidden className="size-5 rounded-sm bg-[#25865a59]" />{t('ResQNet চালু (ফেনী)', 'ResQNet works (Feni)')}</li>
      </ul>
    </div>
  )
}
