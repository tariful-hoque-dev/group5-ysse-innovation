'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { alertsFor, floodState, sosState, STATE_LABEL } from '@/core/citizen'
import { useArea } from '@/lib/area'
import { sosId } from '@/core/id'
import { HOSPITALS } from '@/data/hospitals'
import { useFacts, useMine } from '@/lib/citizen'
import { nearest, useHere } from '@/lib/here'
import { useAgo, useLang } from '@/lib/lang'
import { kvGet, myHome, type LastSay, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { ForecastCard } from '@/ui/forecast'
import { Icon } from '@/ui/icons'
import { KeptLine } from '@/ui/offline'
import { DrillBar, Panel, Row, Shell, Tag } from '@/ui/kit'

export default function Home() {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : ''
  const [home, setHome] = useState<MyHome | null | undefined>(), [last, setLast] = useState<LastSay | null>(null), [tab, setTab] = useState<'shelter' | 'hospital'>('hospital')
  useEffect(() => { if (ready) { void myHome(mode).then((h) => setHome(h ?? null)); void kvGet<LastSay>(`last:${mode}`).then((x) => setLast(x ?? null)) } }, [mode, ready])
  // The map is fetched quietly once the page has settled, so it opens at once when it is pressed.
  useEffect(() => { const k = setTimeout(() => void import('@/ui/map').catch(() => {}), 1200); return () => clearTimeout(k) }, [])
  const { data, at, loading } = useFacts(mode, ready), { list, seen } = useMine(), { here, state, why, ask } = useHere(home)
  const active = list?.find((o) => o.report.mode === mode && !['done', 'closed'].includes(sosState(!!o.received_at, seen[o.id])))
  const where = useArea(here), u = where.area, flood = useMemo(() => floodState(data?.water_levels ?? [], at ? Date.parse(at) : 0), [data, at])
  const far = (m: number | null) => (m == null ? '' : m < 1000 ? t(`${n(Math.round(m / 50) * 50)} মি`, `${Math.round(m / 50) * 50} m`) : t(`${n((m / 1000).toFixed(1))} কিমি`, `${(m / 1000).toFixed(1)} km`))
  const F: Record<typeof flood.state, { title: string }> = {
    danger: { title: t('নদীর পানি বিপদসীমা পার হয়েছে', 'The river is above the danger level') },
    watch: { title: t('নদীর পানি বিপদসীমার কাছে', 'The river is close to the danger level') },
    normal: { title: t('নদীর পানি বিপদসীমার নিচে', 'The river is below the danger level') },
    unknown: { title: t('গত ১২ ঘণ্টায় নদীর কোনো মাপ দেওয়া হয়নি', 'No river reading was entered in the last 12 hours') },
  }
  const f = F[flood.state], places = tab === 'shelter' ? nearest(data?.shelters ?? [], here).slice(0, 4) : nearest(HOSPITALS, here).slice(0, 4)
  const quick = [['/check', 'shield', t('আমরা নিরাপদ', 'We are safe')], ['/my', 'list', t('আমার SOS', 'My SOS')], ['/carry', 'qr', t('QR দিয়ে দিন', 'Give by QR')], ['/map', 'shelter', t('আশ্রয়কেন্দ্র', 'Shelters')]] as const
  return (
    <Shell wide>
      {mode === 'drill' && <DrillBar text={t('এটি মহড়া। এখানকার আশ্রয়কেন্দ্র, রাস্তা আর নদীর মাপ বানানো।', 'This is a Drill. The shelters, roads and river levels here are made up.')} />}
      {alertsFor(data?.alerts, u?.id ?? home?.union_id, at ? Date.parse(at) : 0).slice(0, 3).map((a) => (
        <section key={a.id} role={a.level === 'danger' ? 'alert' : 'status'} className={`mb-4 flex items-start gap-3 rounded border p-4 ${a.level === 'danger' ? 'border-sos bg-blush' : a.level === 'watch' ? 'border-[#e0b15d] bg-sand' : 'border-line bg-white'}`}>
          <Icon name={a.level === 'info' ? 'info' : 'alert'} size={24} className={`mt-0.5 ${a.level === 'danger' ? 'text-sos' : a.level === 'watch' ? 'text-warndark' : 'text-deep'}`} />
          <div className="min-w-0 flex-1"><p className="leading-snug font-semibold break-words">{t(a.bn, a.en ?? a.bn)}</p><p className="mt-1 text-[14.5px] text-soft">{t('কন্ট্রোল রুম', 'Control room')} · {ago(a.created_at)}{a.source && ` · ${t('সূত্র', 'Source')}: ${a.source}`}</p></div>
        </section>))}
      {/* One order on a phone. On a wide screen the cards stand in rows, and both cards of a row end on the same line. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:grid-rows-[auto_auto_auto_auto_1fr] lg:gap-5">
          <button className="press flex min-h-11 w-full items-center gap-2 rounded text-left lg:col-span-2 lg:row-start-1 lg:w-fit" onClick={() => void ask()}>
            <Icon name="pin" size={22} className="text-deep" />
            <span className="min-w-0 flex-1 truncate text-[16px]">{state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : u ? <><b className="font-semibold">{lang === 'bn' ? u.bn : u.en}</b><span className="text-soft">{!u.wide && `, ${lang === 'bn' ? u.upazila_bn : u.upazila}`}{here?.from === 'home' ? ` · ${t('নিবন্ধিত বাড়ি', 'registered home')}` : ''}</span></> : here ? (where.out ? t('আপনি বাংলাদেশের বাইরে আছেন', 'You are outside Bangladesh') : t('আপনার জায়গা পাওয়া গেছে', 'Your location is found')) : state === 'fail' ? (why === 'denied' ? t('লোকেশনের অনুমতি নেই, আবার চাপুন', 'Location is not allowed, press again') : t('GPS পাওয়া যায়নি, আবার চাপুন', 'GPS did not work, press again')) : t('আপনার জায়গা দেখাতে চাপুন', 'Press to show where you are')}</span>
            <Icon name="gps" size={20} className="mr-1 text-soft" />
          </button>
          <section className="card flex flex-col justify-center p-4 md:p-5 lg:col-start-1 lg:row-start-2" aria-labelledby="help">
            {active ? <div key="on">
              <div className="flex items-center gap-3"><h1 id="help" className="flex-1 text-[19px] font-bold">{t('আপনার SOS চলছে', 'Your SOS is active')}</h1><Tag tone={sosState(!!active.received_at, seen[active.id]) === 'saved' ? 'amber' : 'green'}>{say(STATE_LABEL[sosState(!!active.received_at, seen[active.id])])}</Tag></div>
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
          <Panel className="lg:col-start-2 lg:row-start-2" title={t('বন্যার অবস্থা', 'Flood status')} note={at ? `${t('কন্ট্রোল রুমের তথ্য, আনা হয়েছে', 'From the control room, fetched')} ${ago(at)}` : loading ? t('কন্ট্রোল রুমের তথ্য আনা হচ্ছে', 'Fetching from the control room') : undefined}>
            {loading ? <div className="rows border-t border-line"><div className="flex h-[112px] items-center px-4"><div className="bone h-14 w-full" /></div><div className="flex h-[61px] items-center px-4"><div className="bone h-8 w-full" /></div></div> : !data ? <div className="border-t border-line p-4 text-soft">{t('ইন্টারনেট নেই, আর আগের কোনো তথ্য এই ফোনে নেই।', 'No internet, and no earlier information is on this phone.')}</div> : (
              <div className="rows border-t border-line">
                <div className="flex items-start gap-3 p-4"><Icon name="drop" size={24} className={flood.state === 'danger' ? 'text-sos' : flood.state === 'watch' ? 'text-warndark' : 'text-tide'} /><div className="min-w-0 flex-1"><p className="leading-snug font-semibold">{f.title}</p>
                  {flood.at ? <p className="tnum mt-0.5 text-[14.5px] text-soft">{flood.at.station}: {n(flood.at.level_m.toFixed(2))} {t('মি', 'm')}, {t('বিপদসীমা', 'danger level')} {n(flood.at.danger_m.toFixed(2))} {t('মি', 'm')} · {ago(flood.at.measured_at)}</p>
                    : <a className="-mb-2 inline-flex min-h-11 items-center text-[14.5px] font-medium text-deep underline" href="https://www.ffwc.gov.bd" target="_blank" rel="noreferrer">{t('FFWC-এর পূর্বাভাস দেখুন', 'See the FFWC forecast')}</a>}</div></div>
                {data.road_blocks.slice(0, 3).map((b) => <Row key={b.id} icon="block" tone="text-sosdark" title={b.affects === 'water' ? t('নৌপথ বন্ধ', 'Waterway blocked') : t('রাস্তা বন্ধ', 'Road blocked')} text={`${b.label ? `${b.label} · ` : ''}${ago(b.marked_at)}`} href={`/map${q}`} />)}
                {!data.road_blocks.length && <Row icon="check" tone="text-leaf" title={t('কোনো বন্ধ রাস্তার খবর নেই', 'No closed road is reported')} />}
              </div>)}
          </Panel>
          <Panel className="lg:col-start-1 lg:row-span-2 lg:row-start-4" title={t('কাছের জায়গা', 'Places nearby')} note={here ? undefined : t('জায়গা চালু করলে সবচেয়ে কাছেরটা আগে আসবে', 'Turn on your location to see the closest first')} action={<Link href={`/map${q}`} className="press grid min-h-11 place-items-center rounded-sm px-2 text-[15px] font-semibold text-deep">{t('ম্যাপে দেখুন', 'Open map')}</Link>}>
            <div role="tablist" className="seg mx-4 mb-3">{(['hospital', 'shelter'] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k === 'hospital' ? t('হাসপাতাল', 'Hospitals') : t('আশ্রয়কেন্দ্র', 'Shelters')}</button>)}</div>
            {tab === 'shelter' && loading ? <div className="space-y-3 px-4 pb-4"><div className="bone h-10" /><div className="bone h-10" /></div> : places.length ? (
              <div className="rows border-t border-line">{places.map((p) => <Link key={p.id} href={`/map?to=${p.id}${mode === 'drill' ? '&mode=drill' : ''}`} className="press flex min-h-[60px] items-center gap-3 px-4 py-2.5 first:rounded-t last:rounded-b"><Icon name={tab} size={23} className="text-deep" /><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium">{'name' in p ? p.name : lang === 'bn' ? p.bn : p.en}</span><span className="block text-[14.5px] text-soft">{'free' in p ? t(`${n(p.free)} জনের জায়গা খালি`, `Room for ${p.free} people`) : p.government ? t('সরকারি হাসপাতাল', 'Government hospital') : t('বেসরকারি', 'Private')}</span></span><span className="tnum text-[14.5px] text-soft">{far(p.m)}</span><Icon name="arrow" size={18} className="text-soft" /></Link>)}</div>
            ) : <div className="border-t border-line px-4 py-5 text-soft">{data ? t('এখন কোনো আশ্রয়কেন্দ্র খোলা নেই। কন্ট্রোল রুম খুললে এখানে আসবে।', 'No shelter is open now. It appears here when the control room opens one.') : t('ইন্টারনেট এলে আশ্রয়কেন্দ্র দেখা যাবে।', 'Shelters are shown when there is internet.')}</div>}
          </Panel>
          <ForecastCard className="card p-4 lg:col-start-2 lg:row-start-5" />
      </div>
    </Shell>
  )
}
