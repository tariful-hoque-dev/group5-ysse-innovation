'use client'
import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import { isActive } from '@/core/allocate'
import { DECLINE, type Action, type DeclineReason } from '@/core/actions'
import { newId } from '@/core/id'
import { DANGER_LABEL, WATER_LABEL } from '@/core/score'
import type { LatLng, World } from '@/core/types'
import { useAgo, useLang } from '@/lib/lang'
import { DANGER_ICON, Icon } from './icons'
import { Call, Note, Stepper } from './kit'
import type { Line, Pin } from './map'
import { ReportPhoto } from './photo'
import { incidentPin, roundPin, squarePin } from './pins'
import { askGps } from './place'
import { placeName, TEAM_ICON } from './desk/incidents'

const FeniMap = dynamic(() => import('./map'), { ssr: false, loading: () => <div className="h-full bg-mist" /> })
/** One task, big buttons, wet hands. Every button works with no signal. */
export function Field({ world, teamId, act, now }: { world: World; teamId: string; act: (a: Action) => void; now?: string }) {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [count, setCount] = useState<number | null>(null), [block, setBlock] = useState<'' | 'ask' | 'tap' | 'gps'>(''), [nope, setNope] = useState(false)
  const team = world.teams.find((x) => x.id === teamId), job = world.assignments.find((a) => a.team_id === teamId && isActive(a)), i = job && world.incidents.find((x) => x.id === job.incident_id), sh = job && world.shelters.find((x) => x.id === job.shelter_id)
  const last = world.assignments.filter((a) => a.team_id === teamId && a.note === 'blocked').sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
  const pins = useMemo<Pin[]>(() => [
    ...(team ? [{ id: team.id, kind: 'team' as const, lat: team.lat, lng: team.lng, html: roundPin(TEAM_ICON[team.kind], '#25865a', true), label: team.name }] : []),
    ...(i?.lat != null ? [{ id: i.id, kind: 'incident' as const, lat: i.lat, lng: i.lng!, radius: i.radius_m ?? undefined, html: incidentPin(DANGER_ICON[i.danger], n(i.people), '#d93636', true, false), label: placeName(i, lang) }] : []),
    ...world.shelters.filter((s) => s.status === 'open').map((s) => ({ id: s.id, kind: 'shelter' as const, lat: s.lat, lng: s.lng, html: squarePin('shelter', '#014c2b'), label: s.name })),
    ...world.road_blocks.filter((b) => !b.cleared_at).map((b) => ({ id: b.id, kind: 'block' as const, lat: b.lat, lng: b.lng, radius: b.radius_m, tone: '#d93636', html: roundPin('block', '#d93636', true), label: b.label })),
  ], [world, team, i, lang, n])
  const lines = useMemo<Line[]>(() => (job && job.status !== 'arrived' && job.route.length > 1 ? [{ id: job.id, pts: job.route, tone: 'active' }] : []), [job])
  const focus = useMemo(() => (i?.lat != null ? { lat: i.lat, lng: i.lng! } : null), [i?.lat, i?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  const idle = useMemo(() => (team ? { lat: team.lat, lng: team.lng } : null), [team?.lat, team?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!team) return <Note>{t('আপনাকে এখনো কোনো দলে রাখা হয়নি। কন্ট্রোল রুমকে বলুন।', 'You are not in a team yet. Tell the control room.')}</Note>
  const send = (p: LatLng) => { if (job) act({ type: 'road_blocked', block_id: newId(), assignment_id: job.id, ...p, affects: team.kind === 'boat' ? 'water' : 'road', label: team.name }); setBlock('') }
  if (!job || !i) return (
    <div className="space-y-5">
      {last && Date.now() - Date.parse(last.updated_at) < 3600e3 && <Note tone="info">{t('রাস্তা বন্ধ, অন্য পথ নেই। এই কাজ থেকে আপনাকে ছাড়া হয়েছে, ঘটনাটি আবার তালিকায় গেছে।', 'The way was blocked and there is no other way. You are released, and the incident is back on the list.')}</Note>}
      <div className="card p-5"><p className="flex items-center gap-3 text-[17px] font-bold text-deep"><Icon name={TEAM_ICON[team.kind]} size={34} />{team.name}</p><p className="mt-2">{t('এখন কোনো কাজ নেই। কন্ট্রোল রুম কাজ দিলে এখানে আসবে।', 'No task now. It will appear here when the control room sends one.')}</p>
        <div className="mt-4 border-t border-line pt-3"><p className="mb-2 font-semibold">{team.status === 'offline' ? t('আপনারা এখন ছুটিতে, কাজ দেওয়া হবে না', 'You are off duty, so no task is given') : t('আপনারা এখন খালি, কাজ আসতে পারে', 'You are free, a task may come')}</p><button className={`btn w-full ${team.status === 'offline' ? 'btn-main' : ''}`} onClick={() => act({ type: 'duty', team_id: team.id, on: team.status === 'offline' })}>{team.status === 'offline' ? t('কাজে ফিরলাম', 'We are back on duty') : t('ছুটি নিচ্ছি', 'Go off duty')}</button></div></div>
      <div className="h-[46vh] overflow-hidden rounded border border-line"><FeniMap free pins={pins} focus={idle} className="h-full" /></div>
    </div>
  )
  const reports = world.reports.filter((r) => r.incident_id === i.id), phones = [...new Set(reports.map((r) => r.phone).filter(Boolean))] as string[], rescued = count ?? job.people_planned
  return (
    <div className="space-y-5">
      <section className="card p-4">
        <p className="flex items-start gap-3"><Icon name={DANGER_ICON[i.danger]} size={30} className="mt-0.5 text-sos" /><span><b className="block text-[21px] leading-tight font-bold text-deep">{placeName(i, lang)}</b><span className="text-soft">{say(DANGER_LABEL[i.danger])} · {n(i.code)}</span></span></p>
        <p className="mt-3 text-[16px] font-bold">{t(`${n(job.people_planned)} জনকে আনুন`, `Bring ${job.people_planned} people`)}{(i.children > 0 || i.elderly > 0 || i.sick > 0) && <span className="block text-[16px] font-medium">{[i.children && t(`${n(i.children)} শিশু`, `${i.children} children`), i.elderly && t(`${n(i.elderly)} বয়স্ক`, `${i.elderly} elderly`), i.sick && t(`${n(i.sick)} অসুস্থ`, `${i.sick} sick`)].filter(Boolean).join(', ')}</span>}</p>
        <p className="mt-1 text-[16px]">{i.water_level != null && <>{t('পানি', 'Water')}: <b>{say(WATER_LABEL[i.water_level])}</b> · </>}{t(`প্রায় ${n(job.minutes)} মিনিট, ${n((job.distance_m / 1000).toFixed(1))} কিমি`, `about ${job.minutes} min, ${(job.distance_m / 1000).toFixed(1)} km`)}</p>
        {i.place_text && <p className="mt-1 flex gap-2 text-[16px]"><Icon name="pin" className="mt-0.5" /><span className="min-w-0 flex-1 break-words">{t('ঠিকানা:', 'Address:')} <b>{i.place_text}</b></span></p>}
        {sh && <p className="mt-1 flex items-center gap-2 text-[16px]"><Icon name="shelter" />{t('নিয়ে যাবেন:', 'Take them to:')} <b>{sh.name}</b></p>}
        {job.medkits_reserved > 0 && <p className="mt-1 flex items-center gap-2 text-[16px]"><Icon name="kit" />{t('ফার্স্ট এইড বাক্স সাথে নিন', 'Take the first aid box')}</p>}
        {job.note === 'new_route' && <div className="mt-3"><Note tone="good">{t('নতুন পথ দেওয়া হয়েছে।', 'You have a new route.')}</Note></div>}
        {job.note === 'new_shelter' && <div className="mt-3"><Note tone="info">{t('আগের আশ্রয়কেন্দ্র বন্ধ হয়েছে। উপরের নতুন আশ্রয়কেন্দ্রে নিয়ে যান।', 'The first shelter has closed. Take them to the new one above.')}</Note></div>}
        {job.note === 'no_shelter' && <div className="mt-3"><Note tone="bad">{t('আশ্রয়কেন্দ্র বন্ধ হয়েছে, আর কোথাও জায়গা নেই। কোথায় নেবেন, কন্ট্রোল রুমে ফোন করে জেনে নিন।', 'The shelter has closed and no other one has room. Call the control room and ask where to go.')}</Note></div>}
      </section>
      <div className="relative h-[42vh] overflow-hidden rounded border border-line"><FeniMap free pins={pins} lines={lines} focus={focus} className="h-full" onPick={block === 'tap' ? send : undefined} />{block === 'tap' && <p className="absolute inset-x-3 top-3 z-[600] rounded bg-white p-3 shadow-2 font-bold" role="status">{t('যেখানে পথ বন্ধ, সেখানে চাপ দিন', 'Tap where the way is blocked')}</p>}</div>
      <div className="grid gap-3">
        {job.status === 'approved' && !job.accepted_at && (nope
          ? <div className="card p-4"><p className="mb-2 font-bold">{t('কেন যেতে পারছেন না?', 'Why can you not go?')}</p><div className="grid gap-2">{(Object.keys(DECLINE) as DeclineReason[]).map((k) => <button key={k} className="btn" onClick={() => { setNope(false); act({ type: 'decline', assignment_id: job.id, reason: k }) }}>{say(DECLINE[k])}</button>)}<button className="min-h-11 font-semibold underline" onClick={() => setNope(false)}>{t('ফিরে যান', 'Go back')}</button></div></div>
          : <><button className="btn btn-main !min-h-[64px] text-[19px] font-bold" onClick={() => act({ type: 'accept', assignment_id: job.id })}><Icon name="check" size={28} />{t('কাজটি নিলাম', 'We accept')}</button><button className="btn !min-h-[54px] text-[17px]" onClick={() => setNope(true)}>{t('যেতে পারব না', 'We cannot go')}</button></>)}
        {job.status === 'approved' && job.accepted_at && <button className="btn btn-main !min-h-[64px] text-[19px] font-bold" onClick={() => act({ type: 'progress', assignment_id: job.id, status: 'on_way' })}><Icon name="arrow" size={28} />{t('রওনা দিলাম', 'We are leaving')}</button>}
        {(job.status === 'on_way' || job.status === 'blocked') && <button className="btn btn-main !min-h-[64px] text-[19px] font-bold" onClick={() => act({ type: 'progress', assignment_id: job.id, status: 'arrived' })}><Icon name="pin" size={28} />{t('পৌঁছে গেছি', 'We have arrived')}</button>}
        {job.status === 'arrived' && <div className="card p-4"><Stepper label={t('কতজনকে তুলেছেন?', 'How many are on board?')} icon="people" value={rescued} onChange={setCount} /><button className="btn btn-main mt-3 !min-h-[64px] w-full text-[19px] font-bold" onClick={() => { act({ type: 'progress', assignment_id: job.id, status: 'done', people_rescued: rescued }); setCount(null) }}><Icon name="check" size={28} />{sh ? t('নিরাপদে পৌঁছে দিয়েছি', 'They are safe at the shelter') : t('উদ্ধার শেষ', 'Rescue complete')}</button>{rescued === 0 && <p className="mt-2 text-[15px]">{t('শূন্য মানে ওখানে কাউকে পাননি।', 'Zero means nobody was there.')}</p>}</div>}
        {job.status !== 'arrived' && (block === 'ask' || block === 'gps' ? <div className="card border-sos p-4"><p className="mb-2 font-bold">{t('কোথায় পথ বন্ধ?', 'Where is the way blocked?')}</p><div className="grid gap-2 sm:grid-cols-2"><button className="btn" disabled={block === 'gps'} onClick={async () => { setBlock('gps'); try { const p = await askGps(9000); send({ lat: p.lat, lng: p.lng }) } catch { setBlock('tap') } }}><Icon name="pin" />{block === 'gps' ? t('খোঁজা হচ্ছে…', 'Finding you…') : t('আমি যেখানে আছি', 'Where I am now')}</button><button className="btn" onClick={() => setBlock('tap')}><Icon name="map" />{t('ম্যাপে দেখাই', 'Show on the map')}</button></div></div>
          : <button className="btn btn-red !min-h-[54px] text-[17px]" onClick={() => setBlock('ask')}><Icon name="block" />{t('পথ বন্ধ', 'The way is blocked')}</button>)}
        {i.lat != null && job.status !== 'arrived' && <button className="btn !min-h-[54px] text-[17px]" onClick={() => { try { sessionStorage.setItem('rq-go', JSON.stringify({ id: `case:${i.id}`, lat: i.lat, lng: i.lng, name: `${placeName(i, lang)}, ${i.code}`, icon: DANGER_ICON[i.danger], tone: '#d93636' })) } catch { /* private mode */ } location.assign(`/navigate?go=1${i.mode === 'drill' ? '&mode=drill' : ''}`) }}><Icon name="compass" />{t('রাস্তার নির্দেশনা', 'Road directions')}</button>}
        {phones.map((p) => <Call key={p} to={p} mode={i.mode} className="btn !min-h-[54px] text-[17px]" />)}
      </div>
      {reports.some((r) => r.photo_path) && <section className="card p-4"><h2 className="mb-1 text-[17px] font-bold">{t('ছবি', 'Photo')}</h2><div className="flex flex-wrap gap-x-2">{reports.filter((r) => r.photo_path).slice(0, 4).map((r) => <ReportPhoto key={r.id} id={r.id} />)}</div></section>}
      {reports.some((r) => r.raw_text) && <section className="card p-4"><h2 className="mb-1 text-[17px] font-bold">{t('তারা যা লিখেছেন', 'What they wrote')}</h2>{reports.filter((r) => r.raw_text).slice(0, 4).map((r) => <p key={r.id} className="border-t border-line py-2">“{r.raw_text}” <span className="text-soft">{ago(r.created_at, now ? Date.parse(now) : undefined)}</span></p>)}</section>}
    </div>
  )
}
