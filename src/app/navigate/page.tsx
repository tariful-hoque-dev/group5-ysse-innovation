'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { distanceM, inServiceArea } from '@/core/geo'
import { heading, straightWay, TURN, type Avoid, type Turn, type Way } from '@/core/nav'
import { crosses } from '@/core/nav'
import { findServices, SERVICE_LABEL, serviceName, type ServiceKind } from '@/core/services'
import type { LatLng, RoadBlock } from '@/core/types'
import { useAccount } from '@/lib/account'
import { useFacts } from '@/lib/citizen'
import { nearest, useHere, wayTo } from '@/lib/here'
import { useAgo, useLang } from '@/lib/lang'
import { useServices } from '@/lib/services'
import { kvGet, kvSet, myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { DistrictSelect } from '@/ui/account'
import { district } from '@/core/districts'
import { Icon } from '@/ui/icons'
import { Bones, DrillBar, Note, Shell, Tag, useOnline } from '@/ui/kit'
import { mePin, placePin } from '@/ui/pins'
import { useFar } from '@/lib/far'
import { LiteMap, zoneOf } from '@/ui/places'
import type { Mark, Zone } from '@/ui/places/lite'
import { useGpsWords } from '@/ui/place'

type Goal = LatLng & { id: string; name: string; icon: string; tone: string; note?: string }
type Pick = 'open' | ServiceKind
type Kept = { at: string; from: LatLng; goal: Goal; by: 'foot' | 'car'; way: Way; own?: boolean }
const ICON: Record<Turn, string> = { start: 'pin', end: 'check', straight: 'up', slight_right: 'turn_right', right: 'turn_right', sharp_right: 'turn_right', uturn: 'uturn', sharp_left: 'turn_left', left: 'turn_left', slight_left: 'turn_left', roundabout: 'round', ferry: 'boat', merge: 'up' }

export default function Navigate() {
  const { t, n, say, lang } = useLang(), bn = lang === 'bn', ago = useAgo(), far = useFar(), online = useOnline(), me = useAccount(), [mode, ready] = useMode(), { data } = useFacts(mode, ready), { list: all, fail, again } = useServices(), words = useGpsWords()
  const [home, setHome] = useState<MyHome | null>(null), { here, state, why, ask } = useHere(home), [own, setOwn] = useState<LatLng | null>(null), [dist, setDist] = useState(''), [choose, setChoose] = useState(false)
  const [kind, setKind] = useState<Pick>('hospital'), [goal, setGoal] = useState<Goal | null>(null), [by, setBy] = useState<'foot' | 'car'>('foot'), [got, setGot] = useState<Kept | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [steps, setSteps] = useState(false), [want, setWant] = useState<string | null>(null), turn = useRef(0)
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  useEffect(() => {
    const q = new URLSearchParams(location.search); setWant(q.get('to'))
    // A case of a rescuer comes through the phone's own memory. The place of a person in danger does not belong in an address.
    if (q.has('go')) try { const g = JSON.parse(sessionStorage.getItem('rq-go') ?? 'null') as Goal | null; if (g && Number.isFinite(g.lat)) { setGoal(g); setBy('car') } } catch { /* no memory */ }
    if (!q.size || (q.size === 1 && q.has('mode'))) void kvGet<Kept>('way').then((w) => { if (w && Date.now() - Date.parse(w.at) < 12 * 3600e3) { setGot(w); setGoal(w.goal); setBy(w.by); setOwn(w.from) } }).catch(() => {})
  }, [])
  const saved = me?.lat != null && me.lng != null ? { lat: me.lat, lng: me.lng } : null, d = district(dist), start: LatLng | null = own ?? (here ? { lat: here.lat, lng: here.lng } : saved)
  const wet = start && (data?.floods ?? []).find((f) => f.verified && f.level === 'flooded' && distanceM(f, start) <= f.radius_m)
  const open = useMemo<Goal[]>(() => (data?.shelters ?? []).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, name: s.name, icon: 'shelter', tone: '#014c2b', note: t(`এখন খোলা, ${n(s.free)} জনের জায়গা খালি`, `Open now, room for ${s.free} people`) })), [data, t, n])
  const goals = useMemo(() => (kind === 'open' ? nearest(open, start).slice(0, 8) : findServices(all ?? [], { kinds: [kind], from: start, max: 8 }).map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, m: s.m, name: serviceName(s, bn), icon: SERVICE_LABEL[s.kind].icon, tone: SERVICE_LABEL[s.kind].tone, note: (bn ? district(s.district)?.bn : district(s.district)?.en) ?? '' }))), [kind, all, open, start?.lat, start?.lng, bn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!want) return; const s = all?.find((x) => x.id === want), o = open.find((x) => x.id === want); if (s) { setGoal({ id: s.id, lat: s.lat, lng: s.lng, name: serviceName(s, bn), icon: SERVICE_LABEL[s.kind].icon, tone: SERVICE_LABEL[s.kind].tone }); setKind(s.kind); setWant(null) } else if (o) { setGoal(o); setKind('open'); setWant(null) } }, [want, all, open, bn])

  /** Without a map service our own road map of Feni still finds a way, and elsewhere only the direction is left. */
  const alone = useCallback(async (from: LatLng, to: Goal): Promise<{ way: Way; own?: boolean }> => {
    const avoid: Avoid[] = [...(data?.road_blocks ?? []).filter((b) => b.affects !== 'water').map((b) => ({ ...b, kind: 'block' as const })), ...(data?.floods ?? []).filter((f) => f.verified && f.level === 'flooded').map((f) => ({ ...f, label: f.name, kind: 'flood' as const }))]
    if (inServiceArea(from) && inServiceArea(to)) try {
      const { Router } = await import('@/core/roads'), x = new Router((data?.road_blocks ?? []) as unknown as RoadBlock[]).trip(from, to, 'ambulance', null)
      if (x.ok) return { own: true, way: { by: 'line', m: Math.round(x.distance_m), minutes: null, line: x.route as [number, number][], steps: [], avoided: 0, through: crosses(x.route as [number, number][], avoid).map((a) => a.label) } }
    } catch { /* the straight line is left */ }
    const w = straightWay(from, to); return { way: { ...w, avoided: 0, through: crosses(w.line, avoid).map((a) => a.label) } }
  }, [data])
  const find = useCallback(async (from: LatLng, to: Goal, how: 'foot' | 'car') => {
    const mine = ++turn.current; setBusy(true); setErr(''); setSteps(false)
    let x: { way: Way; own?: boolean } | null = null
    if (navigator.onLine) try {
      const r = await fetch('/api/route', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from, to, by: how, mode }), signal: AbortSignal.timeout(28000) }), j = await r.json()
      if (j.ok) x = { way: j.way }; else if (r.status === 429 || r.status === 400) { if (mine === turn.current) { setErr(t(j.error.bn, j.error.en)); setBusy(false) } return }
    } catch { /* our own way below */ }
    if (!x || x.way.by === 'line') x = await alone(from, to)
    if (mine !== turn.current) return
    const k: Kept = { at: new Date().toISOString(), from, goal: to, by: how, ...x }
    setGot(k); setBusy(false); void kvSet('way', k).catch(() => {})
  }, [alone, mode, t])
  const key = start && goal ? `${start.lat},${start.lng}:${goal.id}:${goal.lat}:${by}` : '', have = got && `${got.from.lat},${got.from.lng}:${got.goal.id}:${got.goal.lat}:${got.by}` === key
  useEffect(() => { if (ready && key && !have) void find(start!, goal!, by) }, [key, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const way = have ? got.way : null, line = way?.by === 'line', real = way && (!line || got?.own)
  const marks = useMemo<Mark[]>(() => [...(start ? [{ id: 'me', lat: start.lat, lng: start.lng, html: mePin(), label: t('শুরুর জায়গা', 'Starting place') }] : []), ...(goal ? [{ id: 'goal', lat: goal.lat, lng: goal.lng, html: placePin(goal.icon, goal.tone, true), label: goal.name, z: 900 }] : goals.map((g) => ({ id: g.id, lat: g.lat, lng: g.lng, html: placePin(g.icon, g.tone), label: g.name, onClick: () => setGoal(g) })))], [start?.lat, start?.lng, goal, goals, t]) // eslint-disable-line react-hooks/exhaustive-deps
  const zones = useMemo<Zone[]>(() => [...(data?.floods ?? []).map((f) => ({ id: f.id, lat: f.lat, lng: f.lng, r: f.radius_m, ...zoneOf(f), dash: !f.verified, label: f.name })), ...(data?.road_blocks ?? []).map((b) => ({ id: b.id, lat: b.lat, lng: b.lng, r: Math.max(40, b.radius_m), color: '#b3261e', fill: '#d93636', dash: true, label: b.label }))], [data])
  const fit = useMemo<[number, number][] | null>(() => (way ? way.line : start && goal ? [[start.lat, start.lng], [goal.lat, goal.lng]] : start && goals.length ? [[start.lat, start.lng], ...goals.slice(0, 5).map((g): [number, number] => [g.lat, g.lng])] : null), [way, goal, goals, start?.lat, start?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  const kinds: [Pick, string, string][] = [['hospital', 'hospital', t('হাসপাতাল', 'Hospital')], ['open', 'shelter', t('খোলা আশ্রয়কেন্দ্র', 'Open shelter')], ['shelter', 'shelter', t('আশ্রয়কেন্দ্র', 'Emergency shelter')], ['cyclone', 'cyclone', t('সাইক্লোন শেল্টার', 'Cyclone shelter')], ['fire', 'fire', t('ফায়ার স্টেশন', 'Fire station')], ['police', 'police', t('পুলিশ স্টেশন', 'Police station')]]
  const dir = start && goal && heading(start, goal)
  return (
    <Shell title={t('নিরাপদ জায়গার পথ', 'Way to safety')} wide>
      {mode === 'drill' && <DrillBar text={t('মহড়া: বন্যা আর বন্ধ রাস্তা বানানো।', 'Drill: the floods and closed roads are made up.')} />}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:gap-5">
        <div className="space-y-4">
          <section className="card p-4" aria-label={t('কোথা থেকে', 'From where')}>
            <div className="flex items-start gap-3"><span aria-hidden className="mt-1 size-4 shrink-0 rounded-full border-[3px] border-white bg-[#1f6fd1] shadow-[0_0_0_1px_#1f6fd1]" /><div className="min-w-0 flex-1 leading-snug"><p className="font-semibold">{t('কোথা থেকে', 'From where')}</p><p role="status" className="text-[15px] text-soft">{state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : own ? (d && own.lat === d.at[0] ? t(`${d.bn} জেলার মাঝখান থেকে`, `From the middle of ${d.en} district`) : t('ম্যাপে দেখানো জায়গা থেকে', 'From the place you chose on the map')) : here ? (here.from === 'gps' ? t('আপনার এখনকার জায়গা', 'Where you are now') : t('আপনার নিবন্ধিত বাড়ি', 'Your registered home')) : saved ? t('প্রোফাইলে রাখা জায়গা', 'The place saved in your profile') : t('শুরুর জায়গা দরকার', 'A starting place is needed')}</p></div></div>
            {state === 'fail' && !own && <p role="alert" className="mt-2 text-[15px] text-warndark">{words(why)}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2.5"><button type="button" className={`btn !px-2 ${start ? '' : 'btn-main'}`} disabled={state === 'busy'} onClick={() => { setOwn(null); setDist(''); setChoose(false); void ask() }}><Icon name="gps" size={19} />{t('আমার জায়গা', 'My location')}</button><button type="button" className="btn !px-2" aria-pressed={choose} onClick={() => setChoose(!choose)}><Icon name="pin" size={19} />{t('ম্যাপে দেখাব', 'Choose on map')}</button></div>
            <div className="mt-2.5"><label className="sr-only" htmlFor="from-d">{t('অথবা জেলা', 'Or a district')}</label><DistrictSelect id="from-d" value={dist} any={t('অথবা জেলা বেছে নিন', 'Or choose a district')} onChange={(x) => { setDist(x); const y = district(x); setOwn(y ? { lat: y.at[0], lng: y.at[1] } : null) }} /></div>
          </section>
          {wet && <Note tone="bad">{t(`আপনি ${wet.name} এলাকায়, যেখানে পানি উঠেছে। পানি গভীর বা স্রোত থাকলে রওনা দেবেন না, উঁচুতে থাকুন আর SOS পাঠান।`, `You are in ${wet.name}, which is under water. If it is deep or flowing, do not set out. Stay high and send an SOS.`)} <Link href="/sos" className="font-bold underline">SOS</Link></Note>}
          <section className="card" aria-label={t('কোথায় যাবেন', 'Where to')}>
            <div className="flex min-h-[52px] items-center px-4 pt-2"><h2 className="flex-1 text-[17px] font-bold">{t('কোথায় যাবেন', 'Where to')}</h2>{goal && <button type="button" className="press min-h-11 rounded-sm px-2 font-semibold text-deep" onClick={() => { setGoal(null); turn.current++; setBusy(false); setErr('') }}>{t('বদলান', 'Change')}</button>}</div>
            {goal ? <div className="flex items-center gap-3 border-t border-line px-4 py-3"><span style={{ color: goal.tone }}><Icon name={goal.icon} size={25} /></span><span className="min-w-0 flex-1 leading-snug"><b className="block break-words">{goal.name}</b>{goal.note && <span className="text-[14.5px] text-soft">{goal.note}</span>}</span></div> : <>
              <div className="scroll-x px-4 pb-3">{kinds.map(([k, icon, l]) => <button type="button" key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}><Icon name={icon} size={18} />{l}</button>)}</div>
              {!start ? <p className="border-t border-line px-4 py-5 text-soft">{t('আগে শুরুর জায়গা দিন, তখন সবচেয়ে কাছেরটা আগে আসবে।', 'Give the starting place first. Then the closest one comes first.')}</p>
                : kind !== 'open' && !all ? (fail ? <p className="border-t border-line px-4 py-4" role="alert">{t('তালিকা আনা যায়নি।', 'The list could not be fetched.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={again}>{t('আবার চেষ্টা', 'Try again')}</button></p> : <Bones />)
                : goals.length ? <ul className="rows border-t border-line">{goals.map((g) => <li key={g.id}><button type="button" className="press flex min-h-[58px] w-full items-center gap-3 px-4 py-2 text-left" onClick={() => setGoal(g)}><span style={{ color: g.tone }}><Icon name={g.icon} size={22} /></span><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium break-words">{g.name}</span>{g.note && <span className="block text-[14px] text-soft">{g.note}</span>}</span><span className="tnum text-[14px] text-soft">{far(g.m)}</span></button></li>)}</ul>
                : <p className="border-t border-line px-4 py-5 text-soft">{kind === 'open' ? t('কন্ট্রোল রুম এখন কোনো আশ্রয়কেন্দ্র খোলেনি। পাশের তালিকায় অন্য জায়গা দেখুন।', 'The control room has no shelter open now. Look at the other kinds of places.') : t('তালিকায় এমন জায়গা নেই।', 'There is no such place in the list.')}</p>}
            </>}
          </section>
        </div>
        <div className="space-y-4">
          <LiteMap page label={t('পথের ম্যাপ', 'Map of the way')} className={`h-[46dvh] min-h-[300px] rounded border lg:h-[420px] ${choose ? 'border-deep' : 'border-line'}`} marks={marks} zones={zones} path={way ? { pts: way.line, known: !!real } : null} fit={fit} onPick={(p) => { if (!choose) return; setOwn(p); setDist(''); setChoose(false) }} />
          {choose && <Note>{t('ম্যাপে শুরুর জায়গায় চাপ দিন।', 'Tap the starting place on the map.')}</Note>}
          {goal && start && <section className="card p-4" aria-live="polite">
            <div className="seg mb-3" role="group" aria-label={t('কীভাবে যাবেন', 'How you go')}>{(['foot', 'car'] as const).map((k) => <button type="button" key={k} aria-pressed={by === k} onClick={() => setBy(k)}>{k === 'foot' ? t('হেঁটে', 'On foot') : t('গাড়িতে', 'By car')}</button>)}</div>
            {err ? <Note tone="bad">{err} <button type="button" className="min-h-11 font-bold underline" onClick={() => void find(start, goal, by)}>{t('আবার চেষ্টা', 'Try again')}</button></Note> : busy || !way ? <p role="status" className="py-2 text-soft">{t('রাস্তা খোঁজা হচ্ছে…', 'Finding the way…')}</p> : <>
              <p className="tnum text-[25px] leading-tight font-bold text-deep">{far(way.m)}{' '}{way.minutes != null && <span className="ml-2 text-[17px] font-medium text-ink">{way.minutes < 90 ? t(`প্রায় ${n(way.minutes)} মিনিট`, `about ${way.minutes} min`) : t(`প্রায় ${n(+(way.minutes / 60).toFixed(1))} ঘণ্টা`, `about ${+(way.minutes / 60).toFixed(1)} hours`)}</span>}</p>
              {line && <Note tone="bad">{got?.own ? t('রাস্তার সার্ভিস পাওয়া যায়নি। এটি এই ফোনে থাকা ফেনীর রাস্তার ম্যাপ থেকে বের করা, ধাপে ধাপে নির্দেশনা নেই।', 'No map service answered. This way comes from the road map of Feni on this phone, without step-by-step directions.') : t(`${online ? 'রাস্তার সার্ভিস সাড়া দিচ্ছে না' : 'ইন্টারনেট নেই'}, তাই রাস্তা জানা নেই। ম্যাপের দাগ শুধু সোজা দিক: ${dir?.bn}।`, `${online ? 'The map service does not answer' : 'There is no internet'}, so the road is not known. The line shows only the direction: ${dir?.en}.`)}</Note>}
              {way.through.length > 0 && <div className="mt-3"><Note tone="bad">{t(`এই পথ চিহ্নিত জায়গার ভেতর দিয়ে যায়: ${way.through.join(', ')}। অন্য পথ পাওয়া যায়নি। একা যাবেন না, আগে ৯৯৯ বা কন্ট্রোল রুমে কথা বলুন।`, `This way goes through marked places: ${way.through.join(', ')}. No other way was found. Do not go alone, and talk to 999 or the control room first.`)}</Note></div>}
              {way.avoided > 0 && way.through.length === 0 && <p className="mt-2"><Tag tone="green">{t(`${n(way.avoided)}টি প্লাবিত বা বন্ধ জায়গা এড়ানো হয়েছে`, `${way.avoided} flooded or closed ${way.avoided === 1 ? 'place is' : 'places are'} avoided`)}</Tag></p>}
              <p className="mt-3 border-t border-line pt-3 text-[15px]"><b>{t('এই পথ নিরাপদ, এমন কথা আমরা দিতে পারি না।', 'We cannot promise that this way is safe.')}</b> <span className="text-soft">{t('শুধু কন্ট্রোল রুমের জানা প্লাবিত এলাকা আর বন্ধ রাস্তা এড়ানো হয়। পথে পানি দেখলে নামবেন না, ফিরে আসুন।', 'Only the flooded areas and closed roads that the control room knows are avoided. If you see water on the way, do not enter it. Turn back.')}</span></p>
              {way.steps.length > 0 && <><button type="button" className="press mt-2 flex min-h-12 w-full items-center gap-2 rounded-sm font-semibold text-deep" aria-expanded={steps} onClick={() => setSteps(!steps)}><Icon name={steps ? 'minus' : 'plus'} size={19} />{t(`ধাপে ধাপে পথ (${n(way.steps.length)}টি ধাপ)`, `Step by step (${way.steps.length} steps)`)}</button>
                {steps && <ol className="rows rounded border border-line">{way.steps.map((s, k) => <li key={k} className="flex items-center gap-3 px-3 py-2.5"><Icon name={ICON[s.turn]} size={22} className="text-deep" /><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium">{say(TURN[s.turn])}</span>{s.road && <span className="block text-[14px] text-soft">{s.road}</span>}</span>{s.m > 0 && <span className="tnum text-[14.5px] text-soft">{far(s.m)}</span>}</li>)}</ol>}</>}
              <div className="mt-3 grid grid-cols-2 gap-2.5"><button type="button" className="btn !px-2" onClick={() => void find(start, goal, by)}><Icon name="swap" size={19} />{t('আবার খুঁজুন', 'Find again')}</button><a className="btn !px-2" href={wayTo(goal)} target="_blank" rel="noreferrer">Google Maps</a></div>
              <p className="mt-3 text-[13.5px] text-soft">{way.by === 'valhalla' ? 'Valhalla (FOSSGIS), OpenStreetMap' : way.by === 'osrm' ? 'OSRM, OpenStreetMap' : t('এই ফোনের হিসাব', 'Worked out on this phone')} · {ago(got!.at)}{t('। ', '. ')}{t('এই পথ ফোনে জমা থাকে।', 'This way stays on your phone.')}</p>
            </>}
          </section>}
        </div>
      </div>
    </Shell>
  )
}
