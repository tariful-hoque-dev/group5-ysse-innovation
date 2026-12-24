'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DANGER_LABEL } from '@/core/score'
import { sosState, STATE_LABEL } from '@/core/citizen'
import { distanceM, inServiceArea, unionById } from '@/core/geo'
import { sosId } from '@/core/id'
import type { Trip } from '@/core/roads'
import type { LatLng, RoadBlock } from '@/core/types'
import { HOSPITALS } from '@/data/hospitals'
import { SERVICE_KINDS, type ServiceKind } from '@/core/services'
import { knownFromFacts } from '@/core/tally'
import { useFacts, useMine } from '@/lib/citizen'
import { nearest, useHere, wayTo, type Here } from '@/lib/here'
import { ROUGH_M, useGpsWords } from '@/ui/place'
import { useAgo, useLang } from '@/lib/lang'
import { myHome, type MyHome } from '@/lib/store'
import { useNear } from '@/lib/near'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { Note, Shell } from '@/ui/kit'
import type { Line, Pin } from '@/ui/map'
import { EmergencyMap } from '@/ui/places'
import { areaPin, incidentPin, mePin, placePin, roundPin } from '@/ui/pins'
import { Sheet } from '@/ui/sheet'
import { Sketch } from '@/ui/sketch'

const Coming = () => { const { t } = useLang(); return <div className="relative h-full bg-[#dfe5ec]"><Sketch /><p role="status" className="absolute inset-x-0 bottom-24 mx-auto w-fit rounded-full bg-white px-4 py-2 text-[15px] font-medium shadow-sm">{t('ম্যাপ আসছে…', 'The map is opening…')}</p></div> }
const FeniMap = dynamic(() => import('@/ui/map'), { ssr: false, loading: Coming })
// The map file is asked for before the page itself is ready.
if (typeof window !== 'undefined') { void import('@/ui/map').catch(() => {}); if (new URLSearchParams(location.search).get('view') === 'bd') void import('@/ui/country').catch(() => {}) }
const country = () => import('@/ui/country'), CountryMap = dynamic(country, { ssr: false, loading: Coming })
type View = 'all' | 'feni' | 'bd'
type Kind = 'shelter' | 'hospital' | 'block' | 'river' | 'area'
type Item = LatLng & { id: string; kind: Kind | 'mine'; title: string; lines: string[]; radius?: number; way?: boolean }
const TONE: Record<Kind, string> = { shelter: '#014c2b', hospital: '#2b7ba6', block: '#b3261e', river: '#2b7ba6', area: '#d93636' }
export default function LiveMap() {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [mode, ready] = useMode(), { data, at, loading, again } = useFacts(mode, ready), { list, seen } = useMine()
  const [home, setHome] = useState<MyHome | null>(null), { here, state, why, ask } = useHere(home), words = useGpsWords(), [on, setOn] = useState<Record<Kind, boolean>>({ shelter: true, hospital: true, block: true, river: true, area: true })
  const [sel, setSel] = useState<string | null>(null), [street, setStreet] = useState(false), [focus, setFocus] = useState<LatLng | null>(null), [info, setInfo] = useState(false), [told, setTold] = useState(false)
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  const near = useNear(mode, ready)
  // The way to a hospital or shelter, worked out on the phone from our own roads. A person outside Feni can tap a place to start from.
  const [view, setView] = useState<View>('all'), [first, setFirst] = useState<ServiceKind | null | undefined>(), all = view === 'bd'
  useEffect(() => { const q = new URLSearchParams(location.search), v = q.get('view'), k = q.get('kind') as ServiceKind; setView(v === 'bd' ? 'bd' : v === 'feni' || q.has('to') ? 'feni' : 'all'); setFirst(SERVICE_KINDS.includes(k) ? k : null) }, [])
  const show = (x: View) => { setView(x); setSel(null); setRoute(false); const q = new URLSearchParams(location.search); q.delete('to'); q.delete('kind'); if (x !== 'all') q.set('view', x); else q.delete('view'); history.replaceState(null, '', `/map${q.size ? `?${q}` : ''}`) }
  const [route, setRoute] = useState(false), [start, setStart] = useState<LatLng | null>(null), [choose, setChoose] = useState(false), [trip, setTrip] = useState<Trip | null>(null)
  const from: LatLng | null = start ?? (here && inServiceArea(here) ? here : null)
  const goTo = useCallback((id: string, h: Here | null) => { setSel(id); setTold(false); setRoute(true); setChoose(false); if (!h) void ask() }, [ask])
  useEffect(() => { const to = new URLSearchParams(location.search).get('to'); if (ready && to) { setSel(to); setRoute(true) } }, [ready])
  const exact = (m: number) => t(`প্রায় ${n(m)} মিটারের মধ্যে`, `within about ${m} m`)
  const items = useMemo<Item[]>(() => [
    ...(on.hospital ? HOSPITALS.map((h) => ({ id: h.id, kind: 'hospital' as const, lat: h.lat, lng: h.lng, way: true, title: lang === 'bn' ? h.bn : h.en, lines: [h.government ? t('সরকারি হাসপাতাল', 'Government hospital') : t('বেসরকারি হাসপাতাল', 'Private hospital'), t('OpenStreetMap-এর তথ্য। এখন খোলা কি না, ফোন করে জেনে নিন।', 'From OpenStreetMap. Call to check that it is open now.')] })) : []),
    ...(on.shelter ? (data?.shelters ?? []).map((s) => ({ id: s.id, kind: 'shelter' as const, lat: s.lat, lng: s.lng, way: true, title: s.name, lines: [t(`${n(s.free)} জনের জায়গা খালি`, `Room for ${s.free} people`), ...(s.has_medical ? [t('চিকিৎসার ব্যবস্থা আছে', 'Medical help is available')] : [])] })) : []),
    ...(on.block ? (data?.road_blocks ?? []).map((b) => ({ id: b.id, kind: 'block' as const, lat: b.lat, lng: b.lng, radius: b.radius_m, title: b.affects === 'water' ? t('নৌপথ বন্ধ', 'Waterway blocked') : t('রাস্তা বন্ধ', 'Road blocked'), lines: [b.label, ago(b.marked_at)].filter(Boolean) })) : []),
    ...(on.river ? (data?.water_levels ?? []).map((w) => ({ id: w.station, kind: 'river' as const, lat: w.lat, lng: w.lng, title: w.station, lines: [`${t('পানি', 'Level')} ${n(w.level_m.toFixed(2))} ${t('মি', 'm')}, ${t('বিপদসীমা', 'danger level')} ${n(w.danger_m.toFixed(2))} ${t('মি', 'm')}`, ago(w.measured_at)] })) : []),
    ...(on.area ? (data?.areas ?? []).flatMap((a) => { const u = unionById(a.union_id); return u && !u.wide && a.count ? [{ id: `area:${u.id}`, kind: 'area' as const, lat: u.lat, lng: u.lng, title: t(`${u.bn}: ${n(a.count)}টি SOS চালু`, `${u.en}: ${a.count} open SOS`), lines: [t('পুরো ইউনিয়নের সংখ্যা। কার বাড়ি বা কোথায়, তা দেখানো হয় না।', 'The number for the whole union. Whose home or where exactly is not shown.')] }] : [] }) : []),
    ...(list ?? []).filter((o) => o.report.mode === mode && o.report.lat != null && !['done', 'closed'].includes(sosState(!!o.received_at, seen[o.id]))).map((o) => ({ id: o.id, kind: 'mine' as const, lat: o.report.lat!, lng: o.report.lng!, title: `${t('আপনার SOS', 'Your SOS')} ${sosId(o.id)}`, lines: [say(STATE_LABEL[sosState(!!o.received_at, seen[o.id])]), o.report.danger ? say(DANGER_LABEL[o.report.danger]) : ''].filter(Boolean) })),
  ], [on, data, list, seen, mode, lang, t, n, say]) // eslint-disable-line react-hooks/exhaustive-deps
  const pins = useMemo<Pin[]>(() => [
    ...items.map((x): Pin => ({ id: x.id, kind: x.kind === 'hospital' || x.kind === 'area' ? 'shelter' : x.kind === 'mine' ? 'incident' : x.kind, lat: x.lat, lng: x.lng, radius: x.radius, tone: x.radius ? TONE.block : undefined, label: x.title, selected: sel === x.id,
      html: x.kind === 'mine' ? incidentPin('alert', t('আমি', 'Me'), '#d93636', sel === x.id, false) : x.kind === 'river' ? roundPin('drop', TONE.river, sel === x.id) : x.kind === 'block' ? roundPin('block', TONE.block, true) : x.kind === 'area' ? areaPin(n(data?.areas?.find((a) => `area:${a.union_id}` === x.id)?.count ?? 0), sel === x.id) : placePin(x.kind, TONE[x.kind], sel === x.id), onClick: () => { setSel(x.id); setRoute(false); setChoose(false); setFocus({ lat: x.lat, lng: x.lng }) } })),
    ...(start && route ? [{ id: 'start', kind: 'me' as const, lat: start.lat, lng: start.lng, html: mePin(), label: t('শুরুর জায়গা', 'Starting place') }] : []),
    ...(here?.from === 'gps' && inServiceArea(here) ? [{ id: 'me', kind: 'me' as const, lat: here.lat, lng: here.lng, radius: here.m, tone: '#1f6fd1', html: mePin(), label: `${t('আপনি এখানে', 'You are here')}${here.m ? `, ${exact(here.m)}` : ''}` }] : []),
  ], [items, sel, here, t, n, start, route]) // eslint-disable-line react-hooks/exhaustive-deps
  const shade = useMemo(() => (on.area ? Object.fromEntries((data?.areas ?? []).map((a) => [a.union_id, a.count > 4 ? '#f0a5a0' : '#f8cfcc'])) : {}), [data, on.area])
  const pick = items.find((x) => x.id === sel), want = route && pick?.way ? pick : null
  useEffect(() => {
    if (!want || !from) { setTrip(null); return }
    let old = false
    void import('@/core/roads').then(({ Router }) => { if (!old) setTrip(new Router((data?.road_blocks ?? []) as unknown as RoadBlock[]).trip(from, want, 'ambulance', null)) }).catch(() => {})
    return () => { old = true }
  }, [want?.id, from?.lat, from?.lng, data?.road_blocks]) // eslint-disable-line react-hooks/exhaustive-deps
  const path = want && from && trip?.ok ? trip.route : null, lines = useMemo<Line[]>(() => (path ? [{ id: 'walk-a', pts: path.slice(0, 2), tone: 'plan' }, { id: 'way', pts: path.slice(1, -1), tone: 'active' }, { id: 'walk-b', pts: path.slice(-2), tone: 'plan' }] : []), [path])
  // From the door to the nearest road there is no known way, so that part is dotted and counted as a walk.
  const walk = path ? distanceM({ lat: path[0][0], lng: path[0][1] }, { lat: path[1][0], lng: path[1][1] }) : 0, minutes = trip?.ok ? Math.max(1, Math.round(trip.minutes + (walk / 1000 / 3) * 60)) : 0
  const known = useMemo(() => (data ? knownFromFacts({ areas: data.areas ?? [], shelters: data.shelters }) : null), [data]), now = new Date().toISOString()
  const total = (data?.areas ?? []).reduce((a, b) => a + b.count, 0)
  const chips: [Kind, string, string, number | null][] = [['shelter', 'shelter', t('আশ্রয়কেন্দ্র', 'Shelters'), data?.shelters.length ?? null], ['hospital', 'hospital', t('হাসপাতাল', 'Hospitals'), HOSPITALS.length], ['area', 'alert', t('SOS এলাকা', 'SOS areas'), data ? total : null], ['block', 'block', t('বন্ধ রাস্তা', 'Closed roads'), data?.road_blocks.length ?? null], ['river', 'drop', t('নদীর পানি', 'River level'), data?.water_levels.length ?? null]]
  return (
    <Shell title={t('জরুরি ম্যাপ', 'Emergency map')} full>
      <div className="flex h-full flex-col">
      <div role="group" aria-label={t('কোন ম্যাপ', 'Which map')} className="flex shrink-0 border-b border-line bg-white">{([['all', t('জরুরি সেবা', 'Emergency services')], ['bd', t('৬৪ জেলা', '64 districts')], ['feni', t('ফেনী', 'Feni')]] as [View, string][]).map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} className={`min-h-11 flex-1 border-b-[3px] text-[15.5px] font-semibold ${view === k ? 'border-deep text-deep' : 'border-transparent text-soft'}`} onClick={() => show(k)}>{l}</button>)}</div>
      {view === 'all' ? <div className="min-h-0 flex-1">{first !== undefined && <EmergencyMap facts={data} here={here} ask={() => void ask()} busy={state === 'busy'} near={near} drill={mode === 'drill'} first={first} />}{state === 'fail' && <p role="alert" className="card absolute inset-x-3 bottom-8 z-[900] mx-auto max-w-[420px] px-4 py-3">{words(why)}</p>}</div> : all ? <CountryMap className="flex-1" onHome={() => show('feni')} own={{ state: data ? 'ok' : loading ? 'busy' : 'away', known, at, again: () => void again(), drill: mode === 'drill', notices: (data?.alerts ?? []).filter((a) => a.ends_at > now) }} /> : <div className="relative min-h-0 flex-1">
      <FeniMap pins={pins} lines={lines} fit={path} shade={shade} focus={focus} street={street} className="h-full" onPick={(p) => { if (choose) { setStart(p); setChoose(false); return } setSel(null); setRoute(false); setTold(false) }} />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] [&_button]:pointer-events-auto [&_.scroll-x]:pointer-events-auto">
        {mode === 'drill' && <div className="bg-white shadow-1"><div className="tape" /><p className="flex items-center gap-3 px-4 text-[14px] font-semibold"><span className="flex-1">{t('মহড়ার ম্যাপ। হাসপাতাল ছাড়া সব বানানো।', 'Drill map. All but the hospitals is made up.')}</span><a href="?" className="pointer-events-auto grid min-h-11 min-w-11 place-items-center text-deep underline">{t('মহড়া ছাড়ুন', 'Leave')}</a></p></div>}
        <div className="scroll-x px-3 pt-3 pb-1" role="group" aria-label={t('ম্যাপে কী দেখবেন', 'What to show on the map')}>{chips.map(([k, icon, l, c]) => <button key={k} className="chip shadow-1" aria-pressed={on[k]} onClick={() => { setOn({ ...on, [k]: !on[k] }); setSel(null) }}><Icon name={icon} size={18} className={k === 'area' && c ? 'text-sos' : ''} />{l}{c != null && <span className="tnum text-soft">{n(c)}</span>}</button>)}</div>
        <div className="mt-2 mr-3 ml-auto flex w-12 flex-col gap-2.5 [@media(max-height:480px)]:w-auto [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:mr-16 [@media(max-height:480px)]:justify-end">
        <button className="btn-icon press bg-white shadow-2" aria-label={t('সরল বা রাস্তার ম্যাপ', 'Simple or street map')} aria-pressed={street} onClick={() => setStreet(!street)}><Icon name="layers" className={street ? 'text-leaf' : ''} /></button>
        <button className="btn-icon press bg-white shadow-2" aria-label={t('ম্যাপ সম্পর্কে', 'About this map')} onClick={() => setInfo(true)}><Icon name="info" /></button>
        <button className="btn-icon press bg-white shadow-2" aria-label={t('আমি কোথায়', 'Where I am')} disabled={state === 'busy'} onClick={async () => { setSel(null); if (here?.from === 'gps') setFocus({ lat: here.lat, lng: here.lng }); const p = await ask((s) => setFocus({ lat: s.lat, lng: s.lng })); setTold(!!p); if (p) setFocus(p) }}><Icon name="gps" className={here?.from === 'gps' ? 'text-[#1f6fd1]' : ''} /></button>
        </div>
      </div>
      {state === 'fail' && !pick && <p role="alert" className="card absolute inset-x-3 bottom-8 z-[500] mx-auto max-w-[420px] px-4 py-3">{words(why)}</p>}
      {told && !pick && state === '' && here?.from === 'gps' && here.m != null && <p role="status" className="card absolute inset-x-3 bottom-8 z-[500] mx-auto flex max-w-[420px] items-center gap-3 px-4 py-3"><Icon name="gps" size={20} className="text-[#1f6fd1]" /><span>{!inServiceArea(here) ? <>{t('আপনি ফেনীর বাইরে আছেন। এই ম্যাপ শুধু ফেনীর।', 'You are outside Feni. This map is only for Feni.')} <button className="min-h-11 font-semibold text-deep underline" onClick={() => show('all')}>{t('সারা বাংলাদেশের ম্যাপ', 'Map of all Bangladesh')}</button></> : <>{t('আপনি নীল দাগের', 'You are')} {exact(here.m)}{t(' আছেন।', ' of the blue mark.')}{here.m > ROUGH_M && ` ${t('এটি আনুমানিক জায়গা।', 'This is a rough place.')}`}</>}</span></p>}
      {!data && !loading && !pick && state !== 'fail' && <p role="status" className="card absolute inset-x-3 bottom-8 z-[500] mx-auto max-w-[420px] px-4 py-3">{t('নতুন তথ্য আনা যায়নি। হাসপাতাল দেখা যাচ্ছে।', 'New information could not be fetched. Hospitals are still shown.')} <button className="font-semibold text-deep underline" onClick={() => void again()}>{t('আবার চেষ্টা', 'Try again')}</button></p>}
      {pick && (
        <section key={pick.id} aria-live="polite" className="card rise absolute inset-x-3 bottom-7 z-[600] mx-auto max-w-[460px] p-4 shadow-2 md:right-auto md:left-4 md:w-[380px]">
          <div className="flex items-start gap-3"><Icon name={pick.kind === 'mine' || pick.kind === 'area' ? 'alert' : pick.kind === 'river' ? 'drop' : pick.kind} size={26} className={pick.kind === 'mine' || pick.kind === 'block' || pick.kind === 'area' ? 'text-sos' : 'text-deep'} /><div className="min-w-0 flex-1"><h2 className="text-[17px] leading-snug font-bold">{pick.title}</h2>{pick.lines.map((l) => <p key={l} className="text-[15px] text-soft">{l}</p>)}</div><button className="btn-icon press -mt-2 -mr-2" aria-label={t('বন্ধ করুন', 'Close')} onClick={() => { setSel(null); setRoute(false); setChoose(false) }}><Icon name="cross" size={20} /></button></div>
          {pick.way && !route && <button className="btn btn-main mt-3 w-full" onClick={() => goTo(pick.id, here)}><Icon name="arrow" size={20} />{t('এখান থেকে পথ দেখুন', 'Show the way from here')}{here && inServiceArea(here) && <span className="tnum font-normal">{n(((nearest([pick], here)[0].m ?? 0) / 1000).toFixed(1))} {t('কিমি', 'km')}</span>}</button>}
          {want && <div className="mt-3 space-y-3 border-t border-line pt-3" aria-live="polite">
            {choose ? <Note>{t('ম্যাপে যেখান থেকে যাবেন, সেখানে চাপ দিন।', 'Tap the place on the map where you will start.')}</Note>
              : !from ? <Note>{state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : here ? t('আপনি ফেনীর বাইরে আছেন। ম্যাপে শুরুর জায়গা দেখিয়ে দিন।', 'You are outside Feni. Show the starting place on the map.') : state === 'fail' ? `${words(why)} ${t('অথবা ম্যাপে শুরুর জায়গা দেখিয়ে দিন।', 'Or show the starting place on the map.')}` : t('শুরুর জায়গা দরকার।', 'A starting place is needed.')}</Note>
              : !trip ? <p className="text-soft">{t('পথ খোঁজা হচ্ছে…', 'Finding the way…')}</p>
              : trip.ok ? <div><p className="tnum text-[20px] font-bold text-deep">{n((trip.distance_m / 1000).toFixed(1))} {t('কিমি', 'km')} <span className="text-[16px] font-medium text-ink">{t(`প্রায় ${n(minutes)} মিনিট`, `about ${minutes} min`)}</span></p><p className="mt-0.5 text-[14.5px] text-soft">{here?.from === 'home' && !start ? `${t('আপনার নিবন্ধিত বাড়ি থেকে।', 'From your registered home.')} ` : ''}{walk > 150 && `${t(`প্রথমে রাস্তা পর্যন্ত প্রায় ${n(Math.round(walk / 50) * 50)} মিটার হেঁটে, তারপর গাড়িতে।`, `First about ${Math.round(walk / 50) * 50} m on foot to the road, then by car.`)} `}{t('রাস্তা শুকনো ধরে হিসাব। পথে পানি থাকলে গাড়িতে যাবেন না।', 'Counted for a dry road. Do not drive through water.')}</p></div>
              : <Note tone="bad">{trip.why === 'blocked' ? t('জানা সব রাস্তা এখন বন্ধ। কন্ট্রোল রুম বা ৯৯৯-এ ফোন করুন।', 'Every known road is closed now. Call the control room or 999.') : t('কাছে কোনো জানা রাস্তা নেই। ম্যাপে রাস্তার কাছে শুরুর জায়গা দিন।', 'No known road is near. Choose a starting place close to a road.')}</Note>}
            <div className="flex gap-2.5">{!choose && <button className="btn btn-small flex-1" onClick={() => setChoose(true)}><Icon name="pin" size={18} />{t('শুরু বদলান', 'Change start')}</button>}<a className="btn btn-small flex-1" href={wayTo(pick)} target="_blank" rel="noreferrer">{'Google Maps'}</a></div>
          </div>}
          {pick.kind === 'mine' && <Link className="btn btn-main mt-3 w-full" href="/my">{t('অবস্থা দেখুন', 'See the status')}</Link>}
        </section>
      )}
      </div>}</div>
      <Sheet open={info} onClose={() => setInfo(false)} title={t('এই ম্যাপে কী আছে', 'What this map shows')}>
        <ul className="space-y-3">
          <li className="flex gap-3"><span aria-hidden className="mt-1 size-5 shrink-0 rounded-sm border border-[#e07b76] bg-[#f8cfcc]" /><span>{t('লাল ইউনিয়নে এখন SOS চালু আছে, গোল দাগে কয়টি। কার বাড়ি বা কোথায়, সেটা কাউকে দেখানো হয় না।', 'A red union has an open SOS now, and the round mark says how many. Whose home or where exactly is never shown to anyone.')}</span></li>
          <li className="flex gap-3"><Icon name="alert" className="text-sos" /><span>{t('নিজের পাঠানো SOS শুধু এই ফোনেই দেখা যায়।', 'Your own SOS is shown only on this phone.')}</span></li>
          <li className="flex gap-3"><Icon name="boat" className="text-deep" /><span>{t('উদ্ধারকারী দলের জায়গা নিরাপত্তার জন্য সবাইকে দেখানো হয় না। দল পাঠানো হলে “আমার SOS” পাতায় দলের নাম আসে।', 'Where rescue teams are is not public, for their safety. When a team is sent to you, its name appears on “My SOS”.')}</span></li>
          <li className="flex gap-3"><Icon name="clock" className="text-soft" /><span>{at ? `${t('তথ্য আনা হয়েছে', 'Fetched')} ${ago(at)}. ` : ''}{(data?.areas ?? []).slice().sort((a, b) => b.count - a.count).slice(0, 3).map((a) => { const u = unionById(a.union_id); return `${lang === 'bn' ? u?.bn : u?.en} ${n(a.count)}` }).join(', ')}</span></li>
        </ul>
      </Sheet>
    </Shell>
  )
}
