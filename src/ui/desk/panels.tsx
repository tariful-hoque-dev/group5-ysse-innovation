'use client'
import { useState, type ReactNode } from 'react'
import { freePlaces, isActive } from '@/core/allocate'
import { CONFIG } from '@/core/config'
import { distanceM, UNIONS, unionById } from '@/core/geo'
import { nextStep, STEPS } from '@/core/silence'
import type { Channel, LatLng, Report, Shelter, Team, TeamKind } from '@/core/types'
import { useAgo, useLang } from '@/lib/lang'
import { Call, radioKeys } from '../kit'
import { Icon } from '../icons'
import { UnionSelect } from '../place'
import { useDesk, usePick } from './desk'
import { placeName, TEAM_ICON } from './incidents'
import { Orgs } from './orgs'
import { SmsRow } from './smsrow'
import { supa } from '@/lib/auth'
import type { Audit } from '@/core/types'

const H = ({ children, note }: { children: ReactNode; note?: string }) => <div className="mb-2"><h2 className="text-[22px] font-bold text-deep">{children}</h2>{note && <p className="text-[15px] text-soft">{note}</p>}</div>
const Panel = ({ children }: { children: ReactNode }) => <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 py-4">{children}</div>
const num = (f: FormData, k: string) => { const v = String(f.get(k) ?? '').trim(); return v === '' ? null : Number(v) }

function PlaceField({ spot, setSpot }: { spot: LatLng | null; setSpot: (p: LatLng) => void }) {
  const { t, lang } = useLang(), pick = usePick(), u = spot && UNIONS.reduce((a, b) => (distanceM(a, spot) < distanceM(b, spot) ? a : b))
  return <button type="button" className="btn btn-small w-full" onClick={() => pick(setSpot)}><Icon name="pin" size={18} />{u ? (lang === 'bn' ? u.bn : u.en) : t('ম্যাপে জায়গায় চাপ দিন', 'Tap the place on the map')}</button>
}

