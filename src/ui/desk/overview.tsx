'use client'
import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import { BAND_LABEL, DANGER_LABEL } from '@/core/score'
import { stats } from '@/core/stats'
import { KIND_LABEL, stockCheck } from '@/core/supplies'
import { UNIONS } from '@/core/geo'
import { useLang } from '@/lib/lang'
import { ForecastCard } from '../forecast'
import { useDesk } from './desk'
import { CHANNEL } from './incidents'

const FloodMap = dynamic(() => import('../bdmap'), { ssr: false, loading: () => <div className="h-full bg-mist" /> })
const Bars = ({ rows }: { rows: { key: string; label: string; value: number; hot?: boolean }[] }) => {
  const { n } = useLang(), top = Math.max(1, ...rows.map((r) => r.value))
  return <ul className="space-y-1.5">{rows.map((r) => <li key={r.key} className="grid grid-cols-[minmax(0,8.5rem)_1fr_2.5rem] items-center gap-2.5 text-[15px]"><span className="truncate" title={r.label}>{r.label}</span><span className="h-3.5 bg-mist" aria-hidden><span className={`block h-full ${r.hot ? 'bg-sos' : 'bg-leaf'}`} style={{ width: `${(r.value / top) * 100}%` }} /></span><b className="tnum text-right">{n(r.value)}</b></li>)}</ul>
}
const Part = ({ title, note, children }: { title: string; note?: string; children: ReactNode }) => <section><h2 className="text-[19px] font-bold text-deep">{title}</h2>{note && <p className="text-[14.5px] text-soft">{note}</p>}<div className="mt-2">{children}</div></section>

