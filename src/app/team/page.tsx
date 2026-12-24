'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { act as decide, Refused, type Action } from '@/core/actions'
import { makePlan } from '@/core/allocate'
import { newId } from '@/core/id'
import { applyPatch } from '@/core/pipeline'
import { forward, newDrill } from '@/core/sim'
import type { Mode, World } from '@/core/types'
import { supa } from '@/lib/auth'
import { useAgo, useLang } from '@/lib/lang'
import { kvGet, kvSet } from '@/lib/store'
import { LOAD_MS, oneAtATime } from '@/lib/turns'
import { forgetWork, post, useStaff, type Me } from '@/lib/usestaff'
import { CrewReport, TeamBoard } from '@/ui/board'
import { Field } from '@/ui/field'
import { Icon } from '@/ui/icons'
import { Bones, DrillBar, Empty, Note, Shell, useOnline } from '@/ui/kit'
import { askGps } from '@/ui/place'

type Todo = { id: string; user: string; mode: Mode; action: Action; at: string }
export default function TeamPage() {
  const me = useStaff(), { t } = useLang(), [practice, setPractice] = useState(false)
  useEffect(() => { if (new URLSearchParams(location.search).has('try')) setPractice(true) }, [])
  if (practice) return <Practice />
  return <Shell title={t('উদ্ধারকারী দল', 'Rescue team')} back="/profile">
    {me === undefined && <Bones />}
    {me === null && <Empty icon="boat" title={t('উদ্ধারকারী দলের পাতা', 'For rescue teams')} text={t('আপনার কাজ, পথ আর মানুষের তথ্য এখানে থাকে। সিগন্যাল না থাকলেও সব বাটন কাজ করে, পরে নিজে থেকেই পাঠিয়ে দেয়।', 'Your task, the route and the people are here. Every button works with no signal and is sent later by itself.')}><Link className="btn btn-main w-full" href="/login">{t('সাইন ইন', 'Sign in')}</Link><button className="btn mt-3 w-full" onClick={() => setPractice(true)}>{t('মহড়ায় চালিয়ে দেখুন', 'Try it in the Drill')}</button></Empty>}
    {me && me.role !== 'responder' && <div className="mt-4 space-y-4"><Note>{t('এই পাতা উদ্ধারকারী দলের জন্য। আপনি কন্ট্রোল রুমে আছেন।', 'This page is for rescue teams. You belong to the control room.')}</Note><Link className="btn btn-main" href="/control">{t('কন্ট্রোল রুম', 'Control room')}</Link></div>}
    {me?.role === 'responder' && <Real me={me} />}
  </Shell>
}
function Real({ me }: { me: Me }) {
  const { t, n } = useLang(), ago = useAgo(), online = useOnline(), [world, setWorld] = useState<World | null>(null), [at, setAt] = useState<string | null>(null), [todo, setTodo] = useState<Todo[]>([]), [msg, setMsg] = useState(''), [tab, setTab] = useState<'task' | 'open' | 'past'>('task')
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
  // While the page is open, the control room can see roughly where the team is.
  useEffect(() => {
    if (!me.team_id || !world) return
    const mode = world.mode, go = () => { if (navigator.onLine && !document.hidden) askGps(8000).then((p) => post('/api/act', { mode, action: { type: 'here', team_id: me.team_id, lat: p.lat, lng: p.lng } })).catch(() => {}) }
    const k = setInterval(go, 60000); return () => clearInterval(k)
  }, [me.team_id, world?.mode]) // eslint-disable-line react-hooks/exhaustive-deps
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
  const team = world.teams.find((x) => x.id === me.team_id)
  return <>
    {world.mode === 'drill' && <DrillBar text={t('মহড়া', 'Drill')} />}
    <p className="mb-4 flex flex-wrap items-center gap-x-2 text-[16px]"><Icon name={todo.length ? 'clock' : 'check'} size={18} />{todo.length ? <b>{t(`${n(todo.length)}টি আপডেট এই ফোনে জমা, নেটওয়ার্ক পেলে যাবে`, `${todo.length} updates saved on this phone, sent when there is a network`)}</b> : t(`কন্ট্রোল রুমের সাথে মিল আছে, ${at ? ago(at) : ''}`, `In step with the control room, ${at ? ago(at) : ''}`)}</p>
    {msg && <div className="mb-4"><Note tone="bad">{msg}</Note></div>}
    {team && <><p className="mb-3 text-[15px] text-soft">{me.name} · <b className="text-ink">{team.name}</b> · {t(`${n(team.capacity)} জনের জায়গা`, `room for ${team.capacity}`)}</p>
      <div role="tablist" className="seg mb-4">{([['task', t('আমার কাজ', 'My task')], ['open', t('খোলা ঘটনা', 'Open cases')], ['past', t('আগের কাজ', 'Past tasks')]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div></>}
    {tab === 'task' || !team ? <Field world={world} teamId={me.team_id ?? ''} act={act} /> : <>{tab === 'open' && <div className="mb-4 space-y-2"><CrewReport act={act} /></div>}<TeamBoard me={me} team={team} tab={tab} offered={(world.offers ?? []).filter((o) => o.state === 'open').map((o) => o.incident_id)} /></>}
    <button className="mt-8 min-h-11 font-semibold text-soft underline" onClick={async () => { if (queue.current.length && !confirm(t('কিছু আপডেট এখনো পাঠানো হয়নি। তবু বের হবেন?', 'Some updates are not sent yet. Sign out anyway?'))) return; await supa()!.auth.signOut({ scope: 'local' }); await forgetWork(true); location.assign('/login') }}>{t('বের হোন', 'Sign out')}</button>
  </>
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