export function Inbox({ onOpen }: { onOpen: (id: string) => void }) {
  const { world, act, busy, forwarder, now, kind } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo()
  const review = world.reports.filter((r) => r.status === 'review'), person = world.reports.filter((r) => r.status === 'person'), sms = [...world.sms_messages].sort((a, b) => b.received_at.localeCompare(a.received_at)), need = sms.filter((s) => s.status === 'person')
  const waiting = world.processing_queue.filter((q) => q.state === 'waiting'), oldest = waiting.reduce<string | null>((m, q) => (!m || q.created_at < m ? q.created_at : m), null)
  const quiet = !forwarder || Date.parse(now) - Date.parse(forwarder) > CONFIG.forwarderQuietMinutes * 60e3
  const name = (id: string | null) => { const i = world.incidents.find((x) => x.id === id); return i ? `${n(i.code)} · ${placeName(i, lang)}` : '' }
  return (
    <Panel>
      <section>
        <p className="border-y border-line py-2 text-[16px]"><Icon name="clock" size={18} className="mr-1.5 inline" />{waiting.length ? t(`${n(waiting.length)}টি রিপোর্ট পড়া বাকি, সবচেয়ে পুরোনোটি ${ago(oldest!, Date.parse(now))}`, `${waiting.length} reports still to read, the oldest came ${ago(oldest!, Date.parse(now))}`) : t('সব রিপোর্ট পড়া হয়েছে।', 'Every report has been read.')}</p>
        {kind === 'server' && <p className={`flex items-center gap-2 border-b border-line py-2 text-[16px] ${quiet ? 'font-semibold text-sosdark' : ''}`}><Icon name={quiet ? 'alert' : 'sms'} size={18} />{forwarder ? t(`SMS ফোনের শেষ সংযোগ ${ago(forwarder)}`, `SMS phone last connected ${ago(forwarder)}`) : t('SMS ফোন এখনো যুক্ত হয়নি', 'The SMS phone has not connected yet')}{quiet && t('। নিচে হাতে SMS বসাতে পারবেন।', '. You can paste an SMS below.')}</p>}
      </section>
      {review.length > 0 && <section><H note={t('দুটি কি একই ঘটনা? ভুল হলে পরে আলাদা করা যাবে।', 'Are these the same incident? You can undo it later.')}>{t('সম্ভাব্য একই ঘটনা', 'Possible duplicates')}</H>
        {review.map((r) => <div key={r.id} className="border-t border-line py-3"><p className="flex flex-wrap items-center gap-2 font-semibold"><button className="min-h-9 underline" onClick={() => onOpen(r.incident_id!)}>{name(r.incident_id)}</button><Icon name="swap" size={18} /><button className="min-h-9 underline" onClick={() => onOpen(r.suggested_incident_id!)}>{name(r.suggested_incident_id)}</button></p><p className="mb-2 text-[15px] text-soft">{t(`মিল ${n(Math.round((r.match_score ?? 0) * 100))}%`, `${Math.round((r.match_score ?? 0) * 100)}% match`)}{r.raw_text && ` · “${r.raw_text.slice(0, 90)}”`}</p>
          <div className="flex gap-2"><button className="btn btn-main btn-small" disabled={busy} onClick={() => act({ type: 'merge', report_id: r.id, accept: true })}><Icon name="link" size={18} />{t('একই ঘটনা', 'Same')}</button><button className="btn btn-small" disabled={busy} onClick={() => act({ type: 'merge', report_id: r.id, accept: false })}><Icon name="split" size={18} />{t('আলাদা', 'Different')}</button></div></div>)}</section>}
      {(need.length > 0 || person.length > 0) && <section><H note={t('প্রেরককে ফোন করে জায়গা জেনে নিন।', 'Call the sender and ask for the place.')}>{t('মানুষের দেখা দরকার', 'Needs a person')}</H>
        {need.map((s) => <PersonRow key={s.id} phone={s.sender} text={s.body} at={s.received_at} onPlace={(u, p) => act({ type: 'sms_place', sms_id: s.id, union_id: u, people: p })} />)}
        {person.map((r) => <PersonRow key={r.id} phone={r.phone} text={r.raw_text || t('বিস্তারিত নেই', 'No details')} at={r.created_at} onPlace={(u) => act({ type: 'person_report', report_id: r.id, union_id: u })} onReject={() => act({ type: 'person_report', report_id: r.id, reject: true })} />)}</section>}
      <Paste />
      <NewReport />
      <section><H>{t('SMS ইনবক্স', 'SMS inbox')}</H>{!sms.length && <p className="text-soft">{t('এখনো কোনো SMS আসেনি।', 'No SMS yet.')}</p>}
        <ul>{sms.slice(0, 60).map((s) => { const at = world.reports.find((x) => x.id === s.report_id)?.incident_id; return <SmsRow key={s.id} s={s} place={at ? name(at) : ''} onOpen={at ? () => onOpen(at) : undefined} /> })}</ul></section>
    </Panel>
  )
}
function PersonRow({ phone, text, at, onPlace, onReject }: { phone: string | null; text: string; at: string; onPlace: (u: string, p: number | null) => void; onReject?: () => void }) {
  const { t, n } = useLang(), ago = useAgo(), { busy, now, mode } = useDesk(), [u, setU] = useState(''), id = `pr-${at}`
  return <div className="border-t border-line py-3"><p className="text-[15px] text-soft">{ago(at, Date.parse(now))}</p><p className="mb-2 font-semibold break-words">“{text}”</p>
    <div className="space-y-2">{phone && <Call to={phone} mode={mode} />}<UnionSelect id={id} value={u} onChange={setU} /><div className="flex gap-2"><button className="btn btn-main btn-small" disabled={!u || busy} onClick={() => onPlace(u, null)}>{t('ম্যাপে তুলুন', 'Put on the map')}</button>{onReject && <button className="btn btn-small" disabled={busy} onClick={onReject}>{t('SOS নয়', 'Not an SOS')}</button>}</div></div></div>
}
function Paste() {
  const { act, busy } = useDesk(), { t } = useLang(), [from, setFrom] = useState(''), [body, setBody] = useState('')
  return <section><H note={t('ফরোয়ার্ডার বন্ধ থাকলে এখানে লিখুন।', 'Use this when the forwarder has stopped.')}>{t('হাতে SMS বসান', 'Paste an SMS')}</H>
    <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await act({ type: 'paste_sms', sender: from, body })) { setBody(''); setFrom('') } }}><input className="field tnum" aria-label={t('প্রেরকের নম্বর', 'Sender number')} placeholder={t('প্রেরকের নম্বর', 'Sender number')} value={from} onChange={(e) => setFrom(e.target.value)} required maxLength={20} /><input className="field tnum" aria-label="SMS" placeholder="SOS RQ4821 6P 2C ROOF" value={body} onChange={(e) => setBody(e.target.value)} required maxLength={400} /><button className="btn btn-main btn-small" disabled={busy}>{t('যোগ করুন', 'Add')}</button></form></section>
}
export function Writing() { return <Panel><NewReport /></Panel> }
function NewReport() {
  const { act, busy, who, world } = useDesk(), { t } = useLang(), [org, setOrg] = useState(''), orgs = world.organizations ?? [], [ch, setCh] = useState<Channel>('call'), [spot, setSpot] = useState<LatLng | null>(null), [text, setText] = useState(''), [phone, setPhone] = useState(''), [people, setPeople] = useState('')
  const control = who.role === 'admin' || who.role === 'operator'
  return <section><H note={t('ফোনে শোনা কথা বা ফেসবুকের লেখা যেমন আছে তেমন দিন। তথ্যগুলো নিজে থেকে আলাদা হবে।', 'Enter what you heard or copied. The details are picked out for you.')}>{t('নতুন রিপোর্ট লিখুন', 'Write a new report')}</H>
    <form className="space-y-2" onSubmit={async (e) => {
      e.preventDefault()
      const report: Partial<Report> & { channel: Channel } = { channel: control ? ch : 'volunteer', raw_text: text, phone: phone || null, people: +people || null, ...(ch === 'social' ? { device_id: null } : {}), ...(control && ch === 'org' ? { org_id: org } : {}), ...(spot ? { ...spot, radius_m: 120, loc_source: 'landmark' } : {}) }
      if (await act({ type: 'report', report })) { setText(''); setPhone(''); setPeople(''); setSpot(null) }
    }}>
      {control && <div role="radiogroup" onKeyDown={radioKeys} aria-label={t('খবরের উৎস', 'Source')} className="grid grid-cols-3 gap-2">{([['call', t('ফোন কল', 'Phone call')], ['social', t('ফেসবুক', 'Facebook')], ['org', t('সংগঠন', 'Organisation')]] as const).map(([k, l]) => <button type="button" key={k} role="radio" aria-checked={ch === k} onClick={() => setCh(k)} className={`btn btn-small ${ch === k ? 'btn-main' : ''}`}>{l}</button>)}</div>}
      {control && ch === 'org' && (orgs.length ? <select className="field" required aria-label={t('কোন সংগঠন', 'Which organisation')} value={org} onChange={(e) => setOrg(e.target.value)}><option value="">{t('কোন সংগঠন?', 'Which organisation?')}</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}{o.verified ? '' : ` (${t('যাচাই হয়নি', 'not checked')})`}</option>)}</select> : <p className="text-[15px] text-soft">{t('আগে “দল ও ত্রাণ” থেকে সংগঠনটি যোগ করুন।', 'Add the organisation under “Teams & supplies” first.')}</p>)}
      <textarea className="field" rows={3} required maxLength={900} aria-label={t('রিপোর্ট', 'Report')} placeholder={t('যেমন: মুন্সীরহাটে ৬ জন ছাদে আটকা, ২টা বাচ্চা আছে', 'For example: Munshirhat, 6 people on the roof, 2 children')} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="grid grid-cols-2 gap-2"><input className="field tnum" aria-label={t('ফোন', 'Phone')} placeholder={t('ফোন', 'Phone')} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} /><input className="field tnum" type="number" min={1} max={500} aria-label={t('কতজন', 'People')} placeholder={t('কতজন', 'People')} value={people} onChange={(e) => setPeople(e.target.value)} /></div>
      <PlaceField spot={spot} setSpot={setSpot} /><button className="btn btn-main btn-small" disabled={busy || (control && ch === 'org' && !org)}>{t('রিপোর্ট দিন', 'Save report')}</button>
    </form></section>
}