/** How the whole operation stands. Every number is counted from the records on this screen. */
export function Overview() {
  const { world, kind } = useDesk(), { t, n, say, lang } = useLang(), s = stats(world), stock = stockCheck(world)
  const none = <p className="text-soft">{t('এখন কোনো চালু ঘটনা নেই।', 'No case is open now.')}</p>
  const mins = (m: number | null) => (m == null ? t('এখনো নেই', 'none yet') : m < 90 ? t(`${n(m)} মিনিট`, `${m} min`) : t(`${n((m / 60).toFixed(1))} ঘণ্টা`, `${(m / 60).toFixed(1)} hours`))
  const upazila = (u: string) => (u === '?' ? t('অজানা', 'Unknown') : lang === 'bn' ? UNIONS.find((x) => x.upazila === u)?.upazila_bn ?? u : u)
  return (
    <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-4 py-4">
      <Part title={t('সব ঘটনা', 'All cases')} note={t(`${n(s.reports)}টি রিপোর্ট থেকে, একই ঘটনার রিপোর্ট জুড়ে`, `From ${s.reports} reports, with repeats joined`)}>
        <dl className="grid grid-cols-4 gap-px border border-line bg-line text-center">
          {([[t('মোট', 'Total'), s.total], [t('অপেক্ষায়', 'Waiting'), s.pending, true], [t('দল গেছে', 'Active'), s.active], [t('শেষ', 'Resolved'), s.resolved]] as [string, number, boolean?][]).map(([k, v, hot]) => <div key={k} className="bg-white py-2"><dd className={`tnum text-[25px] leading-tight font-bold ${hot && v > 0 ? 'text-sosdark' : 'text-deep'}`}>{n(v)}</dd><dt className="text-[14px] text-soft">{k}</dt></div>)}
        </dl>
        <ul className="rows mt-3 text-[15px]">{([[t('আগে যাচাই করতে হবে', 'Must be checked first'), n(s.unchecked)], [t('তথ্যে গরমিল', 'Facts disputed'), n(s.disputed)], [t('ভুয়া বা ভুল', 'False or mistaken'), n(s.false)], [t('দল পাঠাতে সাধারণত লেগেছে', 'Usual time until a team was sent'), mins(s.minutesToTeam)], [t('উদ্ধার হতে সাধারণত লেগেছে', 'Usual time until rescued'), mins(s.minutesToRescue)]]).map(([k, v]) => <li key={k} className="flex gap-3 py-1.5"><span className="flex-1">{k}</span><b className="tnum">{v}</b></li>)}</ul>
      </Part>
      <Part title={t('বাংলাদেশের বন্যাপ্রবণ এলাকা', 'Flood-prone places in Bangladesh')}><FloodMap className="h-[520px] overflow-hidden rounded border border-line" open={world.mode === 'live' ? s.pending + s.active : null} /></Part>
      <Part title={t('কত জরুরি', 'How urgent')} note={t('প্রাণের ঝুঁকি থাকলে কখনো “বেশি”-র নিচে নামে না', 'Danger to life is never named below “High”')}>{s.pending + s.active ? <Bars rows={s.bands.map(([k, value]) => ({ key: k, label: say(BAND_LABEL[k]), value, hot: k === 'critical' }))} /> : none}</Part>
      <Part title={t('কী ধরনের বিপদ', 'Kinds of danger')}>{s.danger.length ? <Bars rows={s.danger.map(([k, value]) => ({ key: k, label: say(DANGER_LABEL[k]), value }))} /> : none}</Part>
      <Part title={t('কোন উপজেলায়', 'By upazila')}>{s.upazilas.length ? <Bars rows={s.upazilas.map(([k, value]) => ({ key: k, label: upazila(k), value }))} /> : none}</Part>
      <Part title={t('খবর কোথা থেকে এসেছে', 'Where reports came from')} note={t('শেষ ৩ দিন আর যেগুলো এখনো খোলা', 'The last 3 days, and any still open')}>{s.channels.length ? <Bars rows={s.channels.map(([k, value]) => ({ key: k, label: say(CHANNEL[k]), value }))} /> : <p className="text-soft">{t('এখনো কোনো রিপোর্ট নেই।', 'No report yet.')}</p>}</Part>
      <Part title={t('উদ্ধারকারী দল', 'Rescue teams')}>
        <Bars rows={[{ key: 'busy', label: t('কাজে', 'On a task'), value: s.teams.busy }, { key: 'free', label: t('খালি', 'Free'), value: s.teams.free }, { key: 'off', label: t('ছুটিতে', 'Off duty'), value: s.teams.off }]} />
        {s.notYetAccepted > 0 && <p className="mt-2 font-semibold text-sosdark">{t(`${n(s.notYetAccepted)}টি দল এখনো কাজ নেয়নি। ফোন করুন।`, `${s.notYetAccepted} teams have not accepted yet. Call them.`)}</p>}
      </Part>
      <Part title={t('এক দিনের ত্রাণ', 'Supplies for one day')} note={t('খোলা ঘটনা আর আশ্রয়কেন্দ্রের মানুষ ধরে আমাদের হিসাব', 'Our estimate for open cases and people in shelters')}>
        <table className="w-full text-[15px]"><thead><tr className="border-b border-line text-left text-soft"><th className="py-1 font-medium">{t('জিনিস', 'Item')}</th><th className="text-right font-medium">{t('লাগবে', 'Need')}</th><th className="text-right font-medium">{t('আছে', 'Have')}</th></tr></thead>
          <tbody>{stock.map((x) => <tr key={x.kind} className="border-b border-line"><td className="py-1.5">{say(KIND_LABEL[x.kind])}{x.short > 0 && <b className="block text-[14px] text-sosdark">{t(`${n(x.short)} কম`, `${x.short} short`)}</b>}</td><td className="tnum text-right">{n(x.need)}</td><td className="tnum text-right font-bold">{n(x.have)}</td></tr>)}</tbody></table>
      </Part>
      {kind === 'server' && <Part title={t('বাইরের তথ্য', 'Outside data')} note={t('এটি কোনো ঘটনার নম্বর বদলায় না', 'It does not change the score of any case')}><ForecastCard className="border-y border-line py-3" /></Part>}
    </div>
  )
}
