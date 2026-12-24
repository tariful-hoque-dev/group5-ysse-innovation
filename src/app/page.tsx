'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { alertsFor, floodState, PHASES, showPhone, sosPhase, sosState } from '@/core/citizen'
import { useArea } from '@/lib/area'
import { sosId } from '@/core/id'
import { landing, KIND_LABEL, type Account } from '@/core/account'
import { district } from '@/core/districts'
import { findServices, SERVICE_LABEL, serviceName } from '@/core/services'
import { NUMBERS } from '@/data/numbers'
import { useAccount } from '@/lib/account'
import { useNear } from '@/lib/near'
import { useNews } from '@/lib/news'
import { useServices } from '@/lib/services'
import { NewsRow } from '@/ui/flood'
import { useFar } from '@/lib/far'
import { Welcome } from '@/ui/welcome'
import { useFacts, useMine } from '@/lib/citizen'
import { nearest, useHere } from '@/lib/here'
import { useAgo, useLang } from '@/lib/lang'
import { kvGet, myHome, type LastSay, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { ForecastCard } from '@/ui/forecast'
import { Icon } from '@/ui/icons'
import { KeptLine } from '@/ui/offline'
import { DrillBar, Logo, Note, Panel, Row, Shell, Tag, useOnline } from '@/ui/kit'

type Spot = 'hospital' | 'fire' | 'police' | 'shelter'
/**
 * The first screen. Somebody new sees what ResQNet is and the way in. Whoever has an account, a registered family, or said "without an account" before comes to the home page at once.
 * All of it is decided on the phone, so it also works with no internet.
 */
export default function Start() {
  const me = useAccount(), [mode, ready] = useMode(), [guest, setGuest] = useState<boolean | null>(null), role = me?.role, { t } = useLang()
  useEffect(() => { void (async () => { let g = false; try { g = localStorage.getItem('rq-guest') === '1' } catch { /* private mode */ } if (!g) g = !!(await myHome('live').catch(() => null)); setGuest(g) })() }, [])
  const work = mode === 'live' && role && role !== 'citizen' ? landing(role) : null
  useEffect(() => { if (ready && work) location.replace(work) }, [ready, work])
  if (ready && (mode === 'drill' || (guest && me !== undefined && !work) || role === 'citizen')) return <Dash me={me ?? null} />
  if (ready && guest === false && me === null) return <Welcome onGuest={() => { try { localStorage.setItem('rq-guest', '1') } catch { /* private mode */ } setGuest(true); scrollTo({ top: 0 }) }} />
  // Seen for a moment only, or for as long as a slow phone needs. The way to an SOS is there from the first second.
  return <div className="grid min-h-dvh place-items-center bg-white p-6"><div className="flex w-full max-w-[340px] flex-col items-center gap-8"><Logo h={92} /><Link href="/sos" className="btn btn-sos min-h-[60px] w-full text-[18px] font-bold"><Icon name="alert" size={24} />{t('সাহায্য চাই, SOS পাঠান', 'Get help, send an SOS')}</Link></div></div>
}
function Dash({ me }: { me: Account | null }) {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : ''
  const [home, setHome] = useState<MyHome | null | undefined>(), [last, setLast] = useState<LastSay | null>(null), [tab, setTab] = useState<Spot>('hospital')
  useEffect(() => { if (ready) { void myHome(mode).then((h) => setHome(h ?? null)); void kvGet<LastSay>(`last:${mode}`).then((x) => setLast(x ?? null)) } }, [mode, ready])
  // The map is fetched quietly once the page has settled, so it opens at once when it is pressed.
  useEffect(() => { const k = setTimeout(() => void import('@/ui/map').catch(() => {}), 1200); return () => clearTimeout(k) }, [])
  const online = useOnline(), far = useFar(), near = useNear(mode, ready), news = useNews(ready), { list: all, fail } = useServices(), { data, at, loading } = useFacts(mode, ready), { list, seen } = useMine(), { here, state, why, ask } = useHere(home)
  const active = list?.find((o) => o.report.mode === mode && !o.cancelled_at && !['done', 'closed'].includes(sosState(!!o.received_at, seen[o.id])))
  const where = useArea(here), u = where.area, flood = useMemo(() => floodState(data?.water_levels ?? [], at ? Date.parse(at) : 0), [data, at])
  const F: Record<typeof flood.state, { title: string }> = {
    danger: { title: t('নদীর পানি বিপদসীমা পার হয়েছে', 'The river is above the danger level') },
    watch: { title: t('নদীর পানি বিপদসীমার কাছে', 'The river is close to the danger level') },
    normal: { title: t('নদীর পানি বিপদসীমার নিচে', 'The river is below the danger level') },
    unknown: { title: t('গত ১২ ঘণ্টায় নদীর কোনো মাপ দেওয়া হয়নি', 'No river reading was entered in the last 12 hours') },
  }
  const f = F[flood.state], from = here ?? (me?.lat != null && me.lng != null ? { lat: me.lat, lng: me.lng } : null)
  const open = tab === 'shelter' ? nearest(data?.shelters ?? [], from).slice(0, 2).map((p) => ({ id: p.id, m: p.m, icon: 'shelter', title: p.name, text: t(`এখন খোলা, ${n(p.free)} জনের জায়গা খালি`, `Open now, room for ${p.free} people`) })) : []
  const places = [...open, ...(all && from ? findServices(all, { kinds: tab === 'shelter' ? ['shelter', 'cyclone'] : [tab], from, max: 4 - open.length }) : []).map((s) => ({ id: s.id, m: s.m, icon: SERVICE_LABEL[s.kind].icon, title: serviceName(s, lang === 'bn'), text: `${say(SERVICE_LABEL[s.kind])}, ${lang === 'bn' ? district(s.district)?.bn : district(s.district)?.en}` }))]
  const floods = (data?.floods ?? []).filter((x) => x.verified), people = useMemo(() => nearest(near.list, here).slice(0, 3), [near.list, here])
  const quick = [['/navigate', 'compass', t('নিরাপদ পথ', 'Way to safety')], ['/my', 'list', t('আমার SOS', 'My SOS')], ['/check', 'shield', t('আমরা নিরাপদ', 'We are safe')], ['/carry', 'qr', t('QR দিয়ে দিন', 'Give by QR')]] as const
  return (
    <Shell wide>
      {mode === 'drill' && <DrillBar text={t('এটি মহড়া। এখানকার আশ্রয়কেন্দ্র, রাস্তা আর নদীর মাপ বানানো।', 'This is a Drill. The shelters, roads and river levels here are made up.')} />}
      {alertsFor(data?.alerts, u?.id ?? home?.union_id, at ? Date.parse(at) : 0).slice(0, 3).map((a) => (
        <section key={a.id} role={a.level === 'danger' ? 'alert' : 'status'} className={`mb-4 flex items-start gap-3 rounded border p-4 ${a.level === 'danger' ? 'border-sos bg-blush' : a.level === 'watch' ? 'border-[#e0b15d] bg-sand' : 'border-line bg-white'}`}>
          <Icon name={a.level === 'info' ? 'info' : 'alert'} size={24} className={`mt-0.5 ${a.level === 'danger' ? 'text-sos' : a.level === 'watch' ? 'text-warndark' : 'text-deep'}`} />
          <div className="min-w-0 flex-1"><p className="leading-snug font-semibold break-words">{t(a.bn, a.en ?? a.bn)}</p><p className="mt-1 text-[14.5px] text-soft">{t('কন্ট্রোল রুম', 'Control room')} · {ago(a.created_at)}{a.source && ` · ${t('সূত্র', 'Source')}: ${a.source}`}</p></div>
        </section>))}
      {me && <div className="mb-3 flex items-center gap-3"><div className="min-w-0 flex-1 leading-snug"><p className="text-[21px] font-bold break-words">{t(`স্বাগতম, ${me.name}`, `Welcome, ${me.name}`)}</p><p className="tnum text-[15px] text-soft">{[me.phone && n(showPhone(me.phone)), me.place || (me.district && (lang === 'bn' ? district(me.district)?.bn : district(me.district)?.en))].filter(Boolean).join(' · ')}</p></div><Link href="/profile" className="btn btn-small shrink-0"><Icon name="user" size={18} />{t('প্রোফাইল', 'Profile')}</Link></div>}
      {me?.approval && me.approval !== 'approved' && <div className="mb-4"><Note tone={me.approval === 'pending' ? 'info' : 'bad'}>{me.approval === 'pending' ? t('স্বেচ্ছাসেবীর আবেদন যাচাই হচ্ছে। একজন অ্যাডমিন আপনার নম্বরে ফোন করবেন। অনুমোদনের পর এখানেই কাজের পাতা খুলবে।', 'Your request to volunteer is being checked. An admin will call your number. After the approval your work page opens here.') : t('স্বেচ্ছাসেবীর কাজ এখন বন্ধ। কন্ট্রোল রুমে কথা বলুন।', 'Volunteer work is not open for you now. Talk to the control room.')}</Note></div>}
      {/* One order on a phone. On a wide screen the cards stand in rows, and both cards of a row end on the same line. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:grid-rows-[auto_auto_auto_auto_auto_1fr] lg:gap-5">
          <button className="press flex min-h-11 w-full items-center gap-2 rounded text-left lg:col-span-2 lg:row-start-1 lg:w-fit" onClick={() => void ask()}>
            <Icon name="pin" size={22} className="text-deep" />
            <span className="min-w-0 flex-1 truncate text-[16px]">{state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : u ? <><b className="font-semibold">{lang === 'bn' ? u.bn : u.en}</b><span className="text-soft">{!u.wide && `, ${lang === 'bn' ? u.upazila_bn : u.upazila}`}{here?.from === 'home' ? ` · ${t('নিবন্ধিত বাড়ি', 'registered home')}` : ''}</span></> : here ? (where.out ? t('আপনি বাংলাদেশের বাইরে আছেন', 'You are outside Bangladesh') : t('আপনার জায়গা পাওয়া গেছে', 'Your location is found')) : state === 'fail' ? (why === 'denied' ? t('লোকেশনের অনুমতি নেই, আবার চাপুন', 'Location is not allowed, press again') : t('GPS পাওয়া যায়নি, আবার চাপুন', 'GPS did not work, press again')) : t('আপনার জায়গা দেখাতে চাপুন', 'Press to show where you are')}</span>
            <Icon name="gps" size={20} className="mr-1 text-soft" />
          </button>
          <section className="card flex flex-col justify-center p-4 md:p-5 lg:col-start-1 lg:row-start-2" aria-labelledby="help">
            {active ? <div key="on">
              <div className="flex items-center gap-3"><h1 id="help" className="flex-1 text-[19px] font-bold">{t('আপনার SOS চলছে', 'Your SOS is active')}</h1><Tag tone={active.received_at ? 'green' : 'amber'}>{say(PHASES[sosPhase({ received: !!active.received_at, online }, seen[active.id])])}</Tag></div>
              <p className="tnum mt-1 text-soft">{sosId(active.id)} · {ago(active.saved_at)}</p>
              <Link href="/my" className="btn btn-main mt-4 w-full">{t('অবস্থা দেখুন', 'See the status')}</Link>
            </div> : <div key="off">
              <h1 id="help" className="text-[20px] font-bold">{t('বন্যায় আটকে গেছেন?', 'Trapped by the flood?')}</h1>
              <p className="mt-0.5 text-soft">{t('SOS পাঠান। ইন্টারনেট না থাকলেও এই ফোনে জমা থাকবে।', 'Send an SOS. With no internet it stays saved on this phone.')}</p>
              <Link href={`/sos${q}`} className="btn btn-sos mt-4 min-h-[60px] w-full text-[19px] font-bold"><Icon name="alert" size={25} />{t('সাহায্য চাই, SOS পাঠান', 'Get help, send an SOS')}</Link>
            </div>}
            <a href="tel:999" className="btn mt-3 w-full"><Icon name="phone" size={20} />{t('জাতীয় জরুরি সেবা ৯৯৯', 'National emergency 999')}</a>
            <KeptLine />
          </section>
          <nav aria-label={t('দ্রুত কাজ', 'Quick actions')} className="card grid grid-cols-4 overflow-hidden lg:col-span-2 lg:row-start-3">
            {quick.map(([h, icon, l]) => <Link key={h} href={h + q} className="press flex min-h-[86px] flex-col items-center gap-1.5 px-1 pt-3.5 pb-2 text-center text-[13.5px] leading-tight font-medium lg:min-h-[64px] lg:flex-row lg:justify-center lg:gap-3 lg:border-l lg:border-line lg:py-2 lg:text-[16px] lg:first:border-l-0"><Icon name={icon} size={26} className="text-deep" />{l}</Link>)}
          </nav>
          <Panel className="lg:col-start-2 lg:row-start-4" title={t('পরিবারের নিরাপত্তা', 'Family safety')}>
            {/* Waiting boxes have the height of what comes after them, so nothing jumps under the finger. */}
            {home === undefined ? <div className="flex h-[84px] items-center border-t border-line px-4"><div className="bone h-10 w-full" /></div> : home ? (
              <div className="rows border-t border-line"><Row icon="family" title={home.name || t('আমার পরিবার', 'My family')} text={<span className="tnum">{home.code} · {t(`${n(home.people)} জন`, `${home.people} people`)}</span>} href={`/family${q}`} end={last ? <Tag tone={last.answer === 'safe' ? 'green' : last.answer === 'help' ? 'red' : 'amber'}>{last.answer === 'safe' ? t('নিরাপদ', 'Safe') : last.answer === 'help' ? t('সাহায্য চেয়েছেন', 'Asked for help') : t('পানি বাড়ছে', 'Water rising')}</Tag> : <Tag>{t('জানানো হয়নি', 'No answer yet')}</Tag>} />
                {last && <p className="px-4 py-2 text-[14.5px] text-soft">{t('শেষ জানিয়েছেন', 'Last answer')} {ago(last.at)}</p>}</div>
            ) : <div className="rows border-t border-line"><Row icon="family" title={t('পরিবার নিবন্ধন করুন', 'Register your family')} text={t('তখন SOS দিলে বাড়ির তথ্য নিজেই সাথে যাবে', 'Then an SOS takes your home details with it')} href={`/register${q}`} /></div>}
          </Panel>
          <Panel className="lg:col-start-2 lg:row-start-2" title={t('বন্যার অবস্থা', 'Flood status')} action={<Link href={`/floods${q}`} className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{t('সব খবর', 'All news')}</Link>} note={at ? `${t('কন্ট্রোল রুমের তথ্য, আনা হয়েছে', 'From the control room, fetched')} ${ago(at)}` : loading ? t('কন্ট্রোল রুমের তথ্য আনা হচ্ছে', 'Fetching from the control room') : undefined}>
            {loading ? <div className="rows border-t border-line"><div className="flex h-[112px] items-center px-4"><div className="bone h-14 w-full" /></div><div className="flex h-[61px] items-center px-4"><div className="bone h-8 w-full" /></div></div> : !data ? <div className="border-t border-line p-4 text-soft">{t('ইন্টারনেট নেই, আর আগের কোনো তথ্য এই ফোনে নেই।', 'No internet, and no earlier information is on this phone.')}</div> : (
              <div className="rows border-t border-line">
                <div className="flex items-start gap-3 p-4"><Icon name="drop" size={24} className={flood.state === 'danger' ? 'text-sos' : flood.state === 'watch' ? 'text-warndark' : 'text-tide'} /><div className="min-w-0 flex-1"><p className="leading-snug font-semibold">{f.title}</p>
                  {flood.at ? <p className="tnum mt-0.5 text-[14.5px] text-soft">{flood.at.station}: {n(flood.at.level_m.toFixed(2))} {t('মি', 'm')}, {t('বিপদসীমা', 'danger level')} {n(flood.at.danger_m.toFixed(2))} {t('মি', 'm')} · {ago(flood.at.measured_at)}</p>
                    : <a className="-mb-2 inline-flex min-h-11 items-center text-[14.5px] font-medium text-deep underline" href="https://www.ffwc.gov.bd" target="_blank" rel="noreferrer">{t('FFWC-এর পূর্বাভাস দেখুন', 'See the FFWC forecast')}</a>}</div></div>
                {floods.slice(0, 3).map((x) => <Row key={x.id} icon="drop" tone={x.level === 'flooded' ? 'text-sos' : 'text-warndark'} title={x.name} text={`${x.level === 'flooded' ? t('পানিতে ডুবে আছে', 'Under water') : t('পানি বাড়ছে', 'Water rising')} · ${ago(x.marked_at)}`} href={`/floods${q}`} />)}
                {data.road_blocks.slice(0, 3).map((b) => <Row key={b.id} icon="block" tone="text-sosdark" title={b.affects === 'water' ? t('নৌপথ বন্ধ', 'Waterway blocked') : t('রাস্তা বন্ধ', 'Road blocked')} text={`${b.label ? `${b.label} · ` : ''}${ago(b.marked_at)}`} href={`/map${q}`} />)}
                {!data.road_blocks.length && <Row icon="check" tone="text-leaf" title={t('কোনো বন্ধ রাস্তার খবর নেই', 'No closed road is reported')} />}
              </div>)}
          </Panel>
          <Panel className="lg:col-start-1 lg:row-span-2 lg:row-start-4" title={t('কাছের জায়গা', 'Places nearby')} note={here ? undefined : t('জায়গা চালু করলে সবচেয়ে কাছেরটা আগে আসবে', 'Turn on your location to see the closest first')} action={<Link href={`/map${q}`} className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{t('ম্যাপে দেখুন', 'Open map')}</Link>}>
            <div role="tablist" className="seg mx-4 mb-3">{([['hospital', t('হাসপাতাল', 'Hospital')], ['fire', t('ফায়ার', 'Fire')], ['police', t('পুলিশ', 'Police')], ['shelter', t('আশ্রয়', 'Shelter')]] as [Spot, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className="!px-1 text-[15px]" onClick={() => setTab(k)}>{l}</button>)}</div>
            {!from ? <div className="border-t border-line px-4 py-5"><p className="text-soft">{t('সারা দেশের হাসপাতাল, ফায়ার স্টেশন, থানা আর আশ্রয়কেন্দ্র আছে। আপনার জায়গা দিলে কাছেরগুলো এখানে আসবে।', 'Hospitals, fire stations, police stations and shelters of the whole country are here. Share your location to see the closest ones.')}</p><button type="button" className="btn mt-3 w-full" disabled={state === 'busy'} onClick={() => void ask()}><Icon name="gps" size={20} />{state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('আমার জায়গা দিন', 'Use my location')}</button></div>
              : !all && !fail ? <div className="space-y-3 px-4 pb-4"><div className="bone h-10" /><div className="bone h-10" /></div> : places.length ? (
              <div className="rows border-t border-line">{places.map((p) => <Link key={p.id} href={`/navigate?to=${encodeURIComponent(p.id)}${mode === 'drill' ? '&mode=drill' : ''}`} className="press flex min-h-[60px] items-center gap-3 px-4 py-2.5 first:rounded-t last:rounded-b"><Icon name={p.icon} size={23} className="text-deep" /><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium">{p.title}</span><span className="block text-[14.5px] text-soft">{p.text}</span></span><span className="tnum text-[14.5px] text-soft">{far(p.m)}</span><Icon name="arrow" size={18} className="text-soft" /></Link>)}</div>
            ) : <div className="border-t border-line px-4 py-5 text-soft">{t('তালিকা আনা যায়নি। ইন্টারনেট এলে দেখা যাবে।', 'The list could not be fetched. It is shown when there is internet.')}</div>}
          </Panel>
          <Panel className="lg:col-start-2 lg:row-start-5" title={t('কাছের স্বেচ্ছাসেবী', 'Nearby volunteers')} action={<Link href={`/volunteers${q}`} className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{t('সবাইকে দেখুন', 'See all')}</Link>}>
            {near.state === 'ok' && people.length ? <div className="rows border-t border-line">{people.map((p, k) => <Row key={k} icon={p.kind} title={p.name} text={`${say(KIND_LABEL[p.kind])}${p.m != null ? ` · ${t('প্রায়', 'about')} ${far(Math.max(1000, p.m))}` : ''}`} end={<Tag tone={p.status === 'free' ? 'green' : 'amber'}>{p.status === 'free' ? t('খালি', 'Available') : t('কাজে', 'Busy')}</Tag>} />)}</div>
              : <p className="border-t border-line px-4 py-4 text-soft">{near.state === 'ok' ? t('এখন কেউ জায়গা দেখাচ্ছেন না। SOS দিলে কন্ট্রোল রুম তবু জানবে।', 'Nobody is showing a place now. An SOS still reaches the control room.') : near.state === 'login' ? t(`${data ? `এখন ${n(data.helpers ?? 0)} জন কাজে আছেন। ` : ''}কে কোথায়, দেখতে লগইন করুন।`, `${data ? `${data.helpers ?? 0} are on duty now. ` : ''}Log in to see who is where.`) : near.state === 'busy' ? t('দেখা হচ্ছে…', 'Checking…') : t('এখন আনা যাচ্ছে না।', 'Cannot be fetched now.')}</p>}
          </Panel>
          <Panel className="lg:col-span-2" title={t('জরুরি নম্বর', 'Emergency numbers')} action={<Link href="/numbers" className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{t('সব নম্বর', 'All numbers')}</Link>}>
            <ul className="grid grid-cols-1 border-t border-line sm:grid-cols-2 lg:grid-cols-4">{['999', '102', '16263', '1090'].map((no) => NUMBERS.find((x) => x.no === no)!).map((x) => <li key={x.no} className="border-b border-line last:border-b-0 sm:border-r lg:border-b-0"><a href={`tel:${x.no}`} className="press flex h-full min-h-[64px] items-center gap-3 px-4 py-2.5"><Icon name={x.icon} size={23} className={x.no === '999' ? 'text-sos' : 'text-deep'} /><span className="min-w-0 flex-1 leading-snug"><b className="tnum block text-[18px]">{n(x.no)}</b><span className="block text-[14px] text-soft">{t(x.bn, x.en)}</span></span><span className="sr-only">{t('ফোন করুন', 'Call')}</span><Icon name="phone" size={19} className="text-soft" /></a></li>)}</ul>
          </Panel>
          <ForecastCard className="card p-4" />
          <Panel title={t('পত্রিকায় বন্যার খবর', 'Flood news in the papers')} note={t('ResQNet এগুলো যাচাই করেনি', 'Not checked by ResQNet')} action={<Link href={`/floods${q}`} className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{t('আরও', 'More')}</Link>}>
            {news.items.length ? <ul className="rows border-t border-line">{news.items.slice(0, 2).map((x) => <li key={x.id}><NewsRow x={x} /></li>)}</ul> : <p className="border-t border-line px-4 py-4 text-soft">{news.state === 'busy' ? t('দেখা হচ্ছে…', 'Checking…') : news.state === 'away' ? t('পত্রিকার খবর এখন আনা যায়নি।', 'The newspapers could not be reached now.') : t('গত ৭ দিনে বাংলাদেশের বন্যা নিয়ে কোনো শিরোনাম নেই।', 'No headline about a flood in Bangladesh in the last 7 days.')}</p>}
          </Panel>
      </div>
    </Shell>
  )
}
