'use client'
import { useMemo, useState } from 'react'
import { districtAt } from '@/core/districts'
import type { FloodMark, LatLng } from '@/core/types'
import { useAgo, useLang } from '@/lib/lang'
import { useNews } from '@/lib/news'
import { hop } from '@/lib/tab'
import { NewsRow } from '../flood'
import { Icon } from '../icons'
import { Note, Panel, radioKeys, Tag } from '../kit'
import { LiteMap, ZONE, zoneOf } from '../places'
import type { Zone } from '../places/lite'
import { Ask } from '../sheet'
import { useDesk } from './desk'
import { Page } from './people'

/** Where the water is. An area turns red on every map only after somebody here has checked it against a named source. */
export function Floods() {
  const { world, act, busy, now, mode, kind } = useDesk(), { t, n, lang } = useLang(), ago = useAgo(), news = useNews(), at = Date.parse(now), marks = useMemo(() => (world.flood_marks ?? []).filter((f) => !f.ended_at).sort((a, b) => b.marked_at.localeCompare(a.marked_at)), [world.flood_marks])
  const [spot, setSpot] = useState<LatLng | null>(null), [level, setLevel] = useState<FloodMark['level']>('flooded'), [km, setKm] = useState(2), [sure, setSure] = useState(false), [msg, setMsg] = useState(''), [focus, setFocus] = useState<(LatLng & { zoom?: number }) | null>({ lat: 23.75, lng: 90.35, zoom: 6.5 }), [end, setEnd] = useState<FloodMark | null>(null), [send, setSend] = useState<{ el: HTMLFormElement; row: Parameters<typeof act>[0] } | null>(null)
  const zones = useMemo<Zone[]>(() => [...marks.map((f): Zone => ({ id: f.id, lat: f.lat, lng: f.lng, r: f.radius_m, ...zoneOf(f), dash: !f.verified, label: f.name })), ...(spot ? [{ id: 'new', ...spot, r: km * 1000, ...(sure ? ZONE[level] : ZONE.unsure), dash: true, label: t('নতুন এলাকা', 'New area') }] : [])], [marks, spot, km, sure, level, t])
  const d = spot && districtAt(spot), save = async (x: NonNullable<typeof send>) => { setSend(null); if (await act(x.row)) { x.el.reset(); setSpot(null); setSure(false); setMsg(t('এলাকাটি ম্যাপে যোগ হয়েছে।', 'The area is on the map now.')) } }
  return (
    <Page title={t('বন্যা পর্যবেক্ষণ', 'Flood monitoring')} note={t('এখানে যাচাই করে দিলে সবার ম্যাপে লাল হয়, আর পথ খোঁজার সময় এড়িয়ে যাওয়া হয়। সূত্র ছাড়া কিছু দেওয়া যায় না।', 'What you verify here turns red on every map, and the way to safety avoids it. Nothing can be added without a source.')} action={<a className="btn btn-small" href="https://www.ffwc.gov.bd/" target="_blank" rel="noreferrer"><Icon name="link" size={18} />{t('FFWC-র খবর', 'FFWC reports')}</a>}>
      {msg && <div className="mb-4"><Note tone="good">{msg}</Note></div>}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <section className="card overflow-hidden"><LiteMap page label={t('প্লাবিত এলাকার ম্যাপ', 'Map of flooded areas')} className="h-[400px] lg:h-[480px]" zones={zones} focus={focus} onPick={(p) => { setSpot(p); setMsg('') }} /><p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-[14px]">{([[ZONE.flooded, t('যাচাই করা, পানিতে ডুবে আছে', 'Verified, under water')], [ZONE.watch, t('যাচাই করা, পানি বাড়ছে', 'Verified, rising')], [ZONE.unsure, t('যাচাই হয়নি', 'Not verified')]] as const).map(([z, l]) => <span key={l} className="flex items-center gap-1.5"><i aria-hidden className="size-3.5 rounded-full border-2" style={{ borderColor: z.color, background: `${z.fill}55` }} />{l}</span>)}</p></section>
          <Panel title={t('এখন যে এলাকাগুলো দেওয়া আছে', 'Areas marked now')}>
            {!marks.length ? <p className="border-t border-line px-4 py-5 text-soft">{t('এখন কোনো এলাকা দেওয়া নেই। তাই সবার ম্যাপেও লাল এলাকা নেই।', 'No area is marked now, so nobody sees a red area on the map.')}</p> : <ul className="rows border-t border-line">{marks.map((f) => (
              <li key={f.id} className="px-4 py-3"><div className="flex items-start gap-3"><button type="button" className="press min-w-0 flex-1 text-left leading-snug" onClick={() => setFocus({ lat: f.lat, lng: f.lng, zoom: 12 })}><b className="block break-words">{f.name}</b><span className="block text-[14.5px] text-soft">{t(`প্রায় ${n((f.radius_m / 1000).toFixed(1))} কিমি জুড়ে`, `about ${(f.radius_m / 1000).toFixed(1)} km around`)} · {f.marked_by}, {ago(f.marked_at, at)}</span></button><Tag tone={!f.verified ? 'grey' : f.level === 'flooded' ? 'red' : 'amber'}>{!f.verified ? t('যাচাই হয়নি', 'Not verified') : f.level === 'flooded' ? t('ডুবে আছে', 'Under water') : t('পানি বাড়ছে', 'Rising')}</Tag></div>
                <p className="mt-1 text-[14.5px] break-words">{f.note && <span className="block">{f.note}</span>}{t('সূত্র', 'Source')}: {f.source_url ? <a className="underline" href={f.source_url} target="_blank" rel="noreferrer">{f.source}</a> : f.source}</p>
                <div className="mt-2 flex flex-wrap gap-2.5">{!f.verified && <button className="btn btn-main btn-small" disabled={busy} onClick={() => void act({ type: 'flood', row: { id: f.id, verified: true } })}><Icon name="check" size={18} />{t('যাচাই করেছি', 'I have verified it')}</button>}<button className="btn btn-small" disabled={busy} onClick={() => setEnd(f)}>{t('পানি নেমে গেছে', 'The water is gone')}</button></div></li>))}</ul>}
          </Panel>
        </div>
        <div className="space-y-4">
          <section className="card p-4"><h2 className="text-[17px] font-bold">{t('নতুন এলাকা যোগ করুন', 'Add an area')}</h2>
            <form className="mt-3 space-y-3.5" onSubmit={(e) => {
              e.preventDefault(); const el = e.currentTarget, f = new FormData(el), s = (k: string) => String(f.get(k) ?? '').trim(); if (!spot) return
              const url = s('url'), x = { el, row: { type: 'flood', row: { name: s('name'), level, verified: sure, ...spot, radius_m: Math.round(km * 1000), source: s('source'), source_url: /^https?:\/\//.test(url) ? url : null, note: s('note') || null } } as const }
              if (sure && mode === 'live') setSend(x); else void save(x)
            }}>
              <p className={`flex items-center gap-2.5 rounded px-3 py-2.5 text-[15px] ${spot ? 'bg-pale font-medium text-deep' : 'bg-mist'}`}><Icon name="pin" size={20} />{spot ? <>{d ? (lang === 'bn' ? d.bn : d.en) : ''} <span className="tnum text-soft">{spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}</span></> : t('আগে ম্যাপে জায়গাটিতে চাপ দিন', 'First tap the place on the map')}</p>
              <label className="block"><span className="label">{t('কতদূর জুড়ে', 'How far around')}: <b className="tnum">{t(`${n(km)} কিমি`, `${km} km`)}</b></span><input type="range" min={0.5} max={20} step={0.5} value={km} onChange={(e) => setKm(Number(e.target.value))} className="h-11 w-full accent-[#014c2b]" /></label>
              <div role="radiogroup" onKeyDown={radioKeys} aria-label={t('অবস্থা', 'State')} className="seg">{(['flooded', 'watch'] as const).map((k) => <button type="button" key={k} role="radio" aria-checked={level === k} onClick={() => setLevel(k)}>{k === 'flooded' ? t('পানিতে ডুবে আছে', 'Under water') : t('পানি বাড়ছে', 'Water rising')}</button>)}</div>
              <label className="block"><span className="label">{t('এলাকার নাম', 'Name of the area')}</span><input name="name" className="field" required minLength={2} maxLength={120} /></label>
              <label className="block"><span className="label">{t('খবরের সূত্র', 'Source')}</span><input name="source" className="field" required minLength={2} maxLength={160} placeholder={t('যেমন: FFWC বুলেটিন, উপজেলা অফিস', 'e.g. FFWC bulletin, upazila office')} /></label>
              <label className="block"><span className="label">{t('সূত্রের লিংক (থাকলে)', 'Link to the source (if any)')}</span><input name="url" type="url" className="field" maxLength={400} placeholder="https://" /></label>
              <label className="block"><span className="label">{t('বাড়তি কথা', 'Note')}</span><textarea name="note" rows={2} className="field" maxLength={300} /></label>
              <label className="flex min-h-11 cursor-pointer items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#014c2b]" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span className="leading-snug"><b className="font-semibold">{t('আমি সূত্রের সাথে মিলিয়ে দেখেছি', 'I have checked it against the source')}</b><span className="block text-[14.5px] text-soft">{t('টিক না দিলে সবাই “যাচাই হয়নি” দেখবে।', 'Without this, everybody sees “Not verified”.')}</span></span></label>
              <button className="btn btn-main w-full" disabled={busy || !spot}>{t('ম্যাপে যোগ করুন', 'Put it on the map')}</button>
            </form></section>
          <Panel title={t('নদীর পানি', 'River levels')} action={kind === 'server' && <button className="press min-h-11 px-2 text-[15px] font-semibold text-deep" onClick={(e) => hop(e, '/control?tab=assets')}>{t('মাপ দিন', 'Enter one')}</button>}>{!world.water_levels.length ? <p className="border-t border-line px-4 py-4 text-soft">{t('কোনো মাপ দেওয়া নেই।', 'No level has been entered.')}</p> : <ul className="rows border-t border-line">{world.water_levels.map((w) => { const x = w.level_m - w.danger_m; return <li key={w.id} className="px-4 py-2.5 leading-snug"><b className="tnum block">{w.station}: {n(w.level_m.toFixed(2))} {t('মি.', 'm')}</b><span className={`text-[14.5px] ${x >= 0 ? 'font-semibold text-sosdark' : 'text-soft'}`}>{t(`বিপদসীমার ${n(Math.abs(x).toFixed(2))} মি. ${x >= 0 ? 'উপরে' : 'নিচে'}`, `${Math.abs(x).toFixed(2)} m ${x >= 0 ? 'above' : 'below'} danger level`)} · {ago(w.measured_at, at)}</span></li> })}</ul>}</Panel>
          <Panel title={t('পত্রিকায় বন্যার খবর', 'Flood news in the papers')} note={t('খোঁজ নেওয়ার সূত্র, যাচাই করা খবর নয়', 'A lead to follow, not a verified fact')}>{news.items.length ? <ul className="rows border-t border-line">{news.items.slice(0, 5).map((x) => <li key={x.id}><NewsRow x={x} /></li>)}</ul> : <p className="border-t border-line px-4 py-4 text-soft">{news.state === 'busy' ? t('দেখা হচ্ছে…', 'Checking…') : news.state === 'away' ? t('পত্রিকার খবর এখন আনা যায়নি।', 'The newspapers could not be reached now.') : t('গত ৭ দিনে বাংলাদেশের বন্যা নিয়ে কোনো শিরোনাম নেই।', 'No headline about a flood in Bangladesh in the last 7 days.')}</p>}</Panel>
        </div>
      </div>
      <Ask open={!!end} onClose={() => setEnd(null)} title={t('ম্যাপ থেকে সরাবেন?', 'Take it off the map?')} text={t(`“${end?.name ?? ''}” আর কারও ম্যাপে প্লাবিত দেখাবে না।`, `“${end?.name ?? ''}” is no longer shown as flooded to anybody.`)} yes={t('সরান', 'Take it off')} onYes={() => end && void act({ type: 'end_flood', mark_id: end.id }).then(() => setEnd(null))} />
      <Ask open={!!send} onClose={() => setSend(null)} title={t('সবার ম্যাপে লাল দেখাবেন?', 'Show it in red to everybody?')} text={t('এটি আসল তথ্য হিসেবে সবাই দেখবে, আর পথ খোঁজার সময় এলাকাটি এড়ানো হবে।', 'Everybody sees it as a real fact, and the way to safety avoids the area.')} yes={t('হ্যাঁ, দেখান', 'Yes, show it')} onYes={() => send && void save(send)} />
    </Page>
  )
}
