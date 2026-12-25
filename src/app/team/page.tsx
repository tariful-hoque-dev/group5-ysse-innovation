'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { act as decide, Refused, type Action } from '@/core/actions'
import { KIND_LABEL } from '@/core/account'
import { isActive, makePlan } from '@/core/allocate'
import { newId } from '@/core/id'
import { applyPatch } from '@/core/pipeline'
import { forward, newDrill } from '@/core/sim'
import { DANGER_LABEL } from '@/core/score'
import type { Incident, LatLng, Mode, Team, World } from '@/core/types'
import { useFacts } from '@/lib/citizen'
import { useHere } from '@/lib/here'
import { hop, useTab } from '@/lib/tab'
import { useAccount } from '@/lib/account'
import { supa } from '@/lib/auth'
import { useAgo, useLang } from '@/lib/lang'
import { kvGet, kvSet } from '@/lib/store'
import { LOAD_MS, oneAtATime } from '@/lib/turns'
import { post, useStaff, type Me } from '@/lib/usestaff'
import { CaseCard, CrewReport, kmTo, NEAR_KM, TeamBoard, useBoard, type Board } from '@/ui/board'
import { placeName } from '@/ui/desk/incidents'
import { Field } from '@/ui/field'
import { DANGER_ICON, Icon } from '@/ui/icons'
import { Bones, DrillBar, Empty, Note, Row, Shell, Tag, useOnline } from '@/ui/kit'
import { askGps, useGpsWords, type NoGps } from '@/ui/place'

