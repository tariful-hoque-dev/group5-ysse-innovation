'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { DANGER_LABEL } from '@/core/score'
import { sosState, STATE_LABEL } from '@/core/citizen'
import { inServiceArea, unionById } from '@/core/geo'
import { sosId } from '@/core/id'
import type { LatLng } from '@/core/types'
import { HOSPITALS } from '@/data/hospitals'
import { useFacts, useMine } from '@/lib/citizen'
import { nearest, useHere, wayTo } from '@/lib/here'
import { ROUGH_M, useGpsWords } from '@/ui/place'
import { useAgo, useLang } from '@/lib/lang'
import { myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { Shell } from '@/ui/kit'
import type { Pin } from '@/ui/map'
import { incidentPin, mePin, placePin, roundPin } from '@/ui/pins'
import { Sheet } from '@/ui/sheet'

const FeniMap = dynamic(() => import('@/ui/map'), { ssr: false, loading: () => <div className="h-full bg-[#dfe5ec]" /> })
type Kind = 'shelter' | 'hospital' | 'block' | 'river' | 'area'
type Item = LatLng & { id: string; kind: Kind | 'mine'; title: string; lines: string[]; radius?: number; way?: boolean }
const TONE: Record<Kind, string> = { shelter: '#014c2b', hospital: '#2b7ba6', block: '#b3261e', river: '#2b7ba6', area: '#e9a23b' }
export default function LiveMap() {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [mode, ready] = useMode(), { data, at, loading, again } = useFacts(mode, ready), { list, seen } = useMine()
  const [home, setHome] = useState<MyHome | null>(null), { here, state, why, ask } = useHere(home), words = useGpsWords(), [on, setOn] = useState<Record<Kind, boolean>>({ shelter: true, hospital: true, block: true, river: true, area: true })
  const [sel, setSel] = useState<string | null>(null), [street, setStreet] = useState(false), [focus, setFocus] = useState<LatLng | null>(null), [info, setInfo] = useState(false), [told, setTold] = useState(false)
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  const exact = (m: number) => t(`প্রায় ${n(m)} মিটারের মধ্যে`, `within about ${m} m`)
  const items = useMemo<Item[]>(() => [
    ...(on.hospital ? HOSPITALS.map((h) => ({ id: h.id, kind: 'hospital' as const, lat: h.lat, lng: h.lng, way: true, title: lang === 'bn' ? h.bn : h.en, lines: [h.government ? t('সরকারি হাসপাতাল', 'Government hospital') : t('বেসরকারি হাসপাতাল', 'Private hospital'), t('OpenStreetMap-এর তথ্য। এখন খোলা কি না, ফোন করে জেনে নিন।', 'From OpenStreetMap. Call to check that it is open now.')] })) : []),
    ...(on.shelter ? (data?.shelters ?? []).map((s) => ({ id: s.id, kind: 'shelter' as const, lat: s.lat, lng: s.lng, way: true, title: s.name, lines: [t(`${n(s.free)} জনের জায়গা খালি`, `Room for ${s.free} people`), ...(s.has_medical ? [t('চিকিৎসার ব্যবস্থা আছে', 'Medical help is available')] : [])] })) : []),
    ...(on.block ? (data?.road_blocks ?? []).map((b) => ({ id: b.id, kind: 'block' as const, lat: b.lat, lng: b.lng, radius: b.radius_m, title: b.affects === 'water' ? t('নৌপথ বন্ধ', 'Waterway blocked') : t('রাস্তা বন্ধ', 'Road blocked'), lines: [b.label, ago(b.marked_at)].filter(Boolean) })) : []),
    ...(on.river ? (data?.water_levels ?? []).map((w) => ({ id: w.station, kind: 'river' as const, lat: w.lat, lng: w.lng, title: w.station, lines: [`${t('পানি', 'Level')} ${n(w.level_m.toFixed(2))} ${t('মি', 'm')}, ${t('বিপদসীমা', 'danger level')} ${n(w.danger_m.toFixed(2))} ${t('মি', 'm')}`, ago(w.measured_at)] })) : []),
    ...(list ?? []).filter((o) => o.report.mode === mode && o.report.lat != null && !['done', 'closed'].includes(sosState(!!o.received_at, seen[o.id]))).map((o) => ({ id: o.id, kind: 'mine' as const, lat: o.report.lat!, lng: o.report.lng!, title: `${t('আপনার SOS', 'Your SOS')} ${sosId(o.id)}`, lines: [say(STATE_LABEL[sosState(!!o.received_at, seen[o.id])]), o.report.danger ? say(DANGER_LABEL[o.report.danger]) : ''].filter(Boolean) })),
  ], [on, data, list, seen, mode, lang, t, n, say]) // eslint-disable-line react-hooks/exhaustive-deps
  const pins = useMemo<Pin[]>(() => [
    ...items.map((x): Pin => ({ id: x.id, kind: x.kind === 'hospital' || x.kind === 'area' ? 'shelter' : x.kind === 'mine' ? 'incident' : x.kind, lat: x.lat, lng: x.lng, radius: x.radius, tone: x.radius ? TONE.block : undefined, label: x.title, selected: sel === x.id,
      html: x.kind === 'mine' ? incidentPin('alert', t('আমি', 'Me'), '#d93636', sel === x.id, false) : x.kind === 'river' ? roundPin('drop', TONE.river, sel === x.id) : x.kind === 'block' ? roundPin('block', TONE.block, true) : placePin(x.kind, TONE[x.kind], sel === x.id), onClick: () => { setSel(x.id); setFocus({ lat: x.lat, lng: x.lng }) } })),
    ...(here?.from === 'gps' && inServiceArea(here) ? [{ id: 'me', kind: 'me' as const, lat: here.lat, lng: here.lng, radius: here.m, tone: '#1f6fd1', html: mePin(), label: `${t('আপনি এখানে', 'You are here')}${here.m ? `, ${exact(here.m)}` : ''}` }] : []),
  ], [items, sel, here, t, n]) // eslint-disable-line react-hooks/exhaustive-deps
  const shade = useMemo(() => (on.area ? Object.fromEntries((data?.areas ?? []).map((a) => [a.union_id, a.count > 4 ? '#f3c98a' : '#fae6c5'])) : {}), [data, on.area])
  const pick = items.find((x) => x.id === sel), total = (data?.areas ?? []).reduce((a, b) => a + b.count, 0)
  const chips: [Kind, string, string, number | null][] = [['shelter', 'shelter', t('আশ্রয়কেন্দ্র', 'Shelters'), data?.shelters.length ?? null], ['hospital', 'hospital', t('হাসপাতাল', 'Hospitals'), HOSPITALS.length], ['area', 'alert', t('SOS এলাকা', 'SOS areas'), data ? total : null], ['block', 'block', t('বন্ধ রাস্তা', 'Closed roads'), data?.road_blocks.length ?? null], ['river', 'drop', t('নদীর পানি', 'River level'), data?.water_levels.length ?? null]]
  return (
    <Shell title={t('ম্যাপ', 'Map')} full>
      <FeniMap pins={pins} shade={shade} focus={focus} street={street} className="h-full" onPick={() => { setSel(null); setTold(false) }} />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] [&_button]:pointer-events-auto [&_.scroll-x]:pointer-events-auto">
        {mode === 'drill' && <div className="bg-white shadow-1"><div className="tape" /><p className="flex items-center gap-3 px-4 text-[14px] font-semibold"><span className="flex-1">{t('মহড়ার ম্যাপ। হাসপাতাল ছাড়া সব বানানো।', 'Drill map. All but the hospitals is made up.')}</span><a href="?" className="pointer-events-auto grid min-h-11 min-w-11 place-items-center text-deep underline">{t('মহড়া ছাড়ুন', 'Leave')}</a></p></div>}
        <div className="scroll-x px-3 pt-3 pb-1" role="group" aria-label={t('ম্যাপে কী দেখবেন', 'What to show on the map')}>{chips.map(([k, icon, l, c]) => <button key={k} className="chip shadow-1" aria-pressed={on[k]} onClick={() => { setOn({ ...on, [k]: !on[k] }); setSel(null) }}><Icon name={icon} size={18} />{l}{c != null && <span className="tnum text-soft">{n(c)}</span>}</button>)}</div>
        <div className="mt-2 mr-3 ml-auto flex w-12 flex-col gap-2.5 [@media(max-height:480px)]:w-auto [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:mr-16 [@media(max-height:480px)]:justify-end">
        <button className="btn-icon press bg-white shadow-2" aria-label={t('সরল বা রাস্তার ম্যাপ', 'Simple or street map')} aria-pressed={street} onClick={() => setStreet(!street)}><Icon name="layers" className={street ? 'text-leaf' : ''} /></button>
        <button className="btn-icon press bg-white shadow-2" aria-label={t('ম্যাপ সম্পর্কে', 'About this map')} onClick={() => setInfo(true)}><Icon name="info" /></button>
        <button className="btn-icon press bg-white shadow-2" aria-label={t('আমি কোথায়', 'Where I am')} disabled={state === 'busy'} onClick={async () => { const p = await ask(); setSel(null); setTold(!!p); if (p) setFocus(p) }}><Icon name="gps" className={here?.from === 'gps' ? 'text-[#1f6fd1]' : ''} /></button>
        </div>
      </div>
      {state === 'fail' && !pick && <p role="alert" className="card absolute inset-x-3 bottom-8 z-[500] mx-auto max-w-[420px] px-4 py-3">{words(why)}</p>}
      {told && !pick && state === '' && here?.from === 'gps' && here.m != null && <p role="status" className="card absolute inset-x-3 bottom-8 z-[500] mx-auto flex max-w-[420px] items-center gap-3 px-4 py-3"><Icon name="gps" size={20} className="text-[#1f6fd1]" /><span>{!inServiceArea(here) ? t('আপনি ফেনীর বাইরে আছেন।', 'You are outside Feni.') : <>{t('আপনি নীল দাগের', 'You are')} {exact(here.m)}{t(' আছেন।', ' of the blue mark.')}{here.m > ROUGH_M && ` ${t('এটি আনুমানিক জায়গা।', 'This is a rough place.')}`}</>}</span></p>}
      {!data && !loading && !pick && state !== 'fail' && <p role="status" className="card absolute inset-x-3 bottom-8 z-[500] mx-auto max-w-[420px] px-4 py-3">{t('নতুন তথ্য আনা যায়নি। হাসপাতাল দেখা যাচ্ছে।', 'New information could not be fetched. Hospitals are still shown.')} <button className="font-semibold text-deep underline" onClick={() => void again()}>{t('আবার চেষ্টা', 'Try again')}</button></p>}
      {pick && (
        <section key={pick.id} aria-live="polite" className="card rise absolute inset-x-3 bottom-7 z-[600] mx-auto max-w-[460px] p-4 shadow-2 md:right-auto md:left-4 md:w-[380px]">
          <div className="flex items-start gap-3"><Icon name={pick.kind === 'mine' ? 'alert' : pick.kind === 'river' ? 'drop' : pick.kind} size={26} className={pick.kind === 'mine' || pick.kind === 'block' ? 'text-sos' : 'text-deep'} /><div className="min-w-0 flex-1"><h2 className="text-[17px] leading-snug font-bold">{pick.title}</h2>{pick.lines.map((l) => <p key={l} className="text-[15px] text-soft">{l}</p>)}</div><button className="btn-icon press -mt-2 -mr-2" aria-label={t('বন্ধ করুন', 'Close')} onClick={() => setSel(null)}><Icon name="cross" size={20} /></button></div>
          {pick.way && <a className="btn btn-main mt-3 w-full" href={wayTo(pick)} target="_blank" rel="noreferrer"><Icon name="arrow" size={20} />{t('পথ দেখুন', 'Directions')}{here && <span className="tnum font-normal">{n(((nearest([pick], here)[0].m ?? 0) / 1000).toFixed(1))} {t('কিমি', 'km')}</span>}</a>}
          {pick.kind === 'mine' && <Link className="btn btn-main mt-3 w-full" href="/my">{t('অবস্থা দেখুন', 'See the status')}</Link>}
        </section>
      )}
      <Sheet open={info} onClose={() => setInfo(false)} title={t('এই ম্যাপে কী আছে', 'What this map shows')}>
        <ul className="space-y-3">
          <li className="flex gap-3"><span aria-hidden className="mt-1 size-5 shrink-0 rounded-sm border border-[#e0b15d] bg-[#fae6c5]" /><span>{t('রঙিন ইউনিয়নে এখন SOS চালু আছে। কার বাড়ি বা কোথায়, সেটা কাউকে দেখানো হয় না।', 'A coloured union has an open SOS now. Whose home or where exactly is never shown to anyone.')}</span></li>
          <li className="flex gap-3"><Icon name="alert" className="text-sos" /><span>{t('নিজের পাঠানো SOS শুধু এই ফোনেই দেখা যায়।', 'Your own SOS is shown only on this phone.')}</span></li>
          <li className="flex gap-3"><Icon name="boat" className="text-deep" /><span>{t('উদ্ধারকারী দলের জায়গা নিরাপত্তার জন্য সবাইকে দেখানো হয় না। দল পাঠানো হলে “আমার SOS” পাতায় দলের নাম আসে।', 'Where rescue teams are is not public, for their safety. When a team is sent to you, its name appears on “My SOS”.')}</span></li>
          <li className="flex gap-3"><Icon name="clock" className="text-soft" /><span>{at ? `${t('তথ্য আনা হয়েছে', 'Fetched')} ${ago(at)}. ` : ''}{(data?.areas ?? []).slice().sort((a, b) => b.count - a.count).slice(0, 3).map((a) => { const u = unionById(a.union_id); return `${lang === 'bn' ? u?.bn : u?.en} ${n(a.count)}` }).join(', ')}</span></li>
        </ul>
      </Sheet>
    </Shell>
  )
}
