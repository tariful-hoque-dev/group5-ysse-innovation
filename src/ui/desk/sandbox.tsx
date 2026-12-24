'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { act as decide, Refused, type Action, type Actor } from '@/core/actions'
import { makePlan } from '@/core/allocate'
import { crowd } from '@/core/crowd'
import { applyPatch } from '@/core/pipeline'
import { DRILL_STORY } from '@/core/scenario'
import { addReports, forward, newDrill, type Drill } from '@/core/sim'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { Logo, LangSwitch, Row } from '../kit'
import { DeskProvider, useDesk, type Desk } from './desk'
import { Room, type RoomState } from './room'
import { useToast } from './toast'

const WHO: Actor = { name: 'You', role: 'operator', team_id: null }
/** The whole control room inside one browser tab. Nothing here reaches the real system. */
export function Sandbox() {
  const { t, n, say } = useLang(), [d, set] = useState<Drill | null>(null), [speed, setSpeed] = useState(20), [auto, setAuto] = useState(false), [more, setMore] = useState(false), [lead, setLead] = useState(true), [toast, tell] = useToast(), ref = useRef(d), autoRef = useRef(auto)
  useEffect(() => { ref.current = d }, [d])
  useEffect(() => { autoRef.current = auto }, [auto])
  const put = useCallback((x: Drill) => { ref.current = x; set(x) }, [])
  const act = useCallback(async (a: Action) => {
    const x = ref.current
    if (!x) return false
    try { put({ ...x, world: applyPatch(x.world, decide(x.world, a, WHO, new Date(x.now).toISOString())) }); return true }
    catch (e) { if (e instanceof Refused) { tell(t(e.bn, e.en)); return false } throw e }
  }, [put, t, tell])
  const running = !!d
  useEffect(() => {
    if (!running || !speed) return
    const k = setInterval(() => {
      const x = ref.current
      if (!x) return
      let y = forward(x, 500 * speed)
      if (autoRef.current) { const at = new Date(y.now).toISOString(), s = makePlan(y.world, at).suggestions[0]; if (s) try { y = { ...y, world: applyPatch(y.world, decide(y.world, { type: 'approve', incident_id: s.incident_id, team_id: s.team_id, shelter_id: s.shelter_id, people: s.people }, WHO, at)) } } catch { /* it was taken a moment ago */ } }
      put(y)
    }, 500)
    return () => clearInterval(k)
  }, [running, speed, put])
  const desk = useMemo<Desk | null>(() => d && { world: d.world, mode: 'drill', kind: 'sandbox', now: new Date(d.now).toISOString(), who: WHO, act, busy: false, forwarder: null, loadedAt: null }, [d, act])
  if (!d || !desk) return <Intro onStart={() => put(forward(newDrill(), 60e3))} />
  const mins = Math.floor((d.now - d.start) / 60e3), next = DRILL_STORY[d.fired]
  return (
    <DeskProvider value={desk}>
      {toast}
      <Room top={<div className="shrink-0"><div className="tape" />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-pale px-3 py-1.5">
          <p className="tnum font-bold"><span className="max-sm:hidden">{t('মহড়ার', 'Drill,')} </span>{t(`${n(mins)} মিনিট`, `${mins} min`)}</p>
          <button className="btn btn-small !min-h-9" onClick={() => setSpeed(speed ? 0 : 20)}><Icon name={speed ? 'pause' : 'play'} size={16} />{speed ? t('থামান', 'Pause') : t('চালান', 'Run')}</button>
          <button className="btn btn-small !min-h-9" disabled={!next} onClick={() => put(forward(d, Math.max(1000, d.start + (next?.min ?? 0) * 60e3 - d.now + 1000)))}>{next ? t('পরের খবর', 'Next report') : t('সব খবর এসেছে', 'All reports are in')}</button>
          <button className="flex min-h-9 items-center gap-1 px-1 text-[15px] font-semibold text-deep underline" aria-expanded={more} onClick={() => setMore(!more)}>{more ? t('কম দেখান', 'Show less') : t('আরও', 'More')}</button>
          {d.tip && !more && <p className="w-full text-[15px] leading-snug lg:w-auto lg:flex-1 lg:text-right"><b>{t('এইমাত্র:', 'Just now:')}</b> {say(d.tip)}</p>}
          {more && <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-1.5">
            <button className="btn btn-small !min-h-9" aria-pressed={speed === 60} onClick={() => setSpeed(speed === 60 ? 20 : 60)}>{speed === 60 ? t('স্বাভাবিক গতি', 'Normal speed') : t('দ্রুত চালান', 'Run faster')}</button>
            <button className="btn btn-small !min-h-9" onClick={() => { const c = crowd(Math.floor(d.now / 1000), 300, new Date(d.now).toISOString(), 'drill'); put({ ...d, world: addReports(d.world, c.reports) }); if (!speed) setSpeed(20); tell(t('৩০০টি বানানো রিপোর্ট একসাথে এসেছে। ইনবক্সে দেখুন কত দ্রুত পড়া হয়।', '300 made-up reports arrived at once. Watch the inbox work through them.')) }}>{t('৩০০টি রিপোর্ট একসাথে', '300 reports at once')}</button>
            <label className="flex min-h-9 items-center gap-2 text-[15px]"><input type="checkbox" className="size-5 accent-[#014c2b]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{t('পরামর্শ নিজে নিজে অনুমোদন (শুধু মহড়ায়)', 'Approve suggestions by itself (Drill only)')}</label>
            <button className="min-h-9 text-[15px] font-semibold underline" onClick={() => put(forward(newDrill(), 60e3))}>{t('নতুন করে শুরু', 'Start again')}</button>
          </div>}
        </div></div>} guide={lead ? (r) => <Guide key={d.start} room={r} onClose={() => setLead(false)} /> : () => null} />
    </DeskProvider>
  )
}
/** One line that says what to do next. It follows what the person has really done in the Drill. */
function Guide({ room, onClose }: { room: RoomState; onClose: () => void }) {
  const { t, n } = useLang(), { world, plan } = useDesk(), top = plan.suggestions[0]?.incident_id, sent = world.assignments.length > 0, blocked = world.road_blocks.some((b) => b.marked_by === WHO.name), asked = world.checkins.length > 0
  const inc = world.incidents.find((i) => i.id === room.sel)
  const [k, text, act]: [number, string, { l: string; f: () => void } | null] = !sent
    ? inc ? [2, t('কে, কোথায়, কেন জরুরি, পড়ে নিন। তারপর সবুজ “পাঠান” বোতামে দল পাঠান।', 'Read who, where and why it is urgent. Then send a team with the green “Send” button.'), top && top !== inc.id ? { l: t('দল পাঠানো যায় এমন ঘটনা', 'A case a team can reach'), f: () => room.open(top) } : null]
      : [1, t('সবচেয়ে জরুরি ঘটনাটি খুলুন।', 'Open the most urgent case.'), top ? { l: t('খুলুন', 'Open it'), f: () => room.open(top) } : null]
    : !blocked ? [3, t('দল রওনা হয়েছে। এবার একটি রাস্তা বা নৌপথ বন্ধ দেখান, পরিকল্পনা বদলে যাবে।', 'The team is on its way. Now mark a road or waterway as blocked and see the plan change.'), room.tab === 'assets' ? null : { l: t('দল ও ত্রাণ খুলুন', 'Open Teams & supplies'), f: () => room.go('assets') }]
    : !asked ? [4, t('ইউনিয়ন বেছে জিজ্ঞেস করুন “আপনি কি নিরাপদ?” আর দেখুন কারা চুপ।', 'Choose unions, ask “Are you safe?” and see who stays silent.'), room.tab === 'silence' ? null : { l: t('নীরব এলাকা খুলুন', 'Open Quiet areas'), f: () => room.go('silence') }]
    : [5, t('মূল চারটি কাজ দেখা শেষ। এখন নিজের মতো চালান।', 'You have seen the four main jobs. Now run it your own way.'), null]
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-white px-3 py-2" role="status">
      <span className="tnum rounded-sm bg-deep px-2 py-0.5 text-[14px] font-bold text-white">{k > 4 ? <Icon name="check" size={18} /> : t(`এখন করুন ${n(k)}/${n(4)}`, `Do now ${k}/4`)}</span>
      <p className="min-w-[200px] flex-1 text-[15.5px] leading-snug font-medium">{text}</p>
      {act && <button className="btn btn-main btn-small !min-h-9" onClick={act.f}>{act.l}</button>}
      <button className="min-h-9 px-1 text-[15px] text-soft underline" onClick={onClose}>{t('লুকান', 'Hide')}</button>
    </div>
  )
}
function Intro({ onStart }: { onStart: () => void }) {
  const { t, n } = useLang()
  const steps = [
    [t('খবর আসে', 'Reports arrive'), t('SMS, অ্যাপ, ফোন আর ফেসবুকের খবর এক তালিকায়। একই ঘটনার রিপোর্ট জুড়ে যায়।', 'SMS, app, phone and Facebook in one list. Reports of the same incident join together.')],
    [t('কে আগে, সেটা দেখায়', 'It shows who comes first'), t('সবচেয়ে জরুরি ঘটনা উপরে, পাশে কারণ লেখা।', 'The most urgent case is on top, with the reasons.')],
    [t('আপনি দল পাঠান', 'You send a team'), t('সিস্টেম পরামর্শ দেয়, সিদ্ধান্ত সবসময় আপনার।', 'The system suggests. The decision is always yours.')],
  ]
  return (
    <div className="flex min-h-dvh flex-col"><div className="tape" />
      <header className="mx-auto flex w-full max-w-[960px] items-center gap-3 px-4 py-3"><Link href="/" aria-label="ResQNet"><Logo /></Link><Link href="/" className="btn btn-small"><Icon name="back" size={18} />{t('হোম', 'Home')}</Link><span className="ml-auto"><LangSwitch /></span></header>
      <main className="mx-auto w-full max-w-[960px] flex-1 px-4 pt-4 pb-16 md:pt-8">
        <h1 className="text-[30px] leading-[1.2] font-bold text-deep sm:text-[38px]">{t('বন্যার রাতে কন্ট্রোল রুমে বসুন', 'Take the control room on a flood night')}</h1>
        <p className="mt-3 max-w-[62ch] text-[17px]">{t('এটি মহড়া। ফেনীর আসল ম্যাপ, কিন্তু সব মানুষ, ফোন নম্বর, দল আর ঘটনা বানানো। এখানকার কিছুই আসল সিস্টেমে যায় না।', 'This is a Drill. The map of Feni is real, but every person, phone number, team and incident is made up. Nothing here reaches the live system.')}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3"><button className="btn btn-main min-h-[56px] w-full text-[18px] font-bold sm:w-auto sm:px-10" onClick={onStart}><Icon name="play" />{t('মহড়া শুরু করুন', 'Start the Drill')}</button>
          <p className="text-soft">{t('লগইন লাগে না। শুরু করলে কী করতে হবে, ধাপে ধাপে বলা হবে।', 'No login. After you start, it tells you what to do, step by step.')}</p></div>
        <ol className="mt-9 grid gap-4 md:grid-cols-3">{steps.map(([h, s], k) => <li key={h} className="card flex gap-3 p-4"><span className="tnum grid size-8 shrink-0 place-items-center rounded-full bg-pale font-bold text-deep">{n(k + 1)}</span><span><b className="block text-[17px]">{h}</b><span className="mt-1 block text-[15.5px] text-soft">{s}</span></span></li>)}</ol>
        <h2 className="mt-9 mb-3 text-[17px] font-bold">{t('অন্য কারও জায়গা থেকে দেখুন', 'See it from another side')}</h2>
        <div className="grid gap-4 md:grid-cols-2"><div className="card"><Row icon="user" title={t('আটকে পড়া মানুষের অ্যাপ', 'The app of a trapped person')} text={t('মহড়ার তথ্য দিয়ে SOS, ম্যাপ আর পরিবার দেখুন', 'Try SOS, Map and Family with Drill data')} href="/?mode=drill" /></div><div className="card"><Row icon="boat" title={t('উদ্ধারকারী দলের ফোন', 'The phone of a rescue team')} text={t('একটি বানানো কাজ শেষ করে দেখুন', 'Finish one made-up task')} href="/team?try" /></div></div>
      </main>
    </div>
  )
}
