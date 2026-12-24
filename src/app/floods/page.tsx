'use client'
import { useMemo, useState } from 'react'
import { alertsFor } from '@/core/citizen'
import { district, districtAt, districtOf } from '@/core/districts'
import { FFWC, FLOODS } from '@/data/floods'
import { useFacts } from '@/lib/citizen'
import { useAgo, useLang } from '@/lib/lang'
import { useNews } from '@/lib/news'
import { useTab } from '@/lib/tab'
import { useMode } from '@/lib/usemode'
import { DistrictSelect } from '@/ui/account'
import { useAlerts } from '@/ui/country/alerts'
import { KIND } from '@/ui/country/layers'
import { AlertCard, FloodCard, FloodMapLink, NewsRow } from '@/ui/flood'
import { ForecastCard } from '@/ui/forecast'
import { Icon } from '@/ui/icons'
import { Bones, DrillBar, Section, Shell, Tag } from '@/ui/kit'

const TABS = ['now', 'past'] as const
/** Flood news. What the control room has checked, what a machine or a newspaper says, and what happened in the past are three things and never stand in one list. */
export default function Floods() {
  const { t, n, lang } = useLang(), bn = lang === 'bn', ago = useAgo(), [mode, ready] = useMode(), { data, at, loading, again } = useFacts(mode, ready), [tab, setTab] = useTab(TABS, 'now'), [dist, setDist] = useState(''), news = useNews(ready), gdacs = useAlerts()
  const now = at ? Date.parse(at) : 0, all = useMemo(() => alertsFor(data?.alerts, null, now).filter((a) => !dist || (a.union_ids.length ? a.union_ids : ['2030']).some((u) => districtOf(u) === dist)), [data, now, dist])
  const floods = (data?.floods ?? []).filter((f) => !dist || districtAt(f)?.id === dist), sure = floods.filter((f) => f.verified), unsure = floods.filter((f) => !f.verified), good = all.filter((a) => a.verified), rest = all.filter((a) => !a.verified)
  const items = news.items.filter((x) => !dist || x.districts.includes(dist)), warn = gdacs.list.filter((a) => !dist || districtAt(a)?.id === dist), past = FLOODS.filter((f) => !dist || f.d === dist)
  return (
    <Shell title={t('বন্যার খবর', 'Flood alerts')} wide>
      {mode === 'drill' && <DrillBar text={t('মহড়া: কন্ট্রোল রুমের খবর বানানো। পত্রিকার খবর আসল।', 'Drill: the messages of the control room are made up. The newspaper headlines are real.')} />}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row"><div role="tablist" className="seg flex-1">{TABS.map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k === 'now' ? t('এখনকার খবর', 'Now') : t('আগের বন্যা', 'Past floods')}</button>)}</div><div className="sm:w-[220px]"><DistrictSelect id="d" value={dist} any={t('সব জেলা', 'All districts')} onChange={setDist} /></div></div>
      {tab === 'past' ? <>
        <p className="mb-4 max-w-[64ch] text-soft">{t('এগুলো ইতিহাস, এখনকার অবস্থা নয়। যে জেলার নাম নেই, সেটি নিরাপদ এমন নয়, শুধু উৎসসহ তথ্য আমাদের কাছে নেই।', 'This is history, not the situation now. A district that is missing is not safe; we only have no fact with a source for it.')}</p>
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">{past.map((f) => { const d = district(f.d)!; return <li key={f.d} className="card p-4"><p className="mb-1.5"><Tag>{bn ? KIND[f.kind].bn : KIND[f.kind].en}</Tag></p><h3 className="text-[17px] font-bold">{bn ? d.bn : d.en}</h3><p className="mt-1">{bn ? f.factBn : f.factEn}</p><p className="mt-2 text-[14.5px] text-soft">{t('নদী', 'Rivers')}: {bn ? f.riversBn : f.riversEn} · {t('সূত্র', 'Source')}: <a className="underline" href={f.url} target="_blank" rel="noreferrer">{f.source}</a></p></li> })}</ul>
        {!past.length && <p className="card p-5 text-soft">{t('এই জেলার জন্য উৎসসহ তথ্য আমাদের কাছে নেই।', 'We have no fact with a source for this district.')}</p>}
      </> : (
        <div className="grid grid-cols-1 items-start gap-x-6 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <Section title={t('যাচাই করা সতর্কতা', 'Verified alerts')} note={at ? `${t('কন্ট্রোল রুম থেকে আনা হয়েছে', 'Fetched from the control room')} ${ago(at)}` : undefined} action={<button type="button" className="press min-h-11 rounded-sm px-2 font-semibold text-deep" onClick={() => { void again(); void news.ask(); gdacs.again() }}>{t('আবার দেখুন', 'Refresh')}</button>}>
              {loading ? <Bones /> : !data ? <p className="card p-5" role="alert">{t('খবর আনা যায়নি। ইন্টারনেট এলে আবার দেখুন।', 'The news could not be fetched. Look again when there is internet.')}</p> : good.length || sure.length ? <div className="space-y-4">{good.map((a) => <AlertCard key={a.id} a={a} />)}{sure.map((f) => <FloodCard key={f.id} f={f} />)}</div>
                : <div className="card flex items-start gap-3 p-5"><Icon name="info" size={24} className="mt-0.5 text-deep" /><div><p className="font-semibold">{t('এখন যাচাই করা কোনো বন্যা সতর্কতা নেই', 'There is no verified flood alert now')}</p><p className="mt-0.5 text-[15px] text-soft">{t('এর মানে এই নয় যে কোথাও বন্যা নেই। পাশের খবর আর FFWC-ও দেখুন।', 'This does not mean that there is no flood anywhere. Also look at the news and at FFWC.')}</p></div></div>}
            </Section>
            {(rest.length > 0 || unsure.length > 0) && <Section title={t('যাচাই না হওয়া খবর', 'Unverified reports')} note={t('কেউ এখনো নিশ্চিত করেনি। সাবধানে নিন।', 'Nobody has confirmed these yet. Take them with care.')}><div className="space-y-4">{rest.map((a) => <AlertCard key={a.id} a={a} />)}{unsure.map((f) => <FloodCard key={f.id} f={f} />)}</div></Section>}
            <FloodMapLink drill={mode === 'drill'} />
          </div>
          <div className="space-y-6">
            <Section title={t('পত্রিকার খবর', 'In the newspapers')} note={t('গত ৭ দিনের শিরোনাম। ResQNet এগুলো যাচাই করেনি।', 'Headlines of the last 7 days. ResQNet has not checked them.')}>
              {news.state === 'busy' && !news.have ? <Bones /> : news.state === 'away' && !news.have ? <p className="card p-5" role="alert">{t('পত্রিকার খবর এখন আনা যায়নি।', 'The newspapers could not be reached now.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={() => void news.ask()}>{t('আবার চেষ্টা', 'Try again')}</button></p>
                : items.length ? <ul className="card rows">{items.slice(0, 12).map((x) => <li key={x.id}><NewsRow x={x} /></li>)}</ul> : <p className="card p-5 text-soft">{dist ? t('এই জেলার বন্যার কোনো শিরোনাম পাওয়া যায়নি।', 'No flood headline was found for this district.') : t('গত ৭ দিনে বাংলাদেশের বন্যা নিয়ে কোনো শিরোনাম পাওয়া যায়নি।', 'No headline about a flood in Bangladesh was found in the last 7 days.')}</p>}
              {news.checked_at && <p className="mt-2 text-[14px] text-soft">{t('দেখা হয়েছে', 'Checked')} {ago(news.checked_at)}</p>}
            </Section>
            <Section title={t('অন্য সতর্কতা', 'Other alert systems')}><div className="card rows">
              <div className="flex items-start gap-3 p-4"><Icon name="alert" size={22} className={warn.length ? 'text-warndark' : 'text-soft'} /><div className="min-w-0 flex-1 leading-snug"><p className="font-medium">GDACS (UN/EU)</p><p className="text-[14.5px] text-soft">{gdacs.state === 'busy' ? t('দেখা হচ্ছে…', 'Checking…') : gdacs.state === 'away' ? t('আনা যায়নি, তাই সতর্কতা আছে কি না জানা নেই।', 'Could not be reached, so it is not known whether there is an alert.') : warn.length ? '' : t('এখন কোনো বন্যা সতর্কতা নেই।', 'No flood alert now.')}</p>{warn.map((a) => { const d = districtAt(a); return <p key={a.id} className="mt-1 text-[15px]"><b>{a.level === 'Red' ? t('লাল', 'Red') : a.level === 'Orange' ? t('কমলা', 'Orange') : t('সবুজ (কম)', 'Green (low)')}</b>{d && `, ${bn ? d.bn : d.en}`}, {n(a.from)} <a className="font-semibold text-deep underline" href={a.url} target="_blank" rel="noreferrer">{t('বিস্তারিত', 'Details')}</a></p> })}</div></div>
              <a className="press flex min-h-[60px] items-center gap-3 px-4 py-2.5" href={FFWC} target="_blank" rel="noreferrer"><Icon name="drop" size={22} className="text-tide" /><span className="flex-1 leading-snug"><span className="block font-medium">FFWC</span><span className="block text-[14.5px] text-soft">{t('সরকারি বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্র', 'Government flood forecasting and warning centre')}</span></span><Icon name="link" size={17} className="text-soft" /></a>
              <a className="press flex min-h-[60px] items-center gap-3 px-4 py-2.5" href="tel:1090"><Icon name="phone" size={22} className="text-deep" /><span className="flex-1 leading-snug"><span className="tnum block font-medium">{n(1090)}</span><span className="block text-[14.5px] text-soft">{t('দুর্যোগের আগাম বার্তা, টাকা লাগে না', 'Disaster early warning, free of charge')}</span></span></a>
            </div></Section>
            <ForecastCard />
          </div>
        </div>)}
    </Shell>
  )
}