const TABS = ['home', 'open', 'near', 'task', 'duty', 'past'] as const
type Todo = { id: string; user: string; mode: Mode; action: Action; at: string }
export default function TeamPage() {
  const all = useAccount(), me = useStaff(), { t } = useLang(), [practice, setPractice] = useState(false)
  useEffect(() => { if (new URLSearchParams(location.search).has('try')) setPractice(true) }, [])
  if (practice) return <Practice />
  return <Shell title={t('উদ্ধারকারী দল', 'Rescue team')} back="/" wide>
    {me === undefined && <Bones />}
    {me === null && all && <Empty icon="clock" title={all.approval === 'pending' ? t('যাচাই চলছে', 'Your request is being checked') : all.approval ? t('আপনার কাজ এখন বন্ধ', 'You cannot take tasks now') : t('এই পাতা স্বেচ্ছাসেবীদের জন্য', 'This page is for volunteers')} text={all.approval === 'pending' ? t('একজন অ্যাডমিন আপনার নম্বরে ফোন করবেন। অনুমোদন পেলে এখানে কাছের SOS দেখা যাবে আর কাজ নেওয়া যাবে।', 'An admin will call your number. After the approval you see SOS nearby here and can take a task.') : all.approval ? t('কন্ট্রোল রুমের সাথে কথা বলুন।', 'Please talk to the control room.') : t('আপনার অ্যাকাউন্ট ব্যবহারকারীর। স্বেচ্ছাসেবী হতে অন্য নম্বর দিয়ে সাইন আপ করুন।', 'Yours is a user account. To become a volunteer, sign up with another number.')}>{all.approval && <Link className="btn btn-main w-full" href="/profile">{t('আমার প্রোফাইল', 'My profile')}</Link>}<button className="btn mt-3 w-full" onClick={() => setPractice(true)}>{t('মহড়ায় চালিয়ে দেখুন', 'Try it in the Drill')}</button></Empty>}
    {me === null && !all && <Empty icon="boat" title={t('উদ্ধারকারী দলের পাতা', 'For rescue teams')} text={t('আপনার কাজ, পথ আর মানুষের তথ্য এখানে থাকে। সিগন্যাল না থাকলেও সব বাটন কাজ করে, পরে নিজে থেকেই পাঠিয়ে দেয়।', 'Your task, the route and the people are here. Every button works with no signal and is sent later by itself.')}><Link className="btn btn-main w-full" href="/login">{t('সাইন ইন', 'Sign in')}</Link><button className="btn mt-3 w-full" onClick={() => setPractice(true)}>{t('মহড়ায় চালিয়ে দেখুন', 'Try it in the Drill')}</button></Empty>}
    {me && me.role !== 'responder' && <div className="mt-4 space-y-4"><Note>{t('এই পাতা উদ্ধারকারী দলের জন্য। আপনি কন্ট্রোল রুমে আছেন।', 'This page is for rescue teams. You belong to the control room.')}</Note><Link className="btn btn-main" href="/control">{t('কন্ট্রোল রুম', 'Control room')}</Link></div>}
    {me?.role === 'responder' && <Real me={me} />}
  </Shell>
}
function Real({ me }: { me: Me }) {
  const { t, n } = useLang(), ago = useAgo(), online = useOnline(), [world, setWorld] = useState<World | null>(null), [at, setAt] = useState<string | null>(null), [todo, setTodo] = useState<Todo[]>([]), [msg, setMsg] = useState(''), [tab, setTab] = useTab(TABS, 'home'), { board, load: reload } = useBoard(me), spot = useHere(null)
  // The past list and the open cases are asked for again when the page is changed, not only every half minute.
  useEffect(() => { if (tab !== 'task') void reload() }, [tab, reload])
  const queue = useRef<Todo[]>([]), sending = useRef(false), side = useRef<Mode | null>(null)
  const load = useMemo(() => oneAtATime(async () => {
    if (queue.current.length) return
    // A phone works for one team, and that team belongs to Live or to the Drill. Once we know which, only that one is asked for.
    const s = supa()!, ask = side.current ? [side.current] : (['live', 'drill'] as const), rs = await Promise.all(ask.map((m) => s.rpc('load_world', { p_mode: m }).abortSignal(AbortSignal.timeout(LOAD_MS))))
    if (rs.some((r) => r.error) || queue.current.length) return
    const mine = rs.map((r) => r.data as World).find((x) => x.teams.some((y) => y.id === me.team_id))
    side.current = mine?.mode ?? null
    const w = mine ?? (rs[0].data as World), now = new Date().toISOString()
    setWorld(w); setAt(now); void kvSet('field', { world: w, at: now, user: me.user_id })
  }), [me])
  const flush = useCallback(async () => {
    if (sending.current) return
    sending.current = true
    if (queue.current.length) setMsg('')
    try {
      while (queue.current.length) {
        const x = queue.current[0], r = await post('/api/act', { mode: x.mode, action: x.action })
        // An update is dropped only when the server has looked at it and said no.
        if (!r.ok && r.signIn) setMsg(t('আবার সাইন ইন করুন। আপনার আপডেট এই ফোনে জমা আছে।', 'Please sign in again. Your updates are safe on this phone.'))
        if (!r.ok && (r.network || r.signIn)) break
        if (!r.ok) setMsg(t(r.bn, r.en))
        queue.current = queue.current.slice(1); setTodo(queue.current); await kvSet('todo', queue.current)
      }
    } finally { sending.current = false }
    void load()
  }, [load, t])
  useEffect(() => {
    void (async () => {
      const saved = await kvGet<{ world: World; at: string; user: string }>('field')
      if (saved?.user === me.user_id) { setWorld((w) => w ?? saved.world); setAt((a) => a ?? saved.at) }
      queue.current = ((await kvGet<Todo[]>('todo')) ?? []).filter((x) => x.user === me.user_id); setTodo(queue.current)
      void flush()
    })()
    const s = supa()!, ch = s.channel('field').on('postgres_changes', { event: '*', schema: 'public', table: 'assignments' }, () => void load()).on('postgres_changes', { event: '*', schema: 'public', table: 'road_blocks' }, () => void load()).subscribe()
    const k = setInterval(flush, 15000)
    addEventListener('online', flush)
    return () => { void s.removeChannel(ch); clearInterval(k); removeEventListener('online', flush) }
  }, [me, flush, load])
  const team = world?.teams.find((x) => x.id === me.team_id), follow = !!team && team.status !== 'offline' && (!team.person || !!team.share)
  // "On duty" and "share" must have arrived first, or the server rightly refuses the place, so this waits for them.
  // While the page is open, the control room can see roughly where the crew is. A single volunteer is followed only while on duty and only with consent.
  const tell = useCallback(async () => { if (!me.team_id || !navigator.onLine || document.hidden) return; const p = await askGps(8000).catch(() => null); if (!p) return; for (let k = 0; k < 40 && (queue.current.length || sending.current); k++) await new Promise((r) => setTimeout(r, 250)); await post('/api/act', { mode: side.current ?? 'live', action: { type: 'here', team_id: me.team_id, lat: p.lat, lng: p.lng } }) }, [me.team_id])
  useEffect(() => { if (!follow) return; void tell(); const k = setInterval(() => void tell(), 60000); return () => clearInterval(k) }, [follow, tell])
  const act = async (a: Action) => {
    if (!world) return
    try {
      const now = new Date().toISOString(), next = applyPatch(world, decide(world, a, me, now)); setWorld(next); setMsg('')
      queue.current = [...queue.current, { id: newId(), user: me.user_id, mode: world.mode, action: a, at: now }]; setTodo(queue.current)
      await Promise.all([kvSet('todo', queue.current), kvSet('field', { world: next, at: at ?? now, user: me.user_id })])
      void flush()
    } catch (e) { if (e instanceof Refused) setMsg(t(e.bn, e.en)); else throw e }
  }
  if (!world) return <p className="py-6">{online ? t('কাজ আনা হচ্ছে…', 'Getting your task…') : t('ইন্টারনেট নেই, আর এই ফোনে আগের কোনো কাজ জমা নেই।', 'No internet, and no earlier task is saved on this phone.')}</p>
  const job = team && world.assignments.find((a) => a.team_id === team.id && isActive(a)), offered = (world.offers ?? []).filter((o) => o.state === 'open').map((o) => o.incident_id), here = spot.here?.from === 'gps' ? spot.here : null, both = async () => { await Promise.all([load(), reload()]) }
  return <>
    {world.mode === 'drill' && <DrillBar text={t('মহড়া', 'Drill')} />}
    <p className="mb-4 flex flex-wrap items-center gap-x-2 text-[16px]"><Icon name={todo.length ? 'clock' : 'check'} size={18} />{todo.length ? <b>{t(`${n(todo.length)}টি আপডেট এই ফোনে জমা, নেটওয়ার্ক পেলে যাবে`, `${todo.length} updates saved on this phone, sent when there is a network`)}</b> : t(`কন্ট্রোল রুমের সাথে মিল আছে, ${at ? ago(at) : ''}`, `In step with the control room, ${at ? ago(at) : ''}`)}</p>
    {msg && <div className="mb-4"><Note tone="bad">{msg}</Note></div>}
    {team?.person && follow && <p role="status" className="mb-4 flex items-center gap-2.5 rounded bg-pale px-3.5 py-2 text-[15px] font-medium text-deep"><Icon name="gps" size={20} /><span className="flex-1">{t('আপনার জায়গা এখন দেখানো হচ্ছে (প্রায় ১ কিমি ধরে)। এই পাতা খোলা থাকলে তবেই নতুন জায়গা যায়।', 'Your place is being shared now (to about 1 km). It is updated only while this page is open.')}</span><button type="button" className="min-h-11 px-1 font-bold underline" onClick={() => void act({ type: 'share', team_id: team.id, on: false })}>{t('বন্ধ', 'Stop')}</button></p>}
    {team && <div role="tablist" className="scroll-x -mx-4 mb-4 px-4">{([['home', t('হোম', 'Home')], ['open', t('আসা SOS', 'Incoming SOS')], ['near', t('কাছের ঘটনা', 'Nearby')], ['task', t('আমার কাজ', 'My task')], ['duty', t('কাজে আছি কি না', 'Availability')], ['past', t('আগের কাজ', 'Past tasks')]] as const).map(([k, l]) => <button key={k} role="tab" ref={tab === k ? intoView : undefined} className="chip" aria-selected={tab === k} onClick={() => setTab(k)}>{l}{k === 'open' && !!board?.open.length && <span className="tnum text-soft">{n(board.open.length)}</span>}{k === 'task' && job && <span aria-hidden className="size-2.5 rounded-full bg-sos" />}</button>)}</div>}
    {!team || tab === 'task' ? <Field world={world} teamId={me.team_id ?? ''} act={act} />
      : tab === 'home' ? <Desk me={me} team={team} job={job ? world.incidents.find((x) => x.id === job.incident_id) ?? null : null} board={board} here={here} offered={offered} act={act} reload={both} />
      : tab === 'duty' ? <Duty team={team} act={act} tell={tell} gps={spot.state === 'fail' ? spot.why : null} ask={spot.ask} />
      : <>{tab === 'open' && <div className="mb-4 space-y-2"><CrewReport act={act} /></div>}{tab === 'near' && !here && <button type="button" className="btn mb-3 w-full" disabled={spot.state === 'busy'} onClick={() => void spot.ask()}><Icon name="gps" size={20} />{spot.state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('আমার এখনকার জায়গা থেকে মাপুন', 'Measure from where I am now')}</button>}<TeamBoard team={team} tab={tab} board={board} load={both} here={here} offered={offered} /></>}
  </>
}
/** On a narrow phone the row of tabs is longer than the screen. The open one is moved to where it can be seen, without moving the page. */
const intoView = (e: HTMLElement | null) => { const r = e?.parentElement; if (e && r) r.scrollLeft = e.offsetLeft - r.offsetLeft - (r.clientWidth - e.offsetWidth) / 2 }
/** The first page of a rescuer: who I am, whether I am on duty, my task, and the closest calls for help. */
function Desk({ me, team, job, board, here, offered, act, reload }: { me: Me; team: Team; job: Incident | null; board: Board | null; here: LatLng | null; offered: string[]; act: (a: Action) => Promise<void>; reload: () => Promise<void> }) {
  const { t, n, say, lang } = useLang(), { data } = useFacts('live'), [sent, setSent] = useState<string[]>([]), near = (board?.open ?? []).map((x) => ({ x, km: kmTo(x, here) })).sort((a, b) => (a.km ?? 1e9) - (b.km ?? 1e9)), close = near.filter((y) => y.km != null && y.km <= NEAR_KM), saved = (board?.past ?? []).reduce((s, x) => s + (x.people_rescued ?? 0), 0), wet = (data?.floods ?? []).filter((f) => f.verified)
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 lg:gap-5">
      <section className="card p-4">
        <div className="flex items-center gap-3"><span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-pale text-deep"><Icon name={team.kind} size={26} /></span><div className="min-w-0 flex-1 leading-snug"><h2 className="text-[19px] font-bold break-words">{me.name}</h2><p className="text-[15px] text-soft">{team.person ? [say(KIND_LABEL[team.kind]), me.volunteer_no].filter(Boolean).join(' · ') : `${team.name} · ${t(`${n(team.capacity)} জনের জায়গা`, `room for ${team.capacity}`)}`}</p></div><Tag tone={team.status === 'free' ? 'green' : team.status === 'busy' ? 'amber' : 'grey'}>{team.status === 'free' ? t('কাজে আছি', 'On duty') : team.status === 'busy' ? t('উদ্ধারে আছি', 'On a rescue') : t('ছুটিতে', 'Off duty')}</Tag></div>
        {team.status !== 'busy' && <button className={`btn mt-4 w-full ${team.status === 'offline' ? 'btn-main' : ''}`} onClick={() => void act({ type: 'duty', team_id: team.id, on: team.status === 'offline' })}>{team.status === 'offline' ? t('কাজে আসছি', 'Go on duty') : t('ছুটি নিচ্ছি', 'Go off duty')}</button>}
        {team.person && team.status !== 'offline' && !team.share && <p className="mt-3 text-[15px]">{t('জায়গা দেখালে কাছের SOS-এর খবর ঠিকমতো আসে।', 'If you share your place, you hear about the right SOS nearby.')} <button className="min-h-11 font-semibold text-deep underline" onClick={() => hop({ preventDefault: () => {} }, '/team?tab=duty')}>{t('এখানে ঠিক করুন', 'Decide here')}</button></p>}
      </section>
      <section className={`card p-4 ${job ? '!border-sos' : ''}`}><h2 className="text-[17px] font-bold">{t('আমার এখনকার কাজ', 'My task now')}</h2>
        {job ? <><p className="mt-2 flex items-start gap-3"><Icon name={DANGER_ICON[job.danger]} size={27} className="text-sos" /><span className="leading-snug"><b className="block text-[18px]">{placeName(job, lang)}</b><span className="text-soft">{say(DANGER_LABEL[job.danger])} · {t(`${n(job.people)} জন`, `${job.people} people`)} · {n(job.code)}</span></span></p><button className="btn btn-main mt-4 w-full" onClick={() => hop({ preventDefault: () => {} }, '/team?tab=task')}>{t('কাজটি খুলুন', 'Open the task')}</button></>
          : <p className="mt-1 text-soft">{team.status === 'offline' ? t('আপনি ছুটিতে, তাই কাজ আসবে না।', 'You are off duty, so no task comes.') : t('এখন হাতে কোনো কাজ নেই।', 'You have no task now.')}</p>}
        <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">{([[board ? n(board.open.length) : '…', t('খোলা SOS', 'Open SOS')], [board ? n(close.length) : '…', t(`${n(NEAR_KM)} কিমির মধ্যে`, `Within ${NEAR_KM} km`)], [board ? n(saved) : '…', t('উদ্ধার করেছি', 'Rescued')]] as const).map(([v, l]) => <div key={l} className="flex flex-col-reverse"><dt className="text-[14px] leading-tight text-soft">{l}</dt><dd className="tnum text-[24px] font-bold text-deep">{v}</dd></div>)}</dl>
      </section>
      <div className="space-y-3 lg:col-span-2"><div className="flex items-center"><h2 className="flex-1 text-[17px] font-bold">{close.length ? t('সবচেয়ে কাছের SOS', 'The closest SOS') : t('খোলা SOS', 'Open SOS')}</h2><button className="press min-h-11 rounded-sm px-2 font-semibold text-deep" onClick={() => hop({ preventDefault: () => {} }, '/team?tab=near')}>{t('ম্যাপে দেখুন', 'See on the map')}</button></div>
        {!board ? <Bones /> : !near.length ? <Empty icon="check" title={t('এখন কোনো খোলা ঘটনা নেই', 'No open case now')} /> : <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">{near.slice(0, 2).map(({ x }) => <CaseCard key={x.id} x={x} team={team} here={here} did={offered.includes(x.id) || sent.includes(x.id)} onDone={() => void reload()} onOffer={(id) => setSent((s) => [...s, id])} />)}</div>}</div>
      <div className="card rows lg:col-span-2"><Row icon="drop" tone={wet.length ? 'text-sos' : 'text-tide'} title={t('বন্যার খবর', 'Flood alerts')} text={wet.length ? t(`${n(wet.length)}টি যাচাই করা প্লাবিত এলাকা`, `${wet.length} verified flooded ${wet.length === 1 ? 'area' : 'areas'}`) : t('এখন যাচাই করা কোনো প্লাবিত এলাকা নেই', 'No verified flooded area now')} href="/floods" /><Row icon="bell" title={t('নোটিফিকেশন', 'Notifications')} text={t('কাছে SOS এলে ফোনে জানতে', 'To hear about an SOS nearby')} href="/settings" /></div>
    </div>
  )
}
/** On duty or not, and whether others may see where I am. Two separate answers, both can be taken back at any time. */
function Duty({ team, act, tell, gps, ask }: { team: Team; act: (a: Action) => Promise<void>; tell: () => Promise<void>; gps: NoGps | null; ask: () => Promise<unknown> }) {
  const { t } = useLang(), words = useGpsWords(), [busy, setBusy] = useState(false), off = team.status === 'offline'
  const share = async (on: boolean) => { if (!on) return act({ type: 'share', team_id: team.id, on }); setBusy(true); const p = await ask(); setBusy(false); if (p) { await act({ type: 'share', team_id: team.id, on }); void tell() } }
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
      <section className="card p-5"><h2 className="text-[18px] font-bold">{t('কাজে আছি কি না', 'Am I on duty?')}</h2><p className="mt-1 text-soft">{team.status === 'busy' ? t('আপনি একটি উদ্ধারে আছেন। শেষ হলে আবার খালি দেখাবে।', 'You are on a rescue. You show as available again when it is over.') : off ? t('আপনি ছুটিতে। কোনো কাজ আসবে না, জায়গাও নেওয়া হবে না।', 'You are off duty. No task comes and your place is not read.') : t('আপনি কাজে আছেন। কাছের SOS-এর খবর আসবে, কন্ট্রোল রুম কাজ দিতে পারে।', 'You are on duty. You hear about an SOS nearby, and the control room can give you a task.')}</p>
        <div className="seg mt-4" role="group" aria-label={t('কাজে আছি কি না', 'Am I on duty?')}><button aria-pressed={!off} disabled={team.status === 'busy'} onClick={() => off && void act({ type: 'duty', team_id: team.id, on: true })}>{t('কাজে আছি', 'On duty')}</button><button aria-pressed={off} disabled={team.status === 'busy'} onClick={() => !off && void act({ type: 'duty', team_id: team.id, on: false })}>{t('ছুটিতে', 'Off duty')}</button></div></section>
      {team.person ? <section className="card p-5"><h2 className="text-[18px] font-bold">{t('আমার জায়গা দেখানো', 'Sharing my place')}</h2><p className="mt-1 text-soft">{t('অ্যাকাউন্ট আছে এমন মানুষ আপনাকে ম্যাপে প্রায় ১ কিলোমিটার ধরে দেখবেন। ঠিক জায়গা শুধু কন্ট্রোল রুম দেখে। এই পাতা খোলা থাকলে আর আপনি কাজে থাকলে তবেই জায়গা নেওয়া হয়।', 'People with an account see you on the map to about 1 km. Only the control room sees the exact place. It is read only while this page is open and you are on duty.')}</p>
        <div className="seg mt-4" role="group" aria-label={t('আমার জায়গা দেখানো', 'Sharing my place')}><button aria-pressed={!!team.share} disabled={busy} onClick={() => !team.share && void share(true)}>{busy ? t('জায়গা দেখা হচ্ছে…', 'Finding you…') : t('দেখাব', 'Share')}</button><button aria-pressed={!team.share} onClick={() => team.share && void share(false)}>{t('দেখাব না', 'Do not share')}</button></div>
        {gps && !team.share && <div className="mt-3"><Note tone="bad">{words(gps)}</Note></div>}
        {team.share && off && <p className="mt-3 text-[15px] text-soft">{t('ছুটিতে থাকলে জায়গা দেখানো হয় না, এই সেটিং থাকলেও।', 'While you are off duty your place is not shown, even with this setting.')}</p>}</section>
        : <section className="card p-5"><h2 className="text-[18px] font-bold">{t('দলের জায়গা', 'Place of the team')}</h2><p className="mt-1 text-soft">{t('কাজে থাকার সময় এই পাতা খোলা থাকলে দলের জায়গা কন্ট্রোল রুম দেখে। আর কেউ দেখে না।', 'While you are on duty and this page is open, the control room sees where the team is. Nobody else does.')}</p></section>}
    </div>
  )
}
/** The same screen with a made-up task, for training and for judges. */
function Practice() {
  const { t } = useLang(), [world, setWorld] = useState<World | null>(null), [msg, setMsg] = useState('')
  const start = useCallback(() => {
    const d = forward(newDrill(), 5 * 60e3), now = new Date(d.now).toISOString(), s = makePlan(d.world, now).suggestions[0]
    setWorld(applyPatch(d.world, decide(d.world, { type: 'approve', incident_id: s.incident_id, team_id: s.team_id, shelter_id: s.shelter_id, people: s.people }, { name: 'Drill', role: 'operator', team_id: null }, now))); setMsg('')
  }, [])
  useEffect(start, [start])
  const team = world?.assignments[0]?.team_id
  return <Shell title={t('উদ্ধারকারী দল', 'Rescue team')} back="/profile">
    <div className="mb-4 overflow-hidden rounded border border-deep bg-white"><div className="tape" /><p className="flex flex-wrap items-center gap-3 px-3 py-2 text-[15px] font-semibold">{t('মহড়া: সবকিছু বানানো, এই ফোনেই থাকে', 'Drill: everything is made up and stays on this phone')}<button className="btn btn-small" onClick={start}>{t('নতুন করে শুরু', 'Start again')}</button></p></div>
    {msg && <div className="mb-3"><Note tone="bad">{msg}</Note></div>}
    {world && team && <Field world={world} teamId={team} act={(a) => { try { setWorld(applyPatch(world, decide(world, a, { name: 'You', role: 'responder', team_id: team }, new Date().toISOString()))); setMsg('') } catch (e) { if (e instanceof Refused) setMsg(t(e.bn, e.en)); else throw e } }} />}
  </Shell>
}
