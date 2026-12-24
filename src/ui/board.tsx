'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { DECLINE, type Action, type DeclineReason } from '@/core/actions'
import { band, BAND_LABEL, DANGER_LABEL, WATER_LABEL } from '@/core/score'
import { distanceM } from '@/core/geo'
import type { Danger, LatLng, Team, Water } from '@/core/types'
import { supa } from '@/lib/auth'
import { useAgo, useClock, useLang } from '@/lib/lang'
import { newId } from '@/core/id'
import { kvGet, kvSet } from '@/lib/store'
import { hop } from '@/lib/tab'
import { post, type Me } from '@/lib/usestaff'
import { placeName } from './desk/incidents'
import { DANGER_ICON, Icon } from './icons'
import { Bones, Empty, Note, Stepper, Tag } from './kit'
import { incidentPin, mePin } from './pins'
import { LiteMap } from './places'
import type { Mark } from './places/lite'
import { askGps } from './place'

export type Open = { id: string; code: string; union_id: string | null; danger: Danger; people: number; water_level: Water; priority: number; first_report_at: string; verify?: string; /** Rounded to about a kilometre until somebody has the task. */ lat?: number | null; lng?: number | null; km?: number | null }
type Past = { id: string; code: string; union_id: string | null; status: 'done' | 'cancelled'; people_rescued: number | null; approved_at: string; updated_at: string; note: string | null }
export type Board = { open: Open[]; past: Past[] }
/** A crew tells about people it sees on the way. It works with no signal: the report waits on the phone like every other update. */
export function CrewReport({ act }: { act: (a: Action) => void | Promise<void> }) {
  const { t, say } = useLang(), [open, setOpen] = useState(false), [danger, setDanger] = useState<Danger>('trapped'), [people, setPeople] = useState(1), [text, setText] = useState(''), [state, setState] = useState<'' | 'busy' | 'done' | 'where'>('')
  const send = async () => {
    setState('busy')
    const p = await askGps(8000).catch(() => null)
    if (!p && text.trim().length < 5) return setState('where')
    await act({ type: 'report', report: { id: newId(), channel: 'volunteer', raw_text: text.trim(), danger, people, created_at: new Date().toISOString(), ...(p ? { lat: p.lat, lng: p.lng, radius_m: Math.max(30, p.radius_m ?? 100), loc_source: 'gps' as const } : {}) } })
    setText(''); setPeople(1); setOpen(false); setState('done')
  }
  if (!open) return <><button className="btn w-full" onClick={() => { setOpen(true); setState('') }}><Icon name="plus" />{t('পথে দেখা ঘটনা জানান', 'Report people you see')}</button>{state === 'done' && <p role="status" className="flex items-center gap-2 font-semibold text-leafdark"><Icon name="check" size={20} />{t('রিপোর্ট এই ফোনে জমা হয়েছে, নেটওয়ার্ক পেলে যাবে।', 'The report is saved on this phone and goes when there is a network.')}</p>}</>
  return (
    <section className="card space-y-3 p-4"><h2 className="text-[17px] font-bold">{t('পথে দেখা ঘটনা', 'People you see')}</h2>
      <label className="block"><span className="label">{t('কী বিপদ', 'Danger')}</span><select className="field" value={danger} onChange={(e) => setDanger(e.target.value as Danger)}>{Object.entries(DANGER_LABEL).map(([k, v]) => <option key={k} value={k}>{say(v)}</option>)}</select></label>
      <Stepper label={t('কতজন', 'People')} icon="people" value={people} min={1} low={t('অন্তত ১ জন', 'At least 1 person')} onChange={setPeople} />
      <label className="block"><span className="label">{t('কোথায়, কী দেখছেন', 'Where, and what you see')}</span><textarea className="field" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('যেমন: মুন্সীরহাট বাজারের পাশে টিনের চালে', 'For example: on a tin roof beside Munshirhat market')} /></label>
      {state === 'where' && <Note tone="bad">{t('GPS পাওয়া যায়নি। জায়গার নাম লিখুন।', 'GPS did not work. Please write the name of the place.')}</Note>}
      <button className="btn btn-main w-full" disabled={state === 'busy'} onClick={send}>{state === 'busy' ? t('আপনার জায়গা দেখা হচ্ছে…', 'Finding where you are…') : t('কন্ট্রোল রুমকে জানান', 'Tell the control room')}</button>
      <button className="min-h-11 w-full font-semibold underline" onClick={() => setOpen(false)}>{t('বাদ দিন', 'Cancel')}</button></section>
  )
}
/** What is open near a crew and what it has done so far, asked for again every half minute while the page is seen. */
export function useBoard(me: Me) {
  const [b, set] = useState<Board | null>(null)
  const load = useCallback(async () => {
    const { data, error } = await supa()!.rpc('team_board')
    if (!error && Array.isArray(data?.open) && Array.isArray(data?.past)) { set(data as Board); void kvSet('board', { user: me.user_id, data }).catch(() => {}) }
  }, [me.user_id])
  useEffect(() => {
    void kvGet<{ user: string; data: Board }>('board').then((x) => { if (x?.user === me.user_id) set((old) => old ?? x.data) })
    void load(); const k = setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => clearInterval(k)
  }, [load, me.user_id])
  return { board: b, load }
}
/** The distance from the phone when it is known, otherwise from the last place of the crew. */
export const kmTo = (x: Open, here: LatLng | null) => (here && x.lat != null && x.lng != null ? distanceM(here, { lat: x.lat, lng: x.lng }) / 1000 : x.km ?? null)
/** One open case. A checked volunteer takes it with one press. A crew of an organisation offers, and the control room decides. */
export function CaseCard({ x, team, did, onDone, onOffer, here }: { x: Open; team: Team; did: boolean; onDone: () => void; onOffer: (id: string) => void; here: LatLng | null }) {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [sure, setSure] = useState(false), lv = band(x), km = kmTo(x, here)
  const send = async (type: 'take' | 'offer') => { setBusy(true); setMsg(''); const r = await post('/api/act', { mode: team.mode, action: { type, incident_id: x.id, team_id: team.id } }); setBusy(false); setSure(false); if (!r.ok) { setMsg(t(r.bn, r.en)); onDone() } else if (type === 'take') { onDone(); hop({ preventDefault: () => {} }, '/team?tab=task') } else onOffer(x.id) }
  return (
    <article className="card p-4"><div className="flex items-start gap-3"><Icon name={DANGER_ICON[x.danger]} size={26} className={lv === 'critical' ? 'text-sos' : 'text-deep'} /><div className="min-w-0 flex-1 leading-snug"><b className="block text-[17px]">{placeName({ union_id: x.union_id, place_text: null }, lang)}</b><span className="block text-[15px]">{say(DANGER_LABEL[x.danger])} · {t(`${n(x.people)} জন`, `${x.people} people`)}{x.water_level != null && ` · ${t('পানি', 'water')} ${say(WATER_LABEL[x.water_level]).toLowerCase()}`}</span><span className="block text-[14px] text-soft">{n(x.code)} · {ago(x.first_report_at)}{km != null && <b className="text-ink"> · {t(`প্রায় ${n(Math.max(1, Math.round(km)))} কিমি দূরে`, `about ${Math.max(1, Math.round(km))} km away`)}</b>}</span>{x.verify && <span className="block text-[14px] text-soft">{x.verify === 'confirmed' ? t('কন্ট্রোল রুম নিশ্চিত করেছে', 'Confirmed by the control room') : t('এখনো নিশ্চিত নয়', 'Not confirmed yet')}</span>}</div><Tag tone={lv === 'critical' ? 'red' : lv === 'high' ? 'amber' : 'grey'}>{say(BAND_LABEL[lv])}</Tag></div>
      {msg && <div className="mt-3"><Note tone="bad">{msg}</Note></div>}
      {did ? <p className="mt-3 flex items-center gap-2 font-semibold text-leafdark"><Icon name="check" size={20} />{t('কন্ট্রোল রুমকে জানানো হয়েছে। এখনো রওনা দেবেন না।', 'The control room has been told. Do not leave yet.')}</p>
        : team.person ? (sure ? <div className="mt-3 space-y-2.5"><p className="font-medium">{t('এই কাজ নিলে আপনার নাম আর নম্বর বিপদে থাকা মানুষটি দেখবেন, আর আপনি তাঁর ঠিক জায়গা দেখবেন।', 'If you take this, the person in danger sees your name and number, and you see the exact place.')}</p><div className="grid grid-cols-2 gap-2.5"><button className="btn" disabled={busy} onClick={() => setSure(false)}>{t('থাক', 'Cancel')}</button><button className="btn btn-main" disabled={busy} onClick={() => void send('take')}>{busy ? t('নেওয়া হচ্ছে…', 'Taking it…') : t('হ্যাঁ, যাচ্ছি', 'Yes, I am going')}</button></div></div>
          : <button className="btn btn-main mt-3 w-full" disabled={team.status !== 'free'} onClick={() => setSure(true)}>{team.status === 'busy' ? t('আগে হাতের কাজ শেষ করুন', 'Finish your task first') : team.status === 'offline' ? t('আগে কাজে আসুন', 'Go on duty first') : t('আমি যাব', 'I will go')}</button>)
          : <button className="btn mt-3 w-full" disabled={busy || team.status !== 'free'} onClick={() => void send('offer')}>{busy ? t('জানানো হচ্ছে…', 'Telling them…') : t('আমরা যেতে পারব', 'We can take this')}</button>}
    </article>
  )
}
/** Open cases, the most urgent or the closest first, and what the crew has done so far. No name, phone or exact place is in here. */
export function TeamBoard({ team, offered, tab, board: b, load, here }: { team: Team; offered: string[]; tab: 'open' | 'near' | 'past'; board: Board | null; load: () => Promise<void>; here: LatLng | null }) {
  const { t, n, say, lang } = useLang(), clock = useClock(), [sent, setSent] = useState<string[]>([]), [sel, setSel] = useState<string | null>(null)
  const list = useMemo(() => { const all = b?.open ?? []; return tab === 'near' ? all.map((x) => ({ x, km: kmTo(x, here) })).filter((y) => y.km != null && y.km <= NEAR_KM).sort((p, q) => p.km! - q.km!).map((y) => y.x) : all }, [b, tab, here])
  const marks = useMemo<Mark[]>(() => [...list.filter((x) => x.lat != null && x.lng != null).map((x) => ({ id: x.id, lat: x.lat!, lng: x.lng!, label: `${n(x.code)}: ${say(DANGER_LABEL[x.danger])}`, html: incidentPin(DANGER_ICON[x.danger], n(x.people), band(x) === 'critical' ? '#d93636' : '#855200', sel === x.id, x.verify !== 'confirmed'), z: sel === x.id ? 900 : 0, onClick: () => { setSel(x.id); document.getElementById(`c-${x.id}`)?.scrollIntoView({ block: 'center' }) } })), ...(here ? [{ id: 'me', lat: here.lat, lng: here.lng, html: mePin(), label: t('আপনি এখানে', 'You are here'), z: 500 }] : [])], [list, here, sel, n, say, t])
  const fit = useMemo<[number, number][] | null>(() => { const p = marks.map((x): [number, number] => [x.lat, x.lng]); return p.length > 1 ? p : null }, [marks.length]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!b) return <Bones />
  if (tab === 'past') return !b.past.length ? <Empty icon="list" title={t('এখনো কোনো পুরোনো কাজ নেই', 'No past task yet')} text={t('শেষ করা আর বাতিল হওয়া কাজ এখানে থাকবে।', 'Finished and cancelled tasks are kept here.')} /> : (
    <><p className="mb-3 font-semibold">{t(`মোট ${n(b.past.reduce((s, x) => s + (x.people_rescued ?? 0), 0))} জনকে উদ্ধার করেছেন`, `${b.past.reduce((s, x) => s + (x.people_rescued ?? 0), 0)} people rescued in total`)}</p>
      <ul className="card rows">{b.past.map((x) => <li key={x.id} className="flex items-start gap-3 px-4 py-3"><Icon name={x.status === 'done' ? 'check' : 'cross'} size={21} className={`mt-0.5 ${x.status === 'done' ? 'text-leafdark' : 'text-soft'}`} /><span className="min-w-0 flex-1 leading-snug"><b className="block">{placeName({ union_id: x.union_id, place_text: null }, lang)} · {n(x.code)}</b><span className="block text-[15px] text-soft">{x.status === 'done' ? t(`${n(x.people_rescued ?? 0)} জন উদ্ধার`, `${x.people_rescued ?? 0} rescued`) : x.note?.startsWith('declined:') ? `${t('নিতে পারেননি', 'Not taken')}: ${say(DECLINE[x.note.slice(9) as DeclineReason] ?? { bn: '', en: '' })}` : x.note === 'withdrawn' ? t('যিনি ডেকেছিলেন, তাঁর আর সাহায্য লাগেনি', 'The person no longer needed help') : t('বাতিল', 'Cancelled')}</span><span className="tnum block text-[14px] text-soft">{clock(x.updated_at)}</span></span></li>)}</ul></>
  )
  return (
    <div className="space-y-3">
      <p className="text-[15px] text-soft">{team.person ? t('নাম, ফোন আর ঠিক জায়গা কাজ নেওয়ার পরে দেখা যায়। তার আগে জায়গা প্রায় ১ কিলোমিটার ধরে দেখানো হয়।', 'You see the name, phone and exact place after you take a case. Before that the place is shown to about 1 km.') : t('নাম, ফোন আর ঠিক জায়গা শুধু যে দল কাজ পায় সে দেখে। কে যাবে, তা কন্ট্রোল রুম ঠিক করে।', 'Only the team that gets the task sees the name, phone and exact place. The control room decides who goes.')}</p>
      {tab === 'near' && <LiteMap page label={t('কাছের ঘটনার ম্যাপ', 'Map of cases nearby')} className="h-[38dvh] min-h-[260px] rounded border border-line" marks={marks} fit={fit} focus={fit ? null : here ? { ...here, zoom: 11 } : { lat: team.lat, lng: team.lng, zoom: 11 }} />}
      {!list.length && <Empty icon="check" title={tab === 'near' ? t(`${n(NEAR_KM)} কিলোমিটারের মধ্যে কোনো খোলা ঘটনা নেই`, `No open case within ${NEAR_KM} km`) : t('এখন কোনো খোলা ঘটনা নেই', 'No open case now')} />}
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">{list.map((x) => <div key={x.id} id={`c-${x.id}`} className={sel === x.id ? 'rounded outline-2 outline-deep' : ''}><CaseCard x={x} team={team} here={here} did={offered.includes(x.id) || sent.includes(x.id)} onDone={() => void load()} onOffer={(id) => setSent((s) => [...s, id])} /></div>)}</div>
    </div>
  )
}
export const NEAR_KM = 25
