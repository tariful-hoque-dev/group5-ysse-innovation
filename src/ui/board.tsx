'use client'
import { useCallback, useEffect, useState } from 'react'
import { DECLINE, type Action, type DeclineReason } from '@/core/actions'
import { band, BAND_LABEL, DANGER_LABEL, WATER_LABEL } from '@/core/score'
import type { Danger, Team, Water } from '@/core/types'
import { supa } from '@/lib/auth'
import { useAgo, useClock, useLang } from '@/lib/lang'
import { newId } from '@/core/id'
import { kvGet, kvSet } from '@/lib/store'
import { post, type Me } from '@/lib/usestaff'
import { placeName } from './desk/incidents'
import { DANGER_ICON, Icon } from './icons'
import { Empty, Note, Stepper, Tag } from './kit'
import { askGps } from './place'

type Open = { id: string; code: string; union_id: string | null; danger: Danger; people: number; water_level: Water; priority: number; first_report_at: string }
type Past = { id: string; code: string; union_id: string | null; status: 'done' | 'cancelled'; people_rescued: number | null; approved_at: string; updated_at: string; note: string | null }
type Board = { open: Open[]; past: Past[] }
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
/** Open cases a crew can offer to take, and what the crew has done so far. No name, phone or exact place is in here. */
export function TeamBoard({ me, team, offered, tab }: { me: Me; team: Team; offered: string[]; tab: 'open' | 'past' }) {
  const { t, n, say, lang } = useLang(), ago = useAgo(), clock = useClock(), [b, set] = useState<Board | null>(null), [sent, setSent] = useState<string[]>([]), [busy, setBusy] = useState(''), [msg, setMsg] = useState('')
  const load = useCallback(async () => {
    const { data, error } = await supa()!.rpc('team_board')
    if (!error && data) { set(data as Board); void kvSet('board', { user: me.user_id, data }).catch(() => {}) }
  }, [me.user_id])
  useEffect(() => {
    void kvGet<{ user: string; data: Board }>('board').then((x) => { if (x?.user === me.user_id) set((old) => old ?? x.data) })
    void load(); const k = setInterval(() => { if (!document.hidden) void load() }, 30000)
    return () => clearInterval(k)
  }, [load, me.user_id])
  if (!b) return <p className="py-6 text-soft">{t('তালিকা আনা হচ্ছে…', 'Getting the list…')}</p>
  if (tab === 'past') return !b.past.length ? <Empty icon="list" title={t('এখনো কোনো পুরোনো কাজ নেই', 'No past task yet')} text={t('শেষ করা আর বাতিল হওয়া কাজ এখানে থাকবে।', 'Finished and cancelled tasks are kept here.')} /> : (
    <><p className="mb-3 font-semibold">{t(`মোট ${n(b.past.reduce((s, x) => s + (x.people_rescued ?? 0), 0))} জনকে উদ্ধার করেছেন`, `${b.past.reduce((s, x) => s + (x.people_rescued ?? 0), 0)} people rescued in total`)}</p>
      <ul className="card rows">{b.past.map((x) => <li key={x.id} className="flex items-start gap-3 px-4 py-3"><Icon name={x.status === 'done' ? 'check' : 'cross'} size={21} className={`mt-0.5 ${x.status === 'done' ? 'text-leafdark' : 'text-soft'}`} /><span className="min-w-0 flex-1 leading-snug"><b className="block">{placeName({ union_id: x.union_id, place_text: null }, lang)} · {n(x.code)}</b><span className="block text-[15px] text-soft">{x.status === 'done' ? t(`${n(x.people_rescued ?? 0)} জন উদ্ধার`, `${x.people_rescued ?? 0} rescued`) : x.note?.startsWith('declined:') ? `${t('নিতে পারেননি', 'Not taken')}: ${say(DECLINE[x.note.slice(9) as DeclineReason] ?? { bn: '', en: '' })}` : t('বাতিল', 'Cancelled')}</span><span className="tnum block text-[14px] text-soft">{clock(x.updated_at)}</span></span></li>)}</ul></>
  )
  return (
    <div className="space-y-3">
      <p className="text-[15px] text-soft">{t('নাম, ফোন আর ঠিক জায়গা শুধু যে দল কাজ পায় সে দেখে। কে যাবে, তা কন্ট্রোল রুম ঠিক করে।', 'Only the team that gets the task sees the name, phone and exact place. The control room decides who goes.')}</p>
      {msg && <Note tone="bad">{msg}</Note>}
      {!b.open.length && <Empty icon="check" title={t('এখন কোনো খোলা ঘটনা নেই', 'No open case now')} />}
      {b.open.map((x) => { const lv = band(x), did = offered.includes(x.id) || sent.includes(x.id); return (
        <article key={x.id} className="card p-4"><div className="flex items-start gap-3"><Icon name={DANGER_ICON[x.danger]} size={26} className={lv === 'critical' ? 'text-sos' : 'text-deep'} /><div className="min-w-0 flex-1 leading-snug"><b className="block text-[17px]">{placeName({ union_id: x.union_id, place_text: null }, lang)}</b><span className="block text-[15px]">{say(DANGER_LABEL[x.danger])} · {t(`${n(x.people)} জন`, `${x.people} people`)}{x.water_level != null && ` · ${t('পানি', 'water')} ${say(WATER_LABEL[x.water_level]).toLowerCase()}`}</span><span className="block text-[14px] text-soft">{n(x.code)} · {ago(x.first_report_at)}</span></div><Tag tone={lv === 'critical' ? 'red' : lv === 'high' ? 'amber' : 'grey'}>{say(BAND_LABEL[lv])}</Tag></div>
          {did ? <p className="mt-3 flex items-center gap-2 font-semibold text-leafdark"><Icon name="check" size={20} />{t('কন্ট্রোল রুমকে জানানো হয়েছে। এখনো রওনা দেবেন না।', 'The control room has been told. Do not leave yet.')}</p>
            : <button className="btn mt-3 w-full" disabled={!!busy || team.status !== 'free'} onClick={async () => { setBusy(x.id); setMsg(''); const r = await post('/api/act', { mode: team.mode, action: { type: 'offer', incident_id: x.id, team_id: team.id } }); setBusy(''); if (r.ok) setSent((s) => [...s, x.id]); else { setMsg(t(r.bn, r.en)); void load() } }}>{busy === x.id ? t('জানানো হচ্ছে…', 'Telling them…') : t('আমরা যেতে পারব', 'We can take this')}</button>}
        </article>) })}
    </div>
  )
}
