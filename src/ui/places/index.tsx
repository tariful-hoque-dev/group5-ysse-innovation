'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { KIND_LABEL } from '@/core/account'
import type { PublicFacts } from '@/core/citizen'
import { district as districtById, districtAt, DISTRICTS } from '@/core/districts'
import { distanceM, unionById } from '@/core/geo'
import { findServices, isComplete, SERVICE_KINDS, SERVICE_LABEL, serviceName, sourcePage, type Service, type ServiceKind } from '@/core/services'
import type { LatLng } from '@/core/types'
import { FLOODS } from '@/data/floods'
import { wayTo, type Here } from '@/lib/here'
import { useFar } from '@/lib/far'
import { useAgo, useLang } from '@/lib/lang'
import type { Near } from '@/lib/near'
import { useServices } from '@/lib/services'
import { DistrictSelect } from '../account'
import { KIND as PAST, RISK_TONE, stepOf } from '../country/layers'
import { Icon } from '../icons'
import { Bones, Tag } from '../kit'
import { areaPin, dotPin, mePin, placePin, roundPin, sosPin } from '../pins'
import { Sheet } from '../sheet'
import type { Mark, Zone } from './lite'

const Coming = () => { const { t } = useLang(); return <div className="grid h-full place-items-center bg-[#dfe5ec]"><p role="status" className="rounded-full bg-white px-4 py-2 text-[15px] font-medium shadow-1">{t('ম্যাপ আসছে…', 'The map is opening…')}</p></div> }
export const LiteMap = dynamic(() => import('./lite'), { ssr: false, loading: Coming })
export const ZONE = { flooded: { color: '#b3261e', fill: '#d93636' }, watch: { color: '#855200', fill: '#e9a23b' }, unsure: { color: '#5a6675', fill: '#8b97a5' } }
export const zoneOf = (f: { level: string; verified: boolean }) => (!f.verified ? ZONE.unsure : f.level === 'flooded' ? ZONE.flooded : ZONE.watch)
/** Cases and teams with their exact place. Only the control room and the rescuers have them. */
export type Work = { cases: (LatLng & { id: string; label: string; sure: boolean; text?: string })[]; teams: (LatLng & { id: string; label: string; kind: string; busy: boolean; text?: string })[] }
type Info = LatLng & { id: string; icon: string; tone: string; title: string; tag?: ReactNode; lines: ReactNode[]; service?: Service; to?: string; open?: () => void }
type Extra = 'floods' | 'unsure' | 'blocks' | 'people' | 'sos' | 'sat' | 'past' | 'risk'

