'use client'
import { useMemo, useState } from 'react'
import type { PublicFacts } from '@/core/citizen'
import { freePlaces } from '@/core/allocate'
import { DISTRICTS, district } from '@/core/districts'
import { DANGER_LABEL } from '@/core/score'
import { findServices, isComplete, SERVICE_KINDS, SERVICE_LABEL, serviceName, sourcePage, type ServiceKind } from '@/core/services'
import { useAgo, useLang } from '@/lib/lang'
import { useHere } from '@/lib/here'
import { useServices } from '@/lib/services'
import { DistrictSelect } from '../account'
import { Icon } from '../icons'
import { Bones, Empty, Note, Tag } from '../kit'
import { EmergencyMap, type Work } from '../places'
import { useDesk } from './desk'
import { placeName, TEAM_ICON } from './incidents'
import { Page, Search } from './people'

/** The same map that everybody has, with the exact cases and teams on top. Only this room gets those. */
export function DeskMap({ open }: { open: (id: string) => void }) {
  const { world, mode, now } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), spot = useHere(null)
  const facts = useMemo<PublicFacts>(() => ({
    shelters: world.shelters.filter((s) => s.status === 'open').map((s) => ({ id: s.id, name: s.name, lat: s.lat, lng: s.lng, has_medical: s.has_medical, free: freePlaces(s) })),
    road_blocks: world.road_blocks.filter((b) => !b.cleared_at).map((b) => ({ id: b.id, lat: b.lat, lng: b.lng, radius_m: b.radius_m, affects: b.affects, label: b.label, marked_at: b.marked_at })),
    water_levels: [], areas: [], floods: (world.flood_marks ?? []).filter((f) => !f.ended_at),
  }), [world.shelters, world.road_blocks, world.flood_marks])
  const work = useMemo<Work>(() => ({
    cases: world.incidents.filter((i) => (i.status === 'open' || i.status === 'assigned') && i.lat != null).map((i) => ({ id: i.id, lat: i.lat!, lng: i.lng!, sure: i.verify === 'confirmed', label: `${i.code}: ${placeName(i, lang)}`, text: `${say(DANGER_LABEL[i.danger])}, ${t(`${n(i.people)} জন`, `${i.people} people`)}. ${i.status === 'assigned' ? t('দল যাচ্ছে', 'A team is going') : t('দলের অপেক্ষায়', 'Waiting for a team')}, ${ago(i.first_report_at, Date.parse(now))}` })),
    teams: world.teams.filter((x) => x.status !== 'offline').map((x) => ({ id: x.id, lat: x.lat, lng: x.lng, kind: TEAM_ICON[x.kind], label: x.name, busy: x.status === 'busy', text: x.person ? (x.share && x.seen_at ? `${t('স্বেচ্ছাসেবী, শেষ দেখা', 'Volunteer, last seen')} ${ago(x.seen_at, Date.parse(now))}` : t('স্বেচ্ছাসেবী। জায়গা দেখান না, তাই নিজের এলাকা ধরে দেখানো।', 'Volunteer. Does not share the place, so this is the area of work.')) : t(`${n(x.capacity)} জনের জায়গা`, `Room for ${x.capacity}`) })),
  }), [world.incidents, world.teams, lang, n, t, now]) // eslint-disable-line react-hooks/exhaustive-deps
  return <EmergencyMap className="w-full" facts={facts} here={spot.here} ask={() => void spot.ask()} busy={spot.state === 'busy'} work={work} onCase={open} drill={mode === 'drill'} />
}
/** What the app knows about hospitals, stations and shelters, and in which districts the open data has gaps. */
export function Services() {
  const { t, n, lang } = useLang(), bn = lang === 'bn', { list: all, at, fail, again } = useServices(), [d, setD] = useState(''), [kind, setKind] = useState<ServiceKind | ''>(''), [q, setQ] = useState(''), [max, setMax] = useState(40), kinds = SERVICE_KINDS.filter((k) => k !== 'other')
  const table = useMemo(() => { const m = new Map<string, Record<string, number>>(); for (const s of all ?? []) { const r = m.get(s.district) ?? {}; r[s.kind] = (r[s.kind] ?? 0) + 1; m.set(s.district, r) } return m }, [all])
  const found = useMemo(() => (all ? findServices(all, { text: q, kinds: kind ? [kind] : undefined, district: d || null }) : []), [all, q, kind, d]), pick = !!(d || kind || q.trim())
  const total = (k: ServiceKind) => (all ?? []).filter((s) => s.kind === k).length
  return (
    <Page title={t('জরুরি সেবা', 'Emergency services')} note={t(`OpenStreetMap আর REACH/HDX-এর খোলা তথ্য, ${n(at ?? '')}। তালিকা অসম্পূর্ণ, আর ResQNet জায়গাগুলো নিজে দেখে আসেনি। দরকারে আগে ফোন করে জেনে নিন।`, `Open data of OpenStreetMap and REACH/HDX, ${at ?? ''}. The list is not complete, and ResQNet has not visited the places. Call first when it matters.`)}>
      {!all ? (fail ? <Note tone="bad">{t('তালিকা আনা যায়নি।', 'The list could not be fetched.')} <button className="min-h-11 font-bold underline" onClick={again}>{t('আবার চেষ্টা', 'Try again')}</button></Note> : <Bones rows={6} />) : <>
        <ul className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">{kinds.map((k) => <li key={k}><button type="button" aria-pressed={kind === k} onClick={() => { setKind(kind === k ? '' : k); setMax(40) }} className={`card press w-full p-3.5 text-left ${kind === k ? '!border-deep !bg-pale' : ''}`}><span style={{ color: SERVICE_LABEL[k].tone }}><Icon name={SERVICE_LABEL[k].icon} size={22} /></span><b className="tnum mt-1 block text-[24px] leading-tight text-deep">{n(total(k))}</b><span className="text-[14.5px]">{bn ? SERVICE_LABEL[k].bn : SERVICE_LABEL[k].many}</span></button></li>)}</ul>
        <div className="mb-4 flex flex-wrap items-center gap-2.5"><div className="w-[200px] max-sm:w-full"><DistrictSelect id="s-d" value={d} any={t('সব জেলা', 'All districts')} onChange={(x) => { setD(x); setMax(40) }} /></div><Search value={q} set={setQ} label={t('নাম দিয়ে খুঁজুন', 'Search by name')} /></div>
        {pick ? (!found.length ? <Empty icon="search" title={t('এই খোঁজে কিছু নেই', 'Nothing fits this search')} text={t('খোলা তথ্যে নেই মানে জায়গাটি নেই, তা নয়।', 'Missing in the open data does not mean that the place does not exist.')} /> : <><p className="mb-2 text-[15px] text-soft">{t(`${n(found.length)}টি জায়গা`, `${found.length} places`)}</p><ul className="card rows">{found.slice(0, max).map((s) => <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3"><span style={{ color: SERVICE_LABEL[s.kind].tone }}><Icon name={SERVICE_LABEL[s.kind].icon} size={22} /></span><span className="min-w-0 flex-1 basis-[220px] leading-snug"><b className="block break-words">{serviceName(s, bn)}</b><span className="block text-[14.5px] text-soft">{[s.addr, bn ? district(s.district)?.bn : district(s.district)?.en].filter(Boolean).join(', ')}</span></span>{!isComplete(s) && <Tag tone="amber">{t('তথ্য অসম্পূর্ণ', 'Incomplete')}</Tag>}{s.phone && <a className="btn btn-small tnum" href={`tel:${s.phone.split(/[;,/]/)[0].replace(/[^\d+]/g, '')}`}><Icon name="phone" size={17} />{t('ফোন', 'Call')}</a>}<a className="min-h-11 content-center text-[14.5px] font-semibold text-deep underline" href={sourcePage(s)} target="_blank" rel="noreferrer">{t('উৎস', 'Source')}</a></li>)}</ul>{found.length > max && <button className="btn mt-4 w-full" onClick={() => setMax(max + 100)}>{t(`আরও দেখুন (${n(found.length - max)})`, `Show more (${found.length - max})`)}</button>}</>)
          : <section className="card overflow-x-auto"><table className="w-full min-w-[640px] text-[15px]"><caption className="px-4 pt-3 pb-2 text-left"><b className="block text-[17px]">{t('জেলা ধরে', 'By district')}</b><span className="text-soft">{t('শূন্য মানে এই খোলা তথ্যে নেই, জেলায় সেবা নেই তা নয়।', 'Zero means missing in this open data, not that the district has none.')}</span></caption><thead><tr className="border-y border-line text-left text-soft"><th scope="col" className="px-4 py-2 font-medium">{t('জেলা', 'District')}</th>{kinds.map((k) => <th scope="col" key={k} className="px-2 text-right font-medium last:pr-4">{bn ? SERVICE_LABEL[k].bn : SERVICE_LABEL[k].many}</th>)}</tr></thead>
            <tbody>{[...DISTRICTS].sort((a, b) => (bn ? a.bn.localeCompare(b.bn, 'bn') : a.en.localeCompare(b.en))).map((x) => <tr key={x.id} className="border-b border-line last:border-0"><th scope="row" className="px-4 text-left font-medium"><button type="button" className="min-h-11 text-deep underline" onClick={() => { setD(x.id); setMax(40) }}>{bn ? x.bn : x.en}</button></th>{kinds.map((k) => { const v = table.get(x.id)?.[k] ?? 0; return <td key={k} className={`tnum px-2 text-right last:pr-4 ${v ? '' : 'font-semibold text-warndark'}`}>{n(v)}</td> })}</tr>)}</tbody></table></section>}
      </>}
    </Page>
  )
}
