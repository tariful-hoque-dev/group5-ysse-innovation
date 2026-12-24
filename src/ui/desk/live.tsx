'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Action } from '@/core/actions'
import type { Mode, World } from '@/core/types'
import { supa } from '@/lib/auth'
import { useAgo, useLang } from '@/lib/lang'
import { LOAD_MS, oneAtATime } from '@/lib/turns'
import { forgetWork, post, useStaff, type Me } from '@/lib/usestaff'
import { Icon } from '../icons'
import { DeskProvider, type Desk } from './desk'
import { Room } from './room'
import { Staff } from './staff'
import { useToast } from './toast'

const TABLES = ['incidents', 'reports', 'assignments', 'teams', 'shelters', 'resources', 'road_blocks', 'water_levels', 'sms_messages', 'checkins', 'area_status', 'processing_queue', 'organizations', 'public_alerts', 'offers', 'verifications']
export function LiveDesk() {
  const me = useStaff(), { t } = useLang()
  useEffect(() => { if (me === null) location.replace('/login'); else if (me?.role === 'responder') location.replace('/team') }, [me])
  if (!me || me.role === 'responder') return <p className="p-8 text-[18px]">{t('খোলা হচ্ছে…', 'Opening…')}</p>
  return <Connected me={me} />
}
function Connected({ me }: { me: Me }) {
  const { t, say } = useLang(), ago = useAgo(), [mode, setMode] = useState<Mode>('live'), [world, setWorld] = useState<World | null>(null), [busy, setBusy] = useState(false), [forwarder, setF] = useState<string | null>(null), [loadedAt, setAt] = useState<string | null>(null), [down, setDown] = useState(false), [clock, setClock] = useState(() => new Date().toISOString()), [toast, tell] = useToast()
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), shown = useRef<Mode>(mode), took = useRef(0)
  const load = useMemo(() => oneAtATime(async () => {
    const s = supa()!, from = Date.now()
    const [w, f] = await Promise.all([s.rpc('load_world', { p_mode: mode }).abortSignal(AbortSignal.timeout(LOAD_MS)), s.from('app_state').select('value').eq('key', 'forwarder').abortSignal(AbortSignal.timeout(LOAD_MS)).maybeSingle()])
    took.current = Date.now() - from
    if (shown.current !== mode) return
    if (w.error) { setDown(true); return }
    setWorld(w.data as World); setF((f.data?.value as { at?: string } | undefined)?.at ?? null); setAt(new Date().toISOString()); setDown(false)
  }), [mode])
  useEffect(() => {
    const url = new URLSearchParams(location.search).get('mode')
    if (url === 'drill') setMode('drill')
  }, [])
  useEffect(() => {
    shown.current = mode; setWorld(null); void load()
    // A slow database gets a longer pause between two questions.
    const s = supa()!, soon = () => { clearTimeout(timer.current); timer.current = setTimeout(load, Math.min(3000, Math.max(350, took.current))) }
    let ch = s.channel(`desk-${mode}`)
    for (const table of TABLES) ch = ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `mode=eq.${mode}` }, soon)
    ch.subscribe()
    // Live updates can stop without a word on a weak line, so we also ask again.
    const poll = setInterval(load, 20000), tick = setInterval(() => setClock(new Date().toISOString()), 15000)
    addEventListener('online', load)
    return () => { void s.removeChannel(ch); clearInterval(poll); clearInterval(tick); clearTimeout(timer.current); removeEventListener('online', load) }
  }, [mode, load])
  const act = useCallback(async (a: Action) => {
    setBusy(true)
    const r = await post('/api/act', { mode, action: a })
    if (!r.ok) tell(t(r.bn, r.en))
    await load(); setBusy(false)
    return r.ok
  }, [mode, load, t, tell])
  const desk = useMemo<Desk | null>(() => world && { world, mode, kind: 'server', now: clock > (loadedAt ?? '') ? clock : loadedAt!, who: me, act, busy, forwarder, loadedAt }, [world, mode, clock, loadedAt, me, act, busy, forwarder])
  const change = (m: Mode) => { setMode(m); history.replaceState(null, '', m === 'drill' ? '?mode=drill' : location.pathname) }
  const drill = async (what: 'prepare' | 'next') => { if (what === 'prepare' && !confirm(t('আগের মহড়ার সব তথ্য মুছে নতুন মহড়া সাজানো হবে। আসল তথ্য বদলাবে না।', 'The old Drill data will be removed and a new Drill prepared. Live data does not change.'))) return; setBusy(true); const r = await post('/api/drill', { do: what }); setBusy(false); tell(r.ok ? (r.data.tip ? say(r.data.tip as { bn: string; en: string }) : what === 'prepare' ? t('মহড়া তৈরি।', 'The Drill is ready.') : t('নতুন খবর এসেছে।', 'A new report arrived.')) : t(r.bn, r.en)); void load() }
  if (!desk) return <p className="p-8 text-[18px]">{down ? t('সার্ভারে পৌঁছানো যাচ্ছে না। আবার চেষ্টা হচ্ছে…', 'The server cannot be reached. Trying again…') : t('কন্ট্রোল রুম খোলা হচ্ছে…', 'Opening the control room…')}</p>
  return (
    <DeskProvider value={desk}>
      {toast}
      <Room key={mode} extra={<Staff />}
        top={<>{mode === 'drill' && <div className="shrink-0"><div className="tape" /><div className="flex flex-wrap items-center gap-3 bg-pale px-3 py-1.5"><p className="font-bold">{t('মহড়া চলছে। এখানকার কিছুই আসল নয়।', 'This is a Drill. Nothing here is real.')}</p>{me.role === 'admin' && <><button className="btn btn-small !min-h-9" disabled={busy} onClick={() => drill('next')}>{t('পরের খবর', 'Next report')}</button><button className="btn btn-small !min-h-9" disabled={busy} onClick={() => drill('prepare')}>{t('মহড়া নতুন করে সাজান', 'Prepare a new Drill')}</button></>}</div></div>}
          {down && <p className="flex items-center gap-2 bg-blush px-3 py-2 font-semibold text-sosdark" role="alert"><Icon name="nowifi" size={19} />{t(`সংযোগ নেই। এই তথ্য ${ago(loadedAt!)}-এর। সিদ্ধান্ত নেওয়ার আগে মনে রাখুন।`, `No connection. This picture is from ${ago(loadedAt!)}. Keep that in mind.`)}</p>}</>}
        right={<><div className="seg shrink-0 !rounded-[10px]" role="group" aria-label={t('আসল বা মহড়া', 'Live or Drill')}>{(['live', 'drill'] as const).map((m) => <button key={m} aria-pressed={mode === m} onClick={() => change(m)} className="!min-h-10 text-[15px]">{m === 'live' ? t('আসল', 'Live') : t('মহড়া', 'Drill')}</button>)}</div>
          <button className="min-h-11 px-2 text-[15px] font-semibold whitespace-nowrap text-soft" title={me.name} onClick={async () => { await supa()!.auth.signOut({ scope: 'local' }); await forgetWork(); location.assign('/login') }}>{t('বের হোন', 'Sign out')}</button></>} />
    </DeskProvider>
  )
}