/** One map of all emergency services in Bangladesh, the same for a user, a volunteer and the control room. Everything else lies on it as a layer that can be turned off. */
export function EmergencyMap({ facts, here, ask, busy, near, work, onCase, drill, first = null, className = '' }: { facts: PublicFacts | null; here: Here | null; ask: () => void; busy: boolean; near?: Near; work?: Work; onCase?: (id: string) => void; drill: boolean; first?: ServiceKind | null; className?: string }) {
  const { t, n, lang } = useLang(), bn = lang === 'bn', ago = useAgo(), far = useFar(), { list: all, at, fail, again } = useServices()
  const [text, setText] = useState(''), [kind, setKind] = useState<ServiceKind | null>(first), [dist, setDist] = useState(''), [sel, setSel] = useState<string | null>(null), [side, setSide] = useState<'map' | 'list'>('map'), [layers, setLayers] = useState(false), [focus, setFocus] = useState<(LatLng & { zoom?: number }) | null>(null)
  const [on, setOn] = useState<Record<Extra, boolean>>({ floods: true, unsure: true, blocks: true, people: true, sos: true, sat: false, past: false, risk: false }), me = here?.from === 'gps' ? here : null
  // The map goes to the person once by itself, and again after a press on the button.
  const wants = useRef(true)
  useEffect(() => { if (here && wants.current) { wants.current = false; setFocus({ lat: here.lat, lng: here.lng, zoom: 11 }) } }, [here?.lat, here?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  // The place to count from: the phone, or the middle of the chosen district.
  const start = useMemo<LatLng | null>(() => (dist && (!here || districtAt(here)?.id !== dist) ? { lat: districtById(dist)!.at[0], lng: districtById(dist)!.at[1] } : here), [dist, here?.lat, here?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => (all ? findServices(all, { text, kinds: kind ? [kind] : undefined, district: dist || null }) : []), [all, text, kind, dist])
  const list = useMemo(() => text.trim() ? findServices(shown, { text, from: start, max: 60 }) : shown.map((s) => ({ ...s, m: start ? distanceM(start, s) : null })).sort((a, b) => (start ? a.m! - b.m! : Number(isComplete(b)) - Number(isComplete(a)))).slice(0, 60), [shown, start, text])
  const count = useMemo(() => { const c = {} as Record<ServiceKind, number>; for (const s of all ?? []) if (!dist || s.district === dist) c[s.kind] = (c[s.kind] ?? 0) + 1; return c }, [all, dist])
  const go = (id: string, p: LatLng, zoom?: number) => { setSel(id); setSide('map'); setFocus({ lat: p.lat, lng: p.lng, zoom }) }

  const infos = useMemo<Info[]>(() => [
    ...(!kind || kind === 'shelter' ? facts?.shelters ?? [] : []).map((s): Info => ({ id: s.id, lat: s.lat, lng: s.lng, icon: 'shelter', tone: '#014c2b', title: s.name, to: s.id, tag: <Tag tone="green">{t('এখন খোলা', 'Open now')}</Tag>, lines: [t(`${n(s.free)} জনের জায়গা খালি`, `Room for ${s.free} people`), ...(s.has_medical ? [t('চিকিৎসার ব্যবস্থা আছে', 'Medical help is available')] : []), t('কন্ট্রোল রুমের তথ্য', 'From the control room')] })),
    ...(on.floods || on.unsure ? (facts?.floods ?? []).filter((f) => (f.verified ? on.floods : on.unsure)) : []).map((f): Info => ({ id: f.id, lat: f.lat, lng: f.lng, icon: 'drop', tone: zoneOf(f).color, title: f.name, tag: f.verified ? <Tag tone={f.level === 'flooded' ? 'red' : 'amber'}>{f.level === 'flooded' ? t('পানিতে ডুবে আছে', 'Under water') : t('পানি বাড়ছে', 'Water rising')}</Tag> : <Tag>{t('যাচাই হয়নি', 'Not verified')}</Tag>, lines: [f.note, `${t('সূত্র', 'Source')}: ${f.source}`, `${t('জানানো হয়েছে', 'Reported')} ${ago(f.marked_at)}`].filter(Boolean) })),
    ...(on.blocks ? facts?.road_blocks ?? [] : []).map((b): Info => ({ id: b.id, lat: b.lat, lng: b.lng, icon: 'block', tone: '#b3261e', title: b.affects === 'water' ? t('নৌপথ বন্ধ', 'Waterway blocked') : t('রাস্তা বন্ধ', 'Road blocked'), lines: [b.label, ago(b.marked_at)].filter(Boolean) })),
    ...(on.people ? near?.list ?? [] : []).map((p, k): Info => ({ id: `v${k}:${p.no ?? p.name}`, lat: p.lat, lng: p.lng, icon: p.kind, tone: p.status === 'free' ? '#25865a' : '#855200', title: p.name, tag: <Tag tone={p.status === 'free' ? 'green' : 'amber'}>{p.status === 'free' ? t('কাজে নামতে পারবেন', 'Available') : t('একটি উদ্ধারে আছেন', 'On a rescue')}</Tag>, lines: [t(KIND_LABEL[p.kind].bn, KIND_LABEL[p.kind].en), t('জায়গা প্রায় ১ কিলোমিটার ধরে দেখানো, ঠিক জায়গা নয়।', 'The place is shown to about 1 km, not exactly.'), `${t('শেষ দেখা', 'Last seen')} ${ago(p.seen_at)}`] })),
    ...(on.sos && !work ? facts?.areas ?? [] : []).flatMap((a): Info[] => { const u = unionById(a.union_id); return u && a.count ? [{ id: `area:${u.id}`, lat: u.lat, lng: u.lng, icon: 'alert', tone: '#d93636', title: t(`${u.bn}: ${n(a.count)}টি SOS চালু`, `${u.en}: ${a.count} open SOS`), lines: [t('পুরো এলাকার সংখ্যা। কার বাড়ি বা কোথায়, তা দেখানো হয় না।', 'The number for the whole area. Whose home or where exactly is not shown.')] }] : [] }),
    ...(on.sos ? work?.cases ?? [] : []).map((c): Info => ({ id: c.id, lat: c.lat, lng: c.lng, icon: 'alert', tone: '#d93636', title: c.label, tag: <Tag tone={c.sure ? 'red' : 'grey'}>{c.sure ? t('নিশ্চিত', 'Confirmed') : t('নিশ্চিত নয়', 'Not confirmed')}</Tag>, lines: c.text ? [c.text] : [], open: onCase && (() => onCase(c.id)) })),
    ...(on.people ? work?.teams ?? [] : []).map((x): Info => ({ id: x.id, lat: x.lat, lng: x.lng, icon: x.kind, tone: x.busy ? '#855200' : '#25865a', title: x.label, tag: <Tag tone={x.busy ? 'amber' : 'green'}>{x.busy ? t('কাজে আছে', 'On a rescue') : t('খালি', 'Free')}</Tag>, lines: x.text ? [x.text] : [] })),
    ...(on.past ? FLOODS : []).map((f): Info => { const d = districtById(f.d)!; return { id: `past:${f.d}`, lat: d.at[0], lng: d.at[1], icon: 'history', tone: PAST[f.kind].tone, title: `${bn ? d.bn : d.en}: ${bn ? PAST[f.kind].bn : PAST[f.kind].en}`, tag: <Tag>{t('আগের ঘটনা', 'In the past')}</Tag>, lines: [bn ? f.factBn : f.factEn, <a key="s" className="underline" href={f.url} target="_blank" rel="noreferrer">{f.source}</a>] } }),
  ], [facts, on, near?.list, work, kind, bn, t, n]) // eslint-disable-line react-hooks/exhaustive-deps
  const marks = useMemo<Mark[]>(() => [
    ...shown.map((s): Mark => { const x = SERVICE_LABEL[s.kind]; return { id: s.id, lat: s.lat, lng: s.lng, group: sel !== s.id, z: sel === s.id ? 5000 : 0, label: `${bn ? x.bn : x.en}: ${serviceName(s, bn)}`, html: sel === s.id ? placePin(x.icon, x.tone, true) : dotPin(x.icon, x.tone, s.kind === 'clinic' || s.kind === 'police', false), onClick: () => setSel(s.id) } }),
    ...infos.map((x): Mark => ({ id: x.id, lat: x.lat, lng: x.lng, z: sel === x.id ? 5000 : x.icon === 'alert' ? 900 : 400, label: x.title, onClick: () => setSel(x.id),
      html: x.id.startsWith('area:') ? areaPin(n(facts!.areas.find((a) => `area:${a.union_id}` === x.id)?.count ?? 0), sel === x.id) : x.icon === 'alert' ? sosPin('!', !work?.cases.find((c) => c.id === x.id)?.sure) : x.icon === 'shelter' ? placePin('shelter', x.tone, sel === x.id) : roundPin(x.icon, x.tone, sel === x.id || x.icon === 'block') })),
    ...(me ? [{ id: 'me', lat: me.lat, lng: me.lng, z: 6000, html: mePin(), label: `${t('আপনি এখানে', 'You are here')}${me.m ? t(`, প্রায় ${n(Math.round(me.m))} মিটারের মধ্যে`, `, to about ${Math.round(me.m)} m`) : ''}` }] : []),
  ], [shown, infos, sel, bn, me?.lat, me?.lng, me?.m, n, t]) // eslint-disable-line react-hooks/exhaustive-deps
  const zones = useMemo<Zone[]>(() => [
    ...(facts?.floods ?? []).filter((f) => (f.verified ? on.floods : on.unsure)).map((f): Zone => ({ id: f.id, lat: f.lat, lng: f.lng, r: f.radius_m, ...zoneOf(f), dash: !f.verified, label: f.name, onClick: () => setSel(f.id) })),
    ...(on.blocks ? facts?.road_blocks ?? [] : []).map((b): Zone => ({ id: b.id, lat: b.lat, lng: b.lng, r: Math.max(40, b.radius_m), color: '#b3261e', fill: '#fff', dash: true, label: b.label })),
  ], [facts, on.floods, on.unsure, on.blocks])
  const shade = useMemo(() => (on.risk ? Object.fromEntries(DISTRICTS.filter((d) => d.risk != null).map((d) => [d.id, RISK_TONE[stepOf(d.risk!)]])) : undefined), [on.risk])

  const s = sel ? all?.find((x) => x.id === sel) : undefined, x = sel ? infos.find((i) => i.id === sel) : undefined, p: LatLng | undefined = s ?? x, dst = p && here ? distanceM(here, p) : null
  const card = p && (
    <section key={sel} aria-live="polite" className="card rise absolute inset-x-3 bottom-7 z-[600] mx-auto max-h-[62%] max-w-[460px] overflow-y-auto p-4 shadow-2 md:right-auto md:left-4 md:w-[380px]">
      <div className="flex items-start gap-3"><span style={{ color: s ? SERVICE_LABEL[s.kind].tone : x!.tone }}><Icon name={s ? SERVICE_LABEL[s.kind].icon : x!.icon} size={27} /></span>
        <div className="min-w-0 flex-1 text-[15px] leading-snug">
          <h2 className="mb-1 text-[17px] font-bold break-words">{s ? serviceName(s, bn) : x!.title}</h2>
          {s ? <>
            <p className="mb-1 flex flex-wrap gap-1.5"><Tag tone="green">{bn ? SERVICE_LABEL[s.kind].bn : SERVICE_LABEL[s.kind].en}</Tag><Tag tone={isComplete(s) ? 'grey' : 'amber'}>{isComplete(s) ? t('নাম ও ফোন আছে', 'Name and phone known') : t('তথ্য অসম্পূর্ণ', 'Incomplete record')}</Tag></p>
            <p className="text-soft">{[s.addr, districtById(s.district) && (bn ? districtById(s.district)!.bn : districtById(s.district)!.en)].filter(Boolean).join(', ')}</p>
            {s.open && <p className="text-soft">{t('সময়', 'Hours')}: {s.open === '24/7' ? t('দিনরাত খোলা', 'day and night') : s.open}</p>}
            {(s.kind === 'shelter' || s.kind === 'cyclone') && <p className="text-warndark">{t('এখন খোলা কি না, এই তথ্যে নেই। যাওয়ার আগে জেনে নিন।', 'This record does not say whether it is open now. Ask before you go.')}</p>}
          </> : <>{x!.tag && <p className="mb-1">{x!.tag}</p>}{x!.lines.map((l, k) => <p key={k} className="break-words text-soft">{l}</p>)}</>}
          {dst != null && <p className="tnum mt-1 font-semibold">{t('সোজা দূরত্ব', 'Straight distance')}: {far(dst)}</p>}
        </div>
        <button type="button" className="btn-icon press -mt-2 -mr-2" aria-label={t('বন্ধ করুন', 'Close')} onClick={() => setSel(null)}><Icon name="cross" size={20} /></button></div>
      {(s || x!.to) && <div className="mt-3 flex flex-wrap gap-2.5">
        <Link className="btn btn-main min-w-[130px] flex-1 !px-3" href={`/navigate?to=${encodeURIComponent(sel!)}${drill ? '&mode=drill' : ''}`}><Icon name="compass" size={20} />{t('পথ দেখুন', 'Show the way')}</Link>
        {s?.phone && <a className="btn tnum flex-1 !px-3" href={`tel:${s.phone.split(/[;,/]/)[0].replace(/[^\d+]/g, '')}`}><Icon name="phone" size={19} />{t('ফোন করুন', 'Call')}</a>}
        <a className="btn flex-1 !px-3" href={wayTo(p)} target="_blank" rel="noreferrer">Google Maps</a></div>}
      {x?.open && <button type="button" className="btn btn-main mt-3 w-full" onClick={x.open}>{t('ঘটনা খুলুন', 'Open the case')}</button>}
      {s && <p className="mt-2.5 text-[13.5px] text-soft">{t('উৎস', 'Source')}: <a className="underline" href={sourcePage(s)} target="_blank" rel="noreferrer">{s.from === 'reach' ? 'REACH / HDX (2019)' : 'OpenStreetMap'}</a>{at && ` · ${at}`}. {t('ResQNet এই জায়গা নিজে দেখে আসেনি।', 'ResQNet has not visited this place.')}</p>}
    </section>)
  const rows = <ul className="rows">{list.map((s) => <li key={s.id}><button type="button" className={`press flex min-h-[60px] w-full items-center gap-3 px-4 py-2 text-left ${sel === s.id ? 'bg-pale' : ''}`} onClick={() => go(s.id, s, 15)}><span style={{ color: SERVICE_LABEL[s.kind].tone }}><Icon name={SERVICE_LABEL[s.kind].icon} size={22} /></span><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium break-words">{serviceName(s, bn)}</span><span className="block text-[14px] text-soft">{bn ? SERVICE_LABEL[s.kind].bn : SERVICE_LABEL[s.kind].en}, {bn ? districtById(s.district)?.bn : districtById(s.district)?.en}</span></span><span className="tnum shrink-0 text-[14px] text-soft">{far(s.m)}</span></button></li>)}</ul>
  const switches: [Extra, string, string, ReactNode][] = [
    ['floods', t('নিশ্চিত প্লাবিত এলাকা', 'Verified flooded areas'), t('কন্ট্রোল রুম সূত্র দেখে যাচাই করেছে। লাল মানে পানিতে ডুবে আছে, কমলা মানে পানি বাড়ছে।', 'Checked by the control room against a source. Red is under water, amber is rising.'), <><Ring key="a" c={ZONE.flooded} /><Ring key="b" c={ZONE.watch} /></>],
    ['unsure', t('যাচাই না হওয়া খবর', 'Unverified reports'), t('এখনো কেউ নিশ্চিত করেনি।', 'Nobody has confirmed them yet.'), <Ring key="c" c={ZONE.unsure} dash />],
    ['sos', work ? t('SOS', 'SOS') : t('ResQNet-এর SOS, এলাকা ধরে', 'ResQNet SOS by area'), work ? t('প্রতিটি চালু ঘটনা।', 'Every open case.') : t('শুধু সংখ্যা। কারও বাড়ি দেখানো হয় না।', 'Only numbers. No home is shown.'), <span key="d" className="grid size-5 place-items-center rounded-full bg-sos text-[12px] font-bold text-white">!</span>],
    ['people', work ? t('দল ও স্বেচ্ছাসেবী', 'Teams and volunteers') : t('স্বেচ্ছাসেবী', 'Volunteers'), work ? t('কাজে থাকা সব দল।', 'All teams on duty.') : near?.state === 'login' ? t('দেখতে লগইন লাগবে।', 'You need to log in to see them.') : t('যাঁরা জায়গা দেখাতে রাজি, প্রায় ১ কিলোমিটার ধরে।', 'Those who agreed to be seen, to about 1 km.'), <Icon key="e" name="boat" size={18} className="text-leaf" />],
    ['blocks', t('বন্ধ রাস্তা', 'Closed roads'), t('কন্ট্রোল রুম যা জানে।', 'What the control room knows.'), <Icon key="f" name="block" size={18} className="text-sosdark" />],
    ['sat', t('স্যাটেলাইটে দেখা পানি', 'Water seen by satellite'), t('NASA-র ৩ দিনের ছবি, মাটিতে যাচাই করা নয়। নদী আর ধানক্ষেতও দেখাতে পারে। ইন্টারনেট লাগে।', 'NASA picture made from 3 days, not checked on the ground. It may also show rivers and paddy fields. Needs internet.'), null],
    ['past', t('আগের বন্যা', 'Past floods'), t('১৯টি জেলার উৎসসহ ইতিহাস। এখনকার অবস্থা নয়।', 'History of 19 districts with sources. Not the situation now.'), <Icon key="g" name="history" size={18} className="text-tide" />],
    ['risk', t('বন্যার ঝুঁকি', 'Flood risk'), t('সরকারি INFORM সূচক ২০২২। হিসাব করা ঝুঁকি, এখনকার সতর্কতা নয়।', 'Government INFORM index 2022. An estimated risk, not a warning about now.'), <span key="h" className="flex">{RISK_TONE.map((c) => <i key={c} className="h-3.5 w-3 border-y border-[#8fa0b0]" style={{ background: c }} />)}</span>],
  ]
  const chips = <div className="scroll-x" role="group" aria-label={t('কোন সেবা দেখবেন', 'Which services to show')}><button type="button" className="chip shadow-1" aria-pressed={!kind} onClick={() => { setKind(null); setSel(null) }}>{t('সব', 'All')}</button>{SERVICE_KINDS.filter((k) => k !== 'other').map((k) => <button type="button" key={k} className="chip shadow-1" aria-pressed={kind === k} onClick={() => { setKind(kind === k ? null : k); setSel(null) }}><span style={{ color: SERVICE_LABEL[k].tone }}><Icon name={SERVICE_LABEL[k].icon} size={18} /></span>{bn ? SERVICE_LABEL[k].bn : SERVICE_LABEL[k].many}<span className="tnum text-soft">{all ? n(count[k] ?? 0) : ''}</span></button>)}</div>
  const search = <div className="flex gap-2"><label className="relative min-w-0 flex-1"><span className="sr-only">{t('জায়গা খুঁজুন', 'Search for a place')}</span><Icon name="search" size={19} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-soft" /><input type="search" className="field !min-h-12 !pl-10" maxLength={60} placeholder={t('হাসপাতাল, থানা বা জায়গার নাম', 'Hospital, station or place')} value={text} onChange={(e) => { setText(e.target.value); setSel(null) }} /></label><div className="w-[118px] shrink-0"><DistrictSelect id="where" value={dist} any={t('সারা দেশ', 'All districts')} onChange={(d) => { wants.current = false; setDist(d); setSel(null); const x = districtById(d); setFocus(x ? { lat: x.at[0], lng: x.at[1], zoom: 10 } : { lat: 23.75, lng: 90.35, zoom: 6.5 }) }} /></div></div>
  const none = !!all && !list.length && <div className="px-4 py-6 text-center text-soft"><p>{t('এই খোঁজে কোনো জায়গা নেই।', 'No place fits this search.')}</p><button type="button" className="btn btn-small mt-3" onClick={() => { setText(''); setKind(null); setDist('') }}>{t('সব দেখুন', 'Show all')}</button></div>
  const wait = !all && (fail ? <div className="p-4" role="alert">{t('জায়গার তালিকা আনা যায়নি।', 'The list of places could not be fetched.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={again}>{t('আবার চেষ্টা', 'Try again')}</button></div> : <Bones rows={5} />)
  return (
    <div className={`flex h-full min-h-0 flex-col pair:flex-row ${className}`}>
      <div className={`flex min-h-0 flex-col border-line bg-white pair:w-[340px] pair:shrink-0 pair:border-r ${side === 'list' ? 'flex-1 pair:flex-none' : ''}`}>
        <div className="shrink-0 space-y-2.5 border-b border-line px-3 pt-3 pb-2.5">{search}{chips}
          <div className="seg pair:!hidden" role="group" aria-label={t('ম্যাপ না তালিকা', 'Map or list')}>{(['map', 'list'] as const).map((k) => <button type="button" key={k} className="!min-h-10" aria-pressed={side === k} onClick={() => setSide(k)}>{k === 'map' ? t('ম্যাপ', 'Map') : t(`তালিকা ${all ? n(shown.length) : ''}`, `List ${all ? shown.length : ''}`)}</button>)}</div></div>
        <div className={`thin min-h-0 flex-1 overflow-y-auto overscroll-contain ${side === 'list' ? '' : 'hidden pair:block'}`}>
          {!start && <button type="button" className="press flex min-h-[52px] w-full items-center gap-3 border-b border-line px-4 text-left font-medium text-deep" onClick={ask}><Icon name="gps" size={20} />{busy ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('আমার কাছেরটা আগে দেখান', 'Show the closest first')}</button>}
          {wait || none || rows}
          {all && <p className="px-4 py-3 text-[13.5px] text-soft">{t(`${n(shown.length)}টি জায়গা। OpenStreetMap ও REACH-এর খোলা তথ্য, ${n(at ?? '')}। তালিকা অসম্পূর্ণ: যেমন দেশের ফায়ার স্টেশনের প্রায় তিন ভাগের এক ভাগ আছে।`, `${shown.length} places. Open data of OpenStreetMap and REACH, ${at}. The list is not complete: for example, it has about a third of the fire stations of the country.`)}</p>}
        </div>
      </div>
      <div className={`relative min-h-0 min-w-0 flex-1 ${side === 'list' ? 'hidden pair:block' : ''}`}>
        <LiteMap className="h-full" label={t('জরুরি সেবার ম্যাপ', 'Map of emergency services')} marks={marks} zones={zones} focus={focus} satellite={on.sat} shade={shade} onPick={() => setSel(null)} />
        {drill && <p className="absolute top-3 left-3 z-[500] rounded bg-deep px-2.5 py-1 text-[14px] font-semibold text-white">{t('মহড়া: বন্যা, SOS ও দল বানানো', 'Drill: floods, SOS and teams are made up')}</p>}
        <div className="absolute top-3 right-3 z-[500] flex flex-col gap-2.5 [@media(max-height:480px)]:flex-row">
          <button type="button" className="btn-icon press bg-white shadow-2" aria-label={t('স্তর ও চিহ্নের অর্থ', 'Layers and what the marks mean')} onClick={() => setLayers(true)}><Icon name="layers" /></button>
          <button type="button" className="btn-icon press bg-white shadow-2" aria-label={t('আমি কোথায়', 'Where I am')} disabled={busy} onClick={() => { if (me) setFocus({ lat: me.lat, lng: me.lng, zoom: 14 }); else wants.current = true; ask() }}><Icon name="gps" className={me ? 'text-[#1f6fd1]' : ''} /></button>
        </div>
        {card}
      </div>
      <Sheet open={layers} onClose={() => setLayers(false)} title={t('স্তর ও চিহ্নের অর্থ', 'Layers and what the marks mean')}>
        <ul className="mb-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[15px]">{SERVICE_KINDS.map((k) => <li key={k} className="flex items-center gap-2"><span style={{ color: SERVICE_LABEL[k].tone }}><Icon name={SERVICE_LABEL[k].icon} size={20} /></span>{bn ? SERVICE_LABEL[k].bn : SERVICE_LABEL[k].en}</li>)}<li className="flex items-center gap-2"><span aria-hidden className="size-4 rounded-full border-[3px] border-white bg-[#1f6fd1] shadow-[0_0_0_1px_#1f6fd1]" />{t('আপনি', 'You')}</li></ul>
        <ul className="divide-y divide-line border-t border-line">{switches.map(([k, title, note, mark]) => <li key={k} className="py-1.5"><label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="size-5 shrink-0 accent-[#014c2b]" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} /><span className="flex-1">{title}</span><span className="flex gap-1">{mark}</span></label><p className="pl-8 text-[14px] leading-snug text-soft">{note}</p></li>)}</ul>
      </Sheet>
    </div>
  )
}
const Ring = ({ c, dash }: { c: { color: string; fill: string }; dash?: boolean }) => <span aria-hidden className="size-4 rounded-full border-2" style={{ borderColor: c.color, borderStyle: dash ? 'dashed' : 'solid', background: `${c.fill}55` }} />
