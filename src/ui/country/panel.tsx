import type { ReactNode } from 'react'
import { district, division, HOME, ZONES, type District } from '@/core/districts'
import { zero, type Known } from '@/core/tally'
import { FLOODS } from '@/data/floods'
import { HOSPITALS } from '@/data/hospitals'
import { useAgo, useLang } from '@/lib/lang'
import { Icon } from '../icons'
import type { Alerts } from './alerts'
import { KIND, RISK_TONE, RISK_WORD, stepOf } from './layers'

/** What ResQNet knows now, with the state of the fetch, so an old or missing answer never looks like a zero. */
export type Own = { state: 'busy' | 'ok' | 'away'; known: Known | null; /** Time of the data. */ at?: string | null; again?: () => void; drill: boolean; /** Published warnings that are still valid. */ notices: { bn: string; en: string | null; source: string | null }[] }

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-line py-3"><h3 className="mb-1 text-[15px] font-bold text-deep">{title}</h3>{children}</section>
const Row = ({ k, v, hot }: { k: string; v: ReactNode; hot?: boolean }) => <div className="flex items-baseline justify-between gap-3 py-0.5"><dt className="text-soft">{k}</dt><dd className={`tnum text-right font-semibold ${hot ? 'text-sosdark' : ''}`}>{v}</dd></div>

