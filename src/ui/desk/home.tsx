'use client'
import Link from 'next/link'
import { useMemo } from 'react'
import { band, BAND_LABEL, DANGER_LABEL } from '@/core/score'
import { stats } from '@/core/stats'
import { KIND_LABEL, stockCheck } from '@/core/supplies'
import { freePlaces } from '@/core/allocate'
import { useAgo, useLang } from '@/lib/lang'
import type { People } from '@/lib/people'
import { hop } from '@/lib/tab'
import { DANGER_ICON, Icon } from '../icons'
import { Panel, Row, Tag } from '../kit'
import { incidentPin, roundPin, squarePin } from '../pins'
import { LiteMap, zoneOf } from '../places'
import type { Mark, Zone } from '../places/lite'
import { useDesk } from './desk'
import { placeName, TEAM_ICON } from './incidents'
import { Page } from './people'

/** The first page of the control room. Every number is counted from the records of this moment. */
export function Dashboard({ all, open }: { all: People; open: (id: string) => void }) {
  const { world, now, mode, who } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), s = useMemo(() => stats(world), [world]), clock = Date.parse(now), admin = who.role === 'admin'
  const live = useMemo(() => world.incidents.filter((i) => i.status === 'open' || i.status === 'assigned').sort((a, b) => b.priority_raw - a.priority_raw), [world.incidents]), waiting = live.filter((i) => i.status === 'open')
  const helpers = world.teams.filter((x) => x.person), marks = (world.flood_marks ?? []).filter((f) => !f.ended_at), wet = marks.filter((f) => f.verified), short = stockCheck(world).filter((x) => x.short > 0), room = world.shelters.filter((x) => x.status === 'open')
  const ask = all.people?.filter((p) => p.approval === 'pending') ?? [], inbox = world.reports.filter((r) => r.status === 'review' || r.status === 'person').length + world.sms_messages.filter((x) => x.status === 'person').length
  const go = (tab: string) => (e: React.MouseEvent) => hop(e, `/control?tab=${tab}`), to = (tab: string) => `/control?tab=${tab}${mode === 'drill' ? '&mode=drill' : ''}`
  const more = (tab: string, l = t('সব দেখুন', 'See all')) => <Link href={to(tab)} onClick={go(tab)} className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{l}</Link>
  const pins = useMemo<Mark[]>(() => [
    ...live.filter((i) => i.lat != null).map((i): Mark => { const c = band(i) === 'critical'; return { id: i.id, lat: i.lat!, lng: i.lng!, z: c ? 900 : 700, label: `${i.code} ${placeName(i, lang)}`, html: incidentPin(DANGER_ICON[i.danger], n(i.people), c ? '#d93636' : '#855200', false, i.verify !== 'confirmed'), onClick: () => open(i.id) } }),
    ...world.teams.filter((x) => x.status !== 'offline').map((x): Mark => ({ id: x.id, lat: x.lat, lng: x.lng, z: 500, label: x.name, html: roundPin(TEAM_ICON[x.kind], x.status === 'busy' ? '#855200' : '#25865a', x.status === 'busy') })),
    ...room.map((x): Mark => ({ id: x.id, lat: x.lat, lng: x.lng, label: x.name, html: squarePin('shelter', '#014c2b') })),
  ], [live, world.teams, world.shelters, lang, n]) // eslint-disable-line react-hooks/exhaustive-deps
  const zones = useMemo<Zone[]>(() => marks.map((f) => ({ id: f.id, lat: f.lat, lng: f.lng, r: f.radius_m, ...zoneOf(f), dash: !f.verified, label: f.name })), [world.flood_marks]) // eslint-disable-line react-hooks/exhaustive-deps
  const fit = useMemo<[number, number][] | null>(() => { const p = [...live.filter((i) => i.lat != null).map((i): [number, number] => [i.lat!, i.lng!]), ...marks.map((f): [number, number] => [f.lat, f.lng])]; return p.length ? p : null }, [live.length, marks.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const tiles: [string, string, string, string, boolean?][] = [
    ['sos', 'alert', t('দলের অপেক্ষায় SOS', 'SOS waiting for a team'), n(s.pending), s.pending > 0], ['incidents', 'boat', t('উদ্ধার চলছে', 'Rescues going on'), n(s.active)], ['sos', 'check', t('উদ্ধার শেষ', 'Resolved'), n(s.resolved)], ['assets', 'truck', t('খালি দল', 'Teams free'), n(s.teams.free)],
    ...(admin ? [['users', 'user', t('নিবন্ধিত ব্যবহারকারী', 'Registered users'), all.people ? n(all.people.length) : '…'], ['volunteers', 'shield', t('অনুমোদিত স্বেচ্ছাসেবী', 'Approved volunteers'), all.people ? n(all.people.filter((p) => p.approval === 'approved').length) : '…']] as [string, string, string, string][] : []),
    [admin ? 'volunteers' : 'map', 'people', t('এখন কাজে নামতে পারবেন', 'Volunteers available now'), n(helpers.filter((x) => x.status === 'free').length)], ['flood', 'drop', t('যাচাই করা প্লাবিত এলাকা', 'Verified flooded areas'), n(wet.length), wet.length > 0],
  ]
  return (
    <Page title={t('ড্যাশবোর্ড', 'Dashboard')} note={mode === 'drill' ? t('মহড়ার তথ্য। এখানকার কোনো ঘটনা আসল নয়।', 'Drill data. No case here is real.') : t('আসল তথ্য, নিজে থেকেই বদলায়।', 'Live data, updated by itself.')}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(([tab, icon, l, v, hot]) => <li key={l}><Link href={to(tab)} onClick={go(tab)} className={`card press flex h-full items-start gap-3 p-4 ${hot ? '!border-sos' : ''}`}><span className="min-w-0 flex-1"><b className={`tnum block text-[30px] leading-none font-bold ${hot ? 'text-sosdark' : 'text-deep'}`}>{v}</b><span className="mt-1.5 block text-[15px] leading-snug">{l}</span></span><Icon name={icon} size={22} className={hot ? 'text-sos' : 'text-soft'} /></Link></li>)}</ul>
      {(ask.length > 0 || all.resets.length > 0 || inbox > 0 || s.notYetAccepted > 0) && <div className="card rows mt-4">
        {inbox > 0 && <Row icon="sms" title={t(`${n(inbox)}টি খবর একজন মানুষের দেখা দরকার`, `${inbox} reports need a person to look at them`)} href={to('inbox')} />}
        {s.notYetAccepted > 0 && <Row icon="clock" tone="text-warndark" title={t(`${n(s.notYetAccepted)}টি দল এখনো কাজ নেয়নি`, `${s.notYetAccepted} teams have not accepted yet`)} href={to('incidents')} />}
        {ask.length > 0 && <Row icon="shield" tone="text-warndark" title={t(`${n(ask.length)} জন স্বেচ্ছাসেবী হতে চান`, `${ask.length} people ask to be volunteers`)} text={ask.slice(0, 3).map((p) => p.name).join(', ')} href={to('volunteers')} />}
        {all.resets.length > 0 && <Row icon="key" title={t(`${n(all.resets.length)} জন পাসওয়ার্ড ভুলে গেছেন`, `${all.resets.length} people forgot the password`)} href={to('users')} />}
      </div>}
      <div className="mt-4 grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title={t('ঘটনা, দল ও প্লাবিত এলাকা', 'Cases, teams and flooded areas')} action={more('map', t('বড় ম্যাপ', 'Full map'))}>
          <LiteMap page label={t('ঘটনার ম্যাপ', 'Map of cases')} className="h-[340px] border-y border-line lg:h-[430px]" marks={pins} zones={zones} fit={fit} focus={fit ? null : { lat: 23.75, lng: 90.35, zoom: 6.5 }} />
          <p className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2.5 text-[14px] text-soft"><span>{t('ফাঁকা ঘর: এখনো নিশ্চিত নয়', 'Hollow: not confirmed yet')}</span><span>{t('গোল: দল বা স্বেচ্ছাসেবী', 'Circle: team or volunteer')}</span><span>{t('লাল এলাকা: যাচাই করা বন্যা', 'Red area: verified flood')}</span></p>
        </Panel>
        <Panel title={t('সবচেয়ে জরুরি', 'Most urgent')} action={more('incidents')}>
          {waiting.length ? <ul className="rows border-t border-line">{waiting.slice(0, 6).map((i) => { const b = band(i); return <li key={i.id}><button type="button" className="press flex min-h-[62px] w-full items-center gap-3 px-4 py-2 text-left" onClick={() => open(i.id)}><Icon name={DANGER_ICON[i.danger]} size={23} className={b === 'critical' ? 'text-sos' : 'text-deep'} /><span className="min-w-0 flex-1 leading-snug"><b className="block truncate font-semibold">{placeName(i, lang)}</b><span className="block text-[14.5px] text-soft">{say(DANGER_LABEL[i.danger])} · {t(`${n(i.people)} জন`, `${i.people} people`)} · {ago(i.first_report_at, clock)}</span></span><Tag tone={b === 'critical' ? 'red' : b === 'high' ? 'amber' : 'grey'}>{say(BAND_LABEL[b])}</Tag></button></li> })}</ul> : <p className="border-t border-line px-4 py-5 text-soft">{t('এখন কোনো SOS দলের অপেক্ষায় নেই।', 'No SOS is waiting for a team now.')}</p>}
        </Panel>
        <Panel title={t('উদ্ধার চলছে', 'Rescues going on')} action={more('incidents')}>
          {s.active ? <ul className="rows border-t border-line">{live.filter((i) => i.status === 'assigned').slice(0, 6).map((i) => { const a = world.assignments.find((x) => x.incident_id === i.id && !['done', 'cancelled'].includes(x.status)), team = world.teams.find((x) => x.id === a?.team_id); return <li key={i.id}><button type="button" className="press flex min-h-[62px] w-full items-center gap-3 px-4 py-2 text-left" onClick={() => open(i.id)}><Icon name={team ? TEAM_ICON[team.kind] : 'boat'} size={23} className="text-deep" /><span className="min-w-0 flex-1 leading-snug"><b className="block truncate font-semibold">{team?.name ?? '…'}</b><span className="block text-[14.5px] text-soft">{placeName(i, lang)} · {n(i.code)}</span></span><Tag tone={a?.status === 'approved' && !a.accepted_at ? 'amber' : 'green'}>{a?.status === 'arrived' ? t('পৌঁছেছে', 'Arrived') : a?.status === 'on_way' ? t('পথে', 'On the way') : a?.status === 'blocked' ? t('পথ বন্ধ', 'Blocked') : a?.accepted_at ? t('কাজ নিয়েছে', 'Accepted') : t('উত্তর আসেনি', 'No answer yet')}</Tag></button></li> })}</ul> : <p className="border-t border-line px-4 py-5 text-soft">{t('এখন কোনো উদ্ধার চলছে না।', 'No rescue is going on now.')}</p>}
        </Panel>
        <Panel title={t('সম্পদ', 'Resources')} action={more('assets')}>
          <div className="rows border-t border-line">
            <Row icon="shelter" title={t(`${n(room.length)}টি খোলা আশ্রয়কেন্দ্র`, `${room.length} open shelters`)} text={t(`${n(room.reduce((x, y) => x + freePlaces(y), 0))} জনের জায়গা খালি`, `Room for ${room.reduce((x, y) => x + freePlaces(y), 0)} people`)} href={to('assets')} />
            <Row icon="kit" tone={short.length ? 'text-sos' : 'text-deep'} title={short.length ? t(`${n(short.length)} রকম জিনিস কম আছে`, `${short.length} kinds of supplies are short`) : t('ত্রাণে এখন ঘাটতি নেই', 'No supply is short now')} text={short.map((x) => say(KIND_LABEL[x.kind])).join(', ') || t('খোলা ঘটনা আর আশ্রয়কেন্দ্রের হিসাবে', 'Counted for open cases and shelters')} href={to('assets')} />
            <Row icon="hospital" title={t('হাসপাতাল, ফায়ার সার্ভিস, পুলিশ', 'Hospitals, fire service, police')} text={t('সারা দেশের তালিকা', 'List of the whole country')} href={to('services')} />
          </div>
        </Panel>
      </div>
    </Page>
  )
}
