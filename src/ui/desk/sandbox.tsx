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
import { DeskProvider, type Desk } from './desk'
import { Room } from './room'
import { useToast } from './toast'

const WHO: Actor = { name: 'You', role: 'operator', team_id: null }
/** The whole control room inside one browser tab. Nothing here reaches the real system. */
export function Sandbox() {
  const { t, n, say } = useLang(), [d, set] = useState<Drill | null>(null), [speed, setSpeed] = useState(20), [auto, setAuto] = useState(false), [toast, tell] = useToast(), ref = useRef(d), autoRef = useRef(auto)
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 bg-pale px-3 py-1.5">
          <p className="tnum font-bold">{t(`মহড়ার ${n(mins)} মিনিট`, `Drill minute ${mins}`)}</p>
          <div className="seg !rounded-[10px]" role="group" aria-label={t('সময়ের গতি', 'Speed')}>{([[0, 'pause', t('থামান', 'Pause')], [20, 'play', t('চলুক', 'Run')], [60, '', t('দ্রুত', 'Fast')]] as const).map(([v, icon, l]) => <button key={v} aria-pressed={speed === v} onClick={() => setSpeed(v)} className="flex !min-h-9 items-center gap-1.5 text-[15px]">{icon && <Icon name={icon} size={16} />}{l}</button>)}</div>
          <button className="btn btn-small !min-h-9" disabled={!next} onClick={() => put(forward(d, Math.max(1000, d.start + (next?.min ?? 0) * 60e3 - d.now + 1000)))}>{next ? t('পরের খবর', 'Next report') : t('সব খবর এসেছে', 'All reports are in')}</button>
          <button className="btn btn-small !min-h-9" onClick={() => { const c = crowd(Math.floor(d.now / 1000), 300, new Date(d.now).toISOString(), 'drill'); put({ ...d, world: addReports(d.world, c.reports) }); if (!speed) setSpeed(20); tell(t('৩০০টি বানানো রিপোর্ট একসাথে এসেছে। ইনবক্সে দেখুন কত দ্রুত পড়া হয়।', '300 made-up reports arrived at once. Watch the inbox work through them.')) }}>{t('৩০০টি রিপোর্ট একসাথে', '300 reports at once')}</button>
          <label className="flex min-h-9 items-center gap-2 text-[15px]"><input type="checkbox" className="size-5 accent-[#014c2b]" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{t('পরামর্শ নিজে নিজে অনুমোদন (শুধু মহড়ায়)', 'Approve suggestions by itself (Drill only)')}</label>
          <button className="min-h-9 text-[15px] font-semibold underline" onClick={() => put(forward(newDrill(), 60e3))}>{t('নতুন করে শুরু', 'Start again')}</button>
          {d.tip && <p className="w-full text-[15px] leading-snug lg:w-auto lg:flex-1 lg:text-right"><b>{t('এইমাত্র:', 'Just now:')}</b> {say(d.tip)}</p>}
        </div></div>} />
    </DeskProvider>
  )
}
function Intro({ onStart }: { onStart: () => void }) {
  const { t, n } = useLang()
  const steps = [
    t('SMS, অ্যাপ, ফোন আর ফেসবুকের খবর এক জায়গায় আসবে। একই ঘটনার রিপোর্ট জুড়ে যাবে।', 'Reports arrive by SMS, app, phone and Facebook. Reports of the same incident join together.'),
    t('সবচেয়ে জরুরি ঘটনা উপরে থাকবে, কারণসহ। তালিকা থেকে একটি খুলুন।', 'The most urgent case is on top, with the reasons. Open one from the list.'),
    t('পরামর্শ দেখে দল পাঠান। সিদ্ধান্ত সবসময় আপনার।', 'Read the suggestion and send a team. The decision is always yours.'),
    t('“দল ও ত্রাণ” থেকে একটি রাস্তা বা নৌপথ বন্ধ দেখান। পরিকল্পনা বদলে যাবে।', 'Mark a road or waterway blocked under “Teams & supplies”. The plan changes.'),
    t('“নীরব এলাকা” থেকে জিজ্ঞেস করুন কে উত্তর দিচ্ছে না।', 'Under “Quiet areas”, ask homes in and see who does not answer.'),
  ]
  return (
    <div className="flex min-h-dvh flex-col"><div className="tape" />
      <header className="mx-auto flex w-full max-w-[1040px] items-center justify-between px-4 py-3"><Link href="/" aria-label="ResQNet"><Logo /></Link><LangSwitch /></header>
      <main className="mx-auto grid w-full max-w-[1040px] flex-1 content-start gap-10 px-4 pt-4 pb-16 md:grid-cols-[1.1fr_1fr] md:pt-12">
        <div><h1 className="text-[32px] leading-[1.2] font-bold text-deep sm:text-[42px]">{t('বন্যার রাতে কন্ট্রোল রুমে বসুন', 'Take the control room on a flood night')}</h1>
          <p className="mt-3 text-[17px]">{t('এটি মহড়া। ফেনীর আসল ম্যাপ, কিন্তু সব মানুষ, ফোন নম্বর, দল আর ঘটনা বানানো। এখানকার কিছুই আসল সিস্টেমে যায় না।', 'This is a Drill. The map of Feni is real, but every person, phone number, team and incident is made up. Nothing here reaches the live system.')}</p>
          <button className="btn btn-main mt-6 min-h-[56px] w-full text-[18px] font-bold sm:w-auto sm:px-10" onClick={onStart}><Icon name="play" />{t('মহড়া শুরু করুন', 'Start the Drill')}</button>
          <p className="mt-3 text-soft">{t('লগইন লাগে না। ইন্টারনেট চলে গেলেও চলবে।', 'No login. It keeps running even if the internet goes away.')}</p>
          <div className="card rows mt-7"><Row icon="user" title={t('আটকে পড়া মানুষের অ্যাপ', 'The app of a trapped person')} text={t('মহড়ার তথ্য দিয়ে SOS, ম্যাপ আর পরিবার দেখুন', 'Try SOS, Map and Family with Drill data')} href="/?mode=drill" /><Row icon="boat" title={t('উদ্ধারকারী দলের ফোন', 'The phone of a rescue team')} text={t('একটি বানানো কাজ শেষ করে দেখুন', 'Finish one made-up task')} href="/team?try" /></div></div>
        <ol className="relative space-y-5 self-center before:absolute before:top-3 before:bottom-6 before:left-[17px] before:w-[2px] before:bg-line">{steps.map((s, k) => <li key={k} className="relative flex gap-4"><span className="tnum z-10 grid size-9 shrink-0 place-items-center rounded-full border border-line bg-white font-bold text-deep">{n(k + 1)}</span><p className="pt-1">{s}</p></li>)}</ol>
      </main>
    </div>
  )
}