const KINDS: Record<TeamKind, { bn: string; en: string }> = { boat: { bn: 'নৌকা', en: 'Boat' }, truck: { bn: 'ট্রাক', en: 'Truck' }, ambulance: { bn: 'অ্যাম্বুলেন্স', en: 'Ambulance' }, foot: { bn: 'পায়ে হাঁটা দল', en: 'On foot' } }
export function Assets() {
  const { world, act, busy, now } = useDesk(), { t, n, say } = useLang(), ago = useAgo(), [form, setForm] = useState<'' | 'team' | 'shelter' | 'resource' | 'block' | 'water'>(''), [spot, setSpot] = useState<LatLng | null>(null), [edit, setEdit] = useState('')
  const status = (x: Team) => { const a = world.assignments.find((j) => j.team_id === x.id && isActive(j)), i = a && world.incidents.find((k) => k.id === a.incident_id); return x.status === 'offline' ? t('ছুটিতে', 'Off duty') : i ? `${t('কাজে', 'On task')} ${n(i.code)}` : t('খালি', 'Free') }
  const add = (k: typeof form, l: string) => <button className="btn btn-small" aria-expanded={form === k} onClick={() => { setForm(form === k ? '' : k); setSpot(null) }}><Icon name="plus" size={18} />{l}</button>
  const submit = (fn: (f: FormData) => Parameters<typeof act>[0] | null) => async (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); const a = fn(new FormData(e.currentTarget)); if (a && (await act(a))) { setForm(''); setSpot(null) } }
  const input = (name: string, label: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="block"><span className="label">{label}</span><input name={name} className="field" required {...x} /></label>
  return (
    <Panel>
      <section><H>{t('দল ও নৌকা', 'Teams and boats')}</H>
        <ul>{world.teams.map((x) => { const kits = world.resources.filter((r) => r.team_id === x.id); return <li key={x.id} className="border-t border-line py-2.5"><div className="flex items-center gap-3"><Icon name={TEAM_ICON[x.kind]} size={28} className="text-deep" /><div className="min-w-0 flex-1 leading-snug"><p className="font-bold">{x.name} <span className="font-normal text-soft">· {t(`${n(x.capacity)} জনের`, `carries ${x.capacity}`)}</span></p><p className="text-[15px]"><b className={x.status === 'free' ? 'text-leafdark' : ''}>{status(x)}</b>{kits.map((r) => <span key={r.id}> · {r.name}: {n(r.qty)}{r.qty === 0 && ` (${t('শেষ', 'out')})`}</span>)}</p></div>
          {x.status !== 'busy' ? <button className="btn btn-small" disabled={busy} onClick={() => act({ type: 'team', row: { id: x.id, status: x.status === 'offline' ? 'free' : 'offline' } })}>{x.status === 'offline' ? t('চালু', 'On duty') : t('ছুটি', 'Off duty')}</button> : <button className="btn btn-small" disabled={busy} onClick={() => { if (confirm(t(`${x.name} এখন কাজে আছে। অচল দেখালে কাজটি বাতিল হবে। নিশ্চিত?`, `${x.name} is on a task. Marking it unavailable cancels that task. Are you sure?`))) void act({ type: 'team', row: { id: x.id, status: 'offline' } }) }}>{t('অচল', 'Unavailable')}</button>}</div>{edit === x.id ? <TeamEdit x={x} onDone={() => setEdit('')} /> : <button className="min-h-9 text-[14px] font-semibold underline" onClick={() => setEdit(x.id)}>{t('তথ্য বদলান', 'Edit details')}</button>}</li> })}</ul>
        {!world.teams.length && <p className="text-soft">{t('এখনো কোনো দল নেই। আগে একটি দল যোগ করুন।', 'There is no team yet. Add one first.')}</p>}
        <div className="mt-3">{add('team', t('দল যোগ করুন', 'Add a team'))}</div>
        {form === 'team' && <form className="mt-3 space-y-3 bg-mist p-3" onSubmit={submit((f) => spot && { type: 'team', row: { name: String(f.get('name')), kind: f.get('kind') as TeamKind, capacity: num(f, 'capacity') ?? 1, phone: String(f.get('phone') ?? '') || null, can_treat: f.get('medic') === 'on', ...spot } })}>{input('name', t('দলের নাম', 'Team name'))}<div className="grid grid-cols-2 gap-3"><label><span className="label">{t('ধরন', 'Kind')}</span><select name="kind" className="field">{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{say(v)}</option>)}</select></label>{input('capacity', t('কতজন নিতে পারে', 'Carries'), { type: 'number', min: 1, max: 200 })}</div>{input('phone', t('ফোন', 'Phone'), { required: false, inputMode: 'tel' })}<label className="flex items-center gap-2"><input type="checkbox" name="medic" className="size-5 accent-[#014c2b]" />{t('প্রাথমিক চিকিৎসা দিতে পারে', 'Can give first aid')}</label><PlaceField spot={spot} setSpot={setSpot} /><button className="btn btn-main btn-small" disabled={busy || !spot}>{t('যোগ করুন', 'Add')}</button></form>}
      </section>
      <Orgs />
      <section><H>{t('আশ্রয়কেন্দ্র', 'Shelters')}</H>
        <ul>{world.shelters.map((s) => { const f = freePlaces(s), pct = Math.min(100, ((s.occupied + s.reserved) / s.capacity) * 100); return <li key={s.id} className="border-t border-line py-2.5"><div className="flex items-center gap-3"><Icon name="shelter" size={26} className="text-deep" /><div className="flex-1 leading-snug"><p className="font-bold">{s.name}{s.has_medical && <span className="font-normal text-soft"> · {t('চিকিৎসা আছে', 'medical care')}</span>}</p><p className="text-[15px]">{s.status === 'closed' ? t('বন্ধ', 'Closed') : f ? t(`${n(f)}টি জায়গা খালি`, `${f} places free`) : <b className="text-sosdark">{t('ভরা', 'Full')}</b>} · {n(s.occupied)}/{n(s.capacity)}{s.reserved > 0 && t(`, ${n(s.reserved)} জন আসছে`, `, ${s.reserved} coming`)}</p></div><button className="btn btn-small" disabled={busy} onClick={() => act({ type: 'shelter', row: { id: s.id, status: s.status === 'open' ? 'closed' : 'open' } })}>{s.status === 'open' ? t('বন্ধ', 'Close') : t('খুলুন', 'Open')}</button></div><div className="mt-1.5 h-1.5 bg-line" aria-hidden><div className={`h-full ${pct >= 100 ? 'bg-sos' : 'bg-leaf'}`} style={{ width: `${pct}%` }} /></div>{edit === s.id ? <ShelterEdit x={s} onDone={() => setEdit('')} /> : <button className="min-h-9 text-[14px] font-semibold underline" onClick={() => setEdit(s.id)}>{t('মানুষ ও জায়গার হিসাব বদলান', 'Edit people and places')}</button>}</li> })}</ul>
        <div className="mt-3">{add('shelter', t('আশ্রয়কেন্দ্র যোগ করুন', 'Add a shelter'))}</div>
        {form === 'shelter' && <form className="mt-3 space-y-3 bg-mist p-3" onSubmit={submit((f) => spot && { type: 'shelter', row: { name: String(f.get('name')), capacity: num(f, 'capacity') ?? 1, occupied: num(f, 'occupied') ?? 0, has_medical: f.get('medical') === 'on', ...spot } })}>{input('name', t('নাম', 'Name'))}<div className="grid grid-cols-2 gap-3">{input('capacity', t('মোট জায়গা', 'Places'), { type: 'number', min: 1 })}{input('occupied', t('এখন আছে', 'People now'), { type: 'number', min: 0, defaultValue: 0 })}</div><label className="flex items-center gap-2"><input type="checkbox" name="medical" className="size-5 accent-[#014c2b]" />{t('চিকিৎসা আছে', 'Medical care')}</label><PlaceField spot={spot} setSpot={setSpot} /><button className="btn btn-main btn-small" disabled={busy || !spot}>{t('যোগ করুন', 'Add')}</button></form>}
      </section>
      <section><H>{t('ত্রাণ ও সরঞ্জাম', 'Supplies')}</H>
        <ul>{world.resources.map((r) => <li key={r.id} className="flex items-center gap-2 border-t border-line py-2"><div className="flex-1 leading-snug"><p className="font-semibold">{r.name}</p><p className="text-[15px] text-soft">{world.teams.find((x) => x.id === r.team_id)?.name ?? t('গুদাম', 'Store')}{r.qty === 0 && <b className="text-sosdark"> · {t('শেষ', 'Out of stock')}</b>}</p></div><button className="grid size-11 place-items-center border border-line" aria-label={`${r.name}: ${t('কমান', 'less')}`} disabled={busy || r.qty <= 0} onClick={() => act({ type: 'resource', row: { id: r.id, qty: r.qty - 1 } })}><Icon name="minus" size={18} /></button><span className="tnum w-12 text-center text-[19px] font-bold">{n(r.qty)}</span><button className="grid size-11 place-items-center border border-line" aria-label={`${r.name}: ${t('বাড়ান', 'more')}`} disabled={busy} onClick={() => act({ type: 'resource', row: { id: r.id, qty: r.qty + 1 } })}><Icon name="plus" size={18} /></button></li>)}</ul>
        <div className="mt-3">{add('resource', t('সরঞ্জাম যোগ করুন', 'Add supplies'))}</div>
        {form === 'resource' && <form className="mt-3 space-y-3 bg-mist p-3" onSubmit={submit((f) => ({ type: 'resource', row: { name: String(f.get('name')), kind: f.get('kind') as 'medkit', qty: num(f, 'qty') ?? 0, team_id: String(f.get('team') ?? '') || null } }))}>{input('name', t('নাম', 'Name'))}<div className="grid grid-cols-2 gap-3"><label><span className="label">{t('ধরন', 'Kind')}</span><select name="kind" className="field"><option value="medkit">{t('ফার্স্ট এইড', 'First aid')}</option><option value="ors">{t('স্যালাইন', 'ORS')}</option><option value="lifejacket">{t('লাইফ জ্যাকেট', 'Life jacket')}</option><option value="water">{t('খাবার পানি (লিটার)', 'Drinking water (litres)')}</option><option value="food">{t('শুকনা খাবার (প্যাকেট)', 'Dry food (packs)')}</option><option value="vehicle">{t('গাড়ি', 'Vehicle')}</option></select></label>{input('qty', t('পরিমাণ', 'Amount'), { type: 'number', min: 0 })}</div><label><span className="label">{t('কার কাছে', 'Held by')}</span><select name="team" className="field"><option value="">{t('গুদাম', 'Store')}</option>{world.teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button className="btn btn-main btn-small" disabled={busy}>{t('যোগ করুন', 'Add')}</button></form>}
      </section>
      <section><H note={t('বন্ধ রাস্তা দিলেই সব পরিকল্পনা নতুন করে হিসাব হয়।', 'Every plan is worked out again when a road closes.')}>{t('বন্ধ রাস্তা', 'Blocked roads')}</H>
        <ul>{world.road_blocks.filter((b) => !b.cleared_at).map((b) => <li key={b.id} className="flex items-center gap-3 border-t border-line py-2.5"><Icon name="block" className="text-sos" /><div className="flex-1 leading-snug"><p className="font-semibold">{b.label}</p><p className="text-[15px] text-soft">{b.affects === 'water' ? t('নৌপথ', 'waterway') : b.affects === 'road' ? t('রাস্তা', 'road') : t('রাস্তা ও নৌপথ', 'road and waterway')} · {b.marked_by} · {ago(b.marked_at, Date.parse(now))}</p></div><button className="btn btn-small" disabled={busy} onClick={() => act({ type: 'clear_block', block_id: b.id })}>{t('খুলেছে', 'Open again')}</button></li>)}</ul>
        <div className="mt-3">{add('block', t('রাস্তা বন্ধ দেখান', 'Mark a blocked road'))}</div>
        {form === 'block' && <form className="mt-3 space-y-3 bg-mist p-3" onSubmit={submit((f) => spot && { type: 'block', ...spot, radius_m: num(f, 'radius') ?? 150, affects: f.get('affects') as 'road', label: String(f.get('label')) })}>{input('label', t('কী হয়েছে', 'What happened'), { placeholder: t('যেমন: সেতু ভেঙেছে', 'e.g. bridge broken') })}<div className="grid grid-cols-2 gap-3"><label><span className="label">{t('কোন পথ', 'Which way')}</span><select name="affects" className="field"><option value="road">{t('রাস্তা', 'Road')}</option><option value="water">{t('নৌপথ', 'Waterway')}</option><option value="both">{t('দুটোই', 'Both')}</option></select></label>{input('radius', t('কত মিটার', 'Metres'), { type: 'number', min: 50, max: 2000, defaultValue: 150 })}</div><PlaceField spot={spot} setSpot={setSpot} /><button className="btn btn-main btn-small" disabled={busy || !spot}>{t('বন্ধ দেখান', 'Mark blocked')}</button></form>}
      </section>
      <section><H note={t('নদীর পানি আর বাড়ির পানি এক নয়। এটি শুধু একটি ইঙ্গিত।', 'River level is not the water depth at a house. It is only a hint.')}>{t('নদীর পানি', 'River level')}</H>
        <ul>{world.water_levels.map((w) => { const old = Date.parse(now) - Date.parse(w.measured_at) > CONFIG.staleWaterHours * 3600e3, d = w.level_m - w.danger_m; return <li key={w.id} className="border-t border-line py-2.5"><p className="font-semibold">{w.station}: <span className="tnum">{n(w.level_m.toFixed(2))} {t('মি.', 'm')}</span></p><p className={`text-[15px] ${d >= 0 && !old ? 'font-semibold text-sosdark' : 'text-soft'}`}>{t(`বিপদসীমার ${n(Math.abs(d).toFixed(2))} মি. ${d >= 0 ? 'উপরে' : 'নিচে'}`, `${Math.abs(d).toFixed(2)} m ${d >= 0 ? 'above' : 'below'} danger level`)} · {ago(w.measured_at, Date.parse(now))}{old && ` · ${t('পুরোনো তথ্য', 'old data')}`}{w.source_url && <> · <a className="underline" href={w.source_url} target="_blank" rel="noreferrer">{t('উৎস', 'source')}</a></>}</p></li> })}</ul>
        {!world.water_levels.length && <p className="text-soft">{t('পানির মাপ জানা নেই।', 'River level is unknown.')}</p>}
        <div className="mt-3">{add('water', t('পানির মাপ দিন', 'Enter a level'))}</div>
        {form === 'water' && <form className="mt-3 space-y-3 bg-mist p-3" onSubmit={submit((f) => spot && { type: 'water', station: String(f.get('station')), ...spot, level_m: num(f, 'level') ?? 0, danger_m: num(f, 'danger') ?? 0, measured_at: new Date(String(f.get('at'))).toISOString(), source_url: /^https?:\/\//.test(String(f.get('url'))) ? String(f.get('url')) : null })}>{input('station', t('স্টেশন', 'Station'), { placeholder: 'Muhuri at Parshuram' })}<div className="grid grid-cols-2 gap-3">{input('level', t('পানি (মি.)', 'Level (m)'), { type: 'number', step: '0.01' })}{input('danger', t('বিপদসীমা (মি.)', 'Danger level (m)'), { type: 'number', step: '0.01' })}</div>{input('at', t('কখন মাপা', 'Measured at'), { type: 'datetime-local' })}{input('url', t('উৎসের লিংক', 'Source link'), { required: false, type: 'url', placeholder: 'https://' })}<p className="text-[14px] text-soft">{t('সরকারি বুলেটিন:', 'Official bulletin:')} <a className="underline" href="https://www.bamis.gov.bd/res/ffwc/fbull.pdf" target="_blank" rel="noreferrer">FFWC</a></p><PlaceField spot={spot} setSpot={setSpot} /><button className="btn btn-main btn-small" disabled={busy || !spot}>{t('যোগ করুন', 'Add')}</button></form>}
      </section>
    </Panel>
  )
}

const Field = ({ name, label, ...x }: { name: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) => <label className="block"><span className="label">{label}</span><input name={name} className="field" {...x} /></label>
function EditForm({ onDone, onSave, children }: { onDone: () => void; onSave: (f: FormData) => Promise<boolean>; children: ReactNode }) {
  const { busy } = useDesk(), { t } = useLang()
  return <form className="mt-2 space-y-3 bg-mist p-3" onSubmit={async (e) => { e.preventDefault(); if (await onSave(new FormData(e.currentTarget))) onDone() }}>{children}<div className="flex gap-2"><button className="btn btn-main btn-small" disabled={busy}>{t('ঠিক করুন', 'Save')}</button><button type="button" className="btn btn-small" onClick={onDone}>{t('থাক', 'Cancel')}</button></div></form>
}
function TeamEdit({ x, onDone }: { x: Team; onDone: () => void }) {
  const { act, world } = useDesk(), { t } = useLang(), [spot, setSpot] = useState<LatLng | null>(null)
  return <EditForm onDone={onDone} onSave={(f) => act({ type: 'team', row: { id: x.id, name: String(f.get('name')).trim().slice(0, 80), capacity: num(f, 'capacity') ?? x.capacity, phone: String(f.get('phone') ?? '').trim() || null, can_treat: f.get('medic') === 'on', org_id: String(f.get('org') ?? '') || null, ...(spot ?? {}) } })}>
    <Field name="name" label={t('দলের নাম', 'Team name')} defaultValue={x.name} required maxLength={80} />
    <div className="grid grid-cols-2 gap-3"><Field name="capacity" label={t('কতজন নিতে পারে', 'Carries')} type="number" min={1} max={200} defaultValue={x.capacity} required /><Field name="phone" label={t('ফোন', 'Phone')} defaultValue={x.phone ?? ''} maxLength={20} /></div>
    <label className="flex items-center gap-2"><input type="checkbox" name="medic" defaultChecked={x.can_treat} className="size-5 accent-[#014c2b]" />{t('চিকিৎসা দিতে পারে', 'Can give first aid')}</label>
    <label className="block"><span className="label">{t('কোন সংগঠনের', 'Organisation')}</span><select name="org" className="field" defaultValue={x.org_id ?? ''}><option value="">{t('কোনোটি নয়', 'None')}</option>{(world.organizations ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label><PlaceField spot={spot} setSpot={setSpot} />
  </EditForm>
}
function ShelterEdit({ x, onDone }: { x: Shelter; onDone: () => void }) {
  const { act } = useDesk(), { t } = useLang()
  return <EditForm onDone={onDone} onSave={(f) => act({ type: 'shelter', row: { id: x.id, capacity: num(f, 'capacity') ?? x.capacity, occupied: num(f, 'occupied') ?? x.occupied, has_medical: f.get('medical') === 'on' } })}>
    <div className="grid grid-cols-2 gap-3"><Field name="capacity" label={t('মোট জায়গা', 'Places')} type="number" min={1} defaultValue={x.capacity} required /><Field name="occupied" label={t('এখন আছে', 'People now')} type="number" min={0} defaultValue={x.occupied} required /></div>
    <label className="flex items-center gap-2"><input type="checkbox" name="medical" defaultChecked={x.has_medical} className="size-5 accent-[#014c2b]" />{t('চিকিৎসা আছে', 'Has medical care')}</label>
  </EditForm>
}

export function Silence() {
  const { world, act, busy, now } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), [on, setOn] = useState<string[]>([]), [area, setArea] = useState('')
  const count = new Map<string, number>(); for (const h of world.households) count.set(h.union_id, (count.get(h.union_id) ?? 0) + 1)
  const LEVEL = { calm: { bn: 'শান্ত', en: 'Calm' }, check: { bn: 'খোঁজ নিন', en: 'Check' }, urgent: { bn: 'আগে খোঁজ নিন', en: 'Check first' }, too_few: { bn: 'বোঝার মতো তথ্য নেই', en: 'Too few homes to judge' } }
  const areas = [...world.area_status].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)), quiet = world.checkins.filter((c) => c.union_id === area && !c.answer).sort((a, b) => b.step - a.step)
  return (
    <Panel>
      <section><H note={t('নিশ্চিত SOS সবসময় আগে। শুধু চুপ থাকার কারণে কখনো উদ্ধার নৌকা যায় না।', 'A confirmed SOS always comes first. Silence alone never sends a rescue boat.')}>{t('“আপনি কি নিরাপদ?” জিজ্ঞেস করুন', 'Ask “Are you safe?”')}</H>
        {!world.households.length ? <p className="text-soft">{t('এখনো কোনো পরিবার নিবন্ধিত নয়।', 'No household is registered yet.')}</p> : <>
          <div className="flex flex-wrap gap-2">{[...count].sort((a, b) => b[1] - a[1]).map(([u, c]) => { const x = unionById(u)!, sel = on.includes(u); return <button key={u} aria-pressed={sel} onClick={() => setOn(sel ? on.filter((k) => k !== u) : [...on, u])} className={`chip ${sel ? '!border-deep !bg-deep !text-white' : ''}`}>{lang === 'bn' ? x.bn : x.en} <span className="tnum font-normal">{n(c)}</span></button> })}</div>
          <button className="btn btn-main mt-3" disabled={!on.length || busy} onClick={() => act({ type: 'ask_round', union_ids: on }).then((ok) => ok && setOn([]))}>{t('নোটিফিকেশন ও ইমেইল পাঠান', 'Send notification and e-mail')}</button></>}
      </section>
      {areas.length > 0 && <section><H>{t('কোন এলাকা চুপ', 'Which areas are quiet')}</H>
        {areas.map((a) => { const u = unionById(a.union_id)!; return <button key={a.id} aria-expanded={area === a.union_id} onClick={() => setArea(area === a.union_id ? '' : a.union_id)} className={`block w-full border-t border-line px-2 py-2.5 text-left ${area === a.union_id ? 'bg-pale' : 'hover:bg-mist'}`}><span className="flex items-baseline gap-2"><b className="flex-1 text-[18px]">{lang === 'bn' ? u.bn : u.en}</b><b className={a.level === 'urgent' ? 'text-sosdark' : a.level === 'check' ? 'text-deep' : 'text-soft'}>{say(LEVEL[a.level])}</b></span><span className="block text-[15px] text-soft">{a.reasons.map(say).join(' · ')}{a.help > 0 && ` · ${t(`${n(a.help)}টি সাহায্য চেয়েছে`, `${a.help} asked for help`)}`}</span></button> })}
      </section>}
      {area && <section><H note={t('ধাপে ধাপে খোঁজ নিন।', 'Go one step at a time.')}>{t('যারা উত্তর দেয়নি', 'Homes that did not answer')}</H>
        {!quiet.length && <p className="text-soft">{t('সবাই উত্তর দিয়েছে।', 'Everybody answered.')}</p>}
        {quiet.map((c) => {
          const h = world.households.find((x) => x.id === c.household_id), u = unionById(c.union_id)!, high = world.water_levels.some((w) => w.level_m >= w.danger_m && distanceM(w, u) < 12000 && Date.parse(now) - Date.parse(w.measured_at) < CONFIG.staleWaterHours * 3600e3), next = nextStep(c, high)
          return <div key={c.id} className="border-t border-line py-3"><p className="font-bold">{h?.head_name} <span className="tnum font-normal text-soft">{h?.code} · {t(`${n(h?.people ?? 0)} জন`, `${h?.people} people`)}</span></p><p className="text-[15px]">{c.delivery === 'delivered' ? t('বার্তা পৌঁছেছে, উত্তর নেই', 'Message arrived, no answer') : c.delivery === 'undelivered' ? <b className="text-sosdark">{t('বার্তা পৌঁছায়নি', 'Message did not arrive')}</b> : t('পৌঁছেছে কি না অজানা', 'Unknown whether it arrived')} · {say(STEPS[c.step])}, {ago(c.step_at, Date.parse(now))}</p>
            <div className="mt-2 flex flex-wrap gap-2">{h && <Call to={h.phone} mode={c.mode} />}{h?.contact_phone && <Call to={h.contact_phone} mode={c.mode} label={t('জরুরি যোগাযোগ', 'Emergency contact')} />}{next != null && <button className="btn btn-main btn-small" disabled={busy} onClick={() => act({ type: 'step', checkin_id: c.id, step: next })}>{next === 1 ? t('আবার পাঠান', 'Ask again') : say(STEPS[next])}</button>}</div>
            {c.step === 3 && !high && <p className="mt-1 text-[14px] text-soft">{t('নদীর পানি বেশি নয়, তাই নৌকা পাঠানোর ধাপ আসেনি।', 'The river is not high, so a visit by boat is not offered.')}</p>}</div>
        })}
      </section>}
    </Panel>
  )
}

const ACTIONS: Record<string, { bn: string; en: string }> = {
  approve: { bn: 'দল পাঠিয়েছেন', en: 'sent a team' }, move_team: { bn: 'দল সরিয়েছেন', en: 'moved a team' }, on_way: { bn: 'পথে', en: 'on the way' }, arrived: { bn: 'পৌঁছেছেন', en: 'arrived' }, rescued: { bn: 'উদ্ধার করেছেন', en: 'rescued' }, cancelled: { bn: 'কাজ বাতিল', en: 'cancelled a task' }, road_blocked: { bn: 'পথে বাধা জানিয়েছেন', en: 'reported a blocked road' },
  accept: { bn: 'কাজ নিয়েছেন', en: 'accepted' }, decline: { bn: 'যেতে পারেননি', en: 'could not take' }, duty: { bn: 'দলের ডিউটি বদলেছেন', en: 'changed duty of' }, offer: { bn: 'যেতে চেয়েছেন', en: 'offered to take' }, issue: { bn: 'ত্রাণ দিয়েছেন', en: 'gave supplies to' }, org: { bn: 'সংগঠন বদলেছেন', en: 'changed an organisation' }, alert: { bn: 'সতর্কতা প্রকাশ করেছেন', en: 'published an alert' }, end_alert: { bn: 'সতর্কতা বন্ধ করেছেন', en: 'ended an alert' }, verify_disputed: { bn: 'তথ্যে গরমিল বলেছেন', en: 'marked as disputed' },
  verify_confirmed: { bn: 'নিশ্চিত করেছেন', en: 'confirmed' }, verify_no_answer: { bn: 'ফোনে পাননি', en: 'got no answer from' }, verify_false: { bn: 'ভুয়া বলেছেন', en: 'marked as false' }, correct: { bn: 'তথ্য ঠিক করেছেন', en: 'corrected' }, merge: { bn: 'একই ঘটনা বলেছেন', en: 'merged' }, keep_apart: { bn: 'আলাদা রেখেছেন', en: 'kept apart' }, unlink: { bn: 'রিপোর্ট আলাদা করেছেন', en: 'separated a report from' }, reopen: { bn: 'আবার খুলেছেন', en: 'opened again' },
  block: { bn: 'রাস্তা বন্ধ দেখিয়েছেন', en: 'marked a road blocked' }, clear_block: { bn: 'রাস্তা খুলেছেন', en: 'marked a road open' }, team: { bn: 'দল বদলেছেন', en: 'changed a team' }, resource: { bn: 'সরঞ্জাম বদলেছেন', en: 'changed supplies' }, shelter: { bn: 'আশ্রয়কেন্দ্র বদলেছেন', en: 'changed a shelter' }, water: { bn: 'পানির মাপ দিয়েছেন', en: 'entered a river level' },
  report: { bn: 'রিপোর্ট লিখেছেন', en: 'wrote a report' }, paste_sms: { bn: 'SMS বসিয়েছেন', en: 'pasted an SMS' }, sms_reply_sent: { bn: 'SMS-এর উত্তর পাঠিয়েছেন', en: 'sent an SMS reply to' }, sms_reply_failed: { bn: 'SMS-এর উত্তর পাঠাতে পারেননি', en: 'could not send an SMS reply to' }, sms_place: { bn: 'SMS-এর জায়গা দিয়েছেন', en: 'placed an SMS' }, person_report: { bn: 'রিপোর্ট দেখেছেন', en: 'checked a report' }, ask_round: { bn: 'খোঁজ নিয়েছেন', en: 'asked homes in' }, step: { bn: 'খোঁজের ধাপ', en: 'follow-up step for' },
}
export function Log() {
  const { world, now, kind, mode } = useDesk(), { t, n, say } = useLang(), ago = useAgo(), [older, setOlder] = useState<Audit[]>([]), [more, setMore] = useState<'' | 'busy' | 'end' | 'bad'>('')
  const rows = [...new Map([...world.audit_log, ...older].map((a) => [a.id, a])).values()].sort((a, b) => b.at.localeCompare(a.at))
  // Older pages are asked for one at a time, so a long history never slows the room down.
  const next = async () => { setMore('busy'); const { data, error } = await supa()!.from('audit_log').select('*').eq('mode', mode).lt('at', rows[rows.length - 1].at).order('at', { ascending: false }).limit(100); if (error) return setMore('bad'); setOlder((o) => [...o, ...(data as Audit[])]); setMore(data.length < 100 ? 'end' : '') }
  return <Panel><section><H note={t('কে কখন কী সিদ্ধান্ত নিয়েছেন। এই তালিকা কেউ মুছতে বা বদলাতে পারে না।', 'Who decided what, and when. Nobody can edit or delete this list.')}>{t('সিদ্ধান্তের খাতা', 'Decision log')}</H>
    {!rows.length && <p className="text-soft">{t('এখনো কোনো সিদ্ধান্ত নেওয়া হয়নি।', 'No decision has been made yet.')}</p>}
    <ul>{rows.map((a) => <li key={a.id} className="border-t border-line py-2 text-[15px]"><b>{a.actor}</b> {say(ACTIONS[a.action] ?? { bn: a.action, en: a.action })} {a.target && <b>{n(a.target)}</b>} {a.detail && <span className="text-soft">({n(a.detail)})</span>} <span className="text-soft">· {ago(a.at, Date.parse(now))}</span></li>)}</ul>
    {kind === 'server' && rows.length > 0 && more !== 'end' && <button className="btn btn-small mt-3" disabled={more === 'busy'} onClick={next}>{more === 'bad' ? t('আনা যায়নি, আবার চাপুন', 'Could not fetch, press again') : t('আরও পুরোনো দেখুন', 'Show older')}</button>}</section></Panel>
}