export function Panel({ d, own, alerts, here, onClose, onPick, onHome }: { d: District; own: Own; alerts: Alerts; /** Alerts whose point lies in this district. */ here: Alerts['list']; onClose: () => void; onPick: (d: District) => void; onHome?: () => void }) {
  const { t, n, lang } = useLang(), ago = useAgo(), bn = lang === 'bn', v = division(d.div), z = ZONES[d.zone], past = FLOODS.find((x) => x.d === d.id), seen = own.known, k = seen && (seen.by.get(d.id) ?? zero(!!seen.cases)), home = d.id === HOME, step = d.risk == null ? null : stepOf(d.risk)
  const small = 'text-[14px] text-soft'
  return (
    <section aria-label={t('জেলার তথ্য', 'About the district')} className="rise flex max-h-full min-h-0 flex-col rounded-t-2xl border border-line bg-white shadow-2 @3xl:rounded">
      <header className="flex items-start gap-2 px-4 pt-3 pb-2">
        <div className="min-w-0 flex-1" aria-live="polite"><h2 className="text-[20px] leading-tight font-bold">{bn ? d.bn : d.en} <span className="text-[16px] font-medium text-soft">{bn ? d.en : d.bn}</span></h2><p className="text-[15px]">{t(`${v.bn} বিভাগ`, `${v.en} division`)}</p></div>
        <button type="button" className="btn-icon press -mt-1 -mr-2" aria-label={t('বন্ধ করুন', 'Close')} onClick={onClose}><Icon name="cross" size={20} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3 text-[15px]" tabIndex={0} role="group" aria-label={t('বিস্তারিত', 'Details')}>
        <Part title={t('এখন ResQNet-এ', 'In ResQNet now')}>
          {own.drill && <p className="mb-1.5 rounded-sm bg-sand px-2 py-1 text-[14px] font-semibold text-warndark">{t('মহড়া: নিচের সংখ্যা বানানো।', 'Drill: the numbers below are made up.')}</p>}
          {!home && <p className="mb-1.5">{k?.teams?.all ? t('এখান থেকে SOS নেওয়া হয়।', 'An SOS from here is taken.') : t('এখান থেকে SOS নেওয়া হয়, কিন্তু ResQNet-এর কোনো দল এখানে নেই। বিপদে আগে ৯৯৯-এ ফোন করুন।', 'An SOS from here is taken, but ResQNet has no team here. In danger, call 999 first.')}</p>}
          {own.state === 'busy' ? <p role="status" className="text-soft">{t('তথ্য আসছে…', 'Loading…')}</p>
            : own.state === 'away' || !k ? <p role="alert">{t('এখনকার সংখ্যা আনা যায়নি।', 'The current numbers could not be fetched.')} {own.again && <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={own.again}>{t('আবার চেষ্টা', 'Try again')}</button>}</p>
            : <dl>
                <Row k={t('চালু SOS', 'Open SOS')} v={n(k.open)} hot={k.open > 0} />
                {k.open > 0 && <><Row k={t('এর মধ্যে নিশ্চিত', 'Of them confirmed')} v={n(k.sure)} /><Row k={t('এখনো নিশ্চিত নয়', 'Not confirmed yet')} v={n(k.open - k.sure)} /></>}
                <Row k={t('খোলা আশ্রয়কেন্দ্র', 'Open shelters')} v={k.shelters ? t(`${n(k.shelters)}টি, ${n(k.places)} জায়গা খালি`, `${k.shelters}, ${k.places} places free`) : n(0)} />
                {home && <Row k={t('হাসপাতাল', 'Hospitals')} v={n(HOSPITALS.length)} />}
                {k.teams ? <><Row k={t('উদ্ধারকারী দল', 'Rescue teams')} v={t(`${n(k.teams.all)}টি, ${n(k.teams.free)}টি খালি`, `${k.teams.all}, ${k.teams.free} free`)} /><Row k={t('নৌকা ও গাড়ি', 'Boats and vehicles')} v={n(k.vehicles ?? 0)} /><Row k={t('ত্রাণের জিনিস', 'Relief items')} v={n(k.supplies ?? 0)} /></> : <p className={small}>{t('দল ও ত্রাণের হিসাব শুধু কন্ট্রোল রুম দেখে।', 'Only the control room sees teams and supplies.')}</p>}
              </dl>}
          {own.at && k && own.state === 'ok' && <p className={small}>{t('তথ্যের সময়', 'Data from')}: {ago(own.at)}</p>}
          {home && onHome && <button type="button" className="btn btn-main mt-2 w-full" onClick={onHome}><Icon name="map" size={20} />{t('ফেনীর বিস্তারিত ম্যাপ', 'Detailed map of Feni')}</button>}
        </Part>
        <Part title={t('এখনকার সতর্কতা', 'Alerts now')}>
          {home && own.notices.map((x) => <p key={x.bn} className="mb-1.5"><b>{t('কন্ট্রোল রুম', 'Control room')}:</b> {bn ? x.bn : x.en || x.bn}{x.source && <span className={small}> ({x.source})</span>}</p>)}
          {alerts.state === 'busy' ? <p role="status" className="text-soft">{t('দেখা হচ্ছে…', 'Checking…')}</p>
            : alerts.state === 'away' ? <p>{t('GDACS থেকে খবর আনা যায়নি, তাই সতর্কতা আছে কি না বলা যাচ্ছে না।', 'GDACS could not be reached, so we cannot say whether there is an alert.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={alerts.again}>{t('আবার চেষ্টা', 'Try again')}</button></p>
            : here.length ? here.map((a) => <p key={a.id}><b>{t('GDACS বন্যা সতর্কতা', 'GDACS flood alert')}: {a.level === 'Red' ? t('লাল', 'red') : a.level === 'Orange' ? t('কমলা', 'orange') : t('সবুজ (কম)', 'green (low)')}</b>, {n(a.from)} {t('থেকে', 'from')}. <a className="font-semibold text-deep underline" href={a.url} target="_blank" rel="noreferrer">{t('বিস্তারিত', 'Details')}</a></p>)
            : <p>{t('এই জেলার জন্য GDACS-এ এখন কোনো বন্যা সতর্কতা নেই। ছোট বন্যা সেখানে নাও থাকতে পারে।', 'GDACS has no flood alert for this district now. It may miss a small flood.')}</p>}
        </Part>
        <Part title={t('বন্যার ঝুঁকি', 'Flood risk')}>
          {d.risk == null || step == null ? <p>{t('এই জেলার সূচক নেই।', 'No index for this district.')}</p> : <>
            <p><b className="tnum text-[18px]">{n(d.risk.toFixed(1))}</b> / {n(10)} <b>{bn ? RISK_WORD[step].bn : RISK_WORD[step].en}</b></p>
            <div aria-hidden className="my-1.5 h-2.5 overflow-hidden rounded-full border border-[#8fa0b0] bg-white"><div className="h-full" style={{ width: `${d.risk * 10}%`, background: RISK_TONE[Math.max(2, step)] }} /></div>
          </>}
          <p className={small}>{t('নদীর ও হঠাৎ বন্যার সাধারণ ঝুঁকি, এখনকার অবস্থা নয়।', 'General risk of river and flash floods, not the situation now.')} {t('উৎস', 'Source')}: <a className="underline" href="https://data.humdata.org/dataset/inform-subnational-model-of-bangladesh" target="_blank" rel="noreferrer">INFORM {t('বাংলাদেশ', 'Bangladesh')} {n(2022)}</a></p>
        </Part>
        <Part title={t('আগের বন্যা', 'Past floods')}>
          {past ? <><p><b style={{ color: KIND[past.kind].tone }}>{bn ? KIND[past.kind].bn : KIND[past.kind].en}.</b> {bn ? past.factBn : past.factEn}</p><p className={small}>{t('নদী', 'Rivers')}: {bn ? past.riversBn : past.riversEn}. {t('উৎস', 'Source')}: <a className="underline" href={past.url} target="_blank" rel="noreferrer">{past.source}</a></p></>
            : <p>{t('উৎসসহ তথ্য আমাদের কাছে নেই। এর মানে এই নয় যে এখানে বন্যা হয় না।', 'We have no fact with a source. This does not mean that it never floods here.')}</p>}
        </Part>
        <Part title={t('জেলা পরিচিতি', 'The district')}>
          <dl><Row k={t('আয়তন', 'Area')} v={`${n(d.area.toLocaleString('en-US'))} ${t('বর্গকিমি', 'sq km')}`} /><Row k={t('উপজেলা', 'Upazilas')} v={n(d.up)} />{z && <Row k={t('ভূমি', 'Land')} v={bn ? z.bn : z.en} />}</dl>
          <p className="mt-1 text-soft">{t('পাশের জেলা', 'Next to it')}</p>
          <ul className="mt-1 flex flex-wrap gap-2">{d.near.map((x) => district(x)!).map((x) => <li key={x.id}><button type="button" className="chip" onClick={() => onPick(x)}>{bn ? x.bn : x.en}</button></li>)}</ul>
        </Part>
        <Part title={t('বিপদে পড়লে', 'In danger')}>
          <div className="flex gap-2.5"><a className="btn btn-small flex-1" href="tel:999"><Icon name="phone" size={18} />{n(999)}</a><a className="btn btn-small flex-1" href="tel:1090"><Icon name="phone" size={18} />{n(1090)}</a></div>
          <p className={`mt-1.5 ${small}`}>{t('৯৯৯: জরুরি সেবা। ১০৯০: দুর্যোগের আগাম বার্তা, টোল ফ্রি।', '999: emergency service. 1090: disaster early warning, toll-free.')}</p>
        </Part>
      </div>
    </section>
  )
}
