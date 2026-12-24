'use client'
import R from '@/data/results.json'
import liveJson from '@/data/live.json'
import evidence from '@/data/evidence.json'
import { SCENARIOS } from '@/data/scenarios'
import testsJson from '@/data/tests.json'
import { testBn } from '@/data/tests_bn'
import { useLang } from '@/lib/lang'
import { Icon } from '@/ui/icons'
import { Shell } from '@/ui/kit'

const live = liveJson as { madeAt?: string; reports?: number; lost?: number; saveSeconds?: number; allReadSeconds?: number; onMap?: number; appSeconds?: number }
const T = testsJson as unknown as { madeAt: string; total: number; passed: number; groups: Record<string, [string, number][]> }
type Way = 'fcfs_reports' | 'fcfs_incidents' | 'nearest' | 'resqnet'
type Load = typeof R.busy
export default function Results() {
  const { t, n, lang } = useLang(), f = (x: number) => n(Math.round(x))
  const NAME: Record<Way, string> = { fcfs_reports: t('যে আগে এসেছে সে আগে', 'First come, first served'), fcfs_incidents: t('একই নিয়ম, তবে একই ঘটনার রিপোর্ট জোড়া লাগানো', 'The same rule, with duplicate reports joined'), nearest: t('আমাদের অগ্রাধিকার, তবে সবচেয়ে কাছের দল', 'Our priority, but simply the nearest team'), resqnet: 'ResQNet' }
  const Bars = ({ load, k, unit, best }: { load: Load; k: 'meanWaitGrave' | 'people60'; unit: string; best: 'low' | 'high' }) => {
    const v = (['fcfs_reports', 'fcfs_incidents', 'nearest', 'resqnet'] as const).map((w) => [w, load.table[w][k]] as const), max = Math.max(...v.map((x) => x[1]))
    return <ul className="space-y-2.5">{v.map(([w, x]) => <li key={w}><p className="flex justify-between gap-3 text-[16px] leading-snug"><span className={w === 'resqnet' ? 'font-bold' : ''}>{NAME[w]}</span><b className="tnum shrink-0">{f(x)} {unit}</b></p><div className="mt-1 h-5 bg-mist"><div className={`h-full ${w === 'resqnet' ? 'bg-leaf' : 'bg-[#a9b5c2]'}`} style={{ width: `${(x / max) * 100}%` }} /></div></li>)}<li className="text-[14px] text-soft">{best === 'low' ? t('কম হলে ভালো', 'Lower is better') : t('বেশি হলে ভালো', 'Higher is better')}</li></ul>
  }
  const cut = Math.round((1 - R.busy.table.resqnet.meanWaitGrave / R.busy.table.fcfs_reports.meanWaitGrave) * 100)
  const loads = [[R.busy, t('ব্যস্ত রাত', 'A busy night')], [R.overload, t('সামর্থ্যের বাইরে', 'Far too many calls')]] as [Load, string][]
  return (
    <Shell wide title={t('পরীক্ষার ফল', 'Test results')} back="/profile">
      <h1 className="max-w-[26ch] text-[26px] font-bold text-deep sm:text-[32px]">{t(`পরীক্ষায় মারাত্মক ঘটনার অপেক্ষা ${n(cut)}% কম`, `In our tests, severe cases wait ${cut}% less`)}</h1>
      <p className="mt-3 max-w-[62ch] text-[19px]">{t(`${n(R.seeds)}টি বানানো বন্যায় চার নিয়মে উদ্ধার চালিয়ে দেখেছি। একই মানুষ, একই নৌকা, একই রাস্তা; শুধু কে আগে যাবে সেই সিদ্ধান্ত আলাদা। ResQNet-এর নিয়ম ঠিক করা হয়েছে অন্য বন্যা দিয়ে, এই ${n(R.seeds)}টি আগে দেখা হয়নি।`, `We ran the rescue in ${R.seeds} made-up floods, four ways. The people, boats and roads are the same; only the decision of who goes where is different. ResQNet was tuned on other floods, and had not seen these ${R.seeds} before.`)}</p>
      <p className="mt-3 max-w-[62ch] rounded bg-sand px-4 py-3 font-medium">{t('এগুলো কম্পিউটারে চালানো পরীক্ষা, আসল উদ্ধারের ফল নয়। আসল বন্যায় ফল অন্যরকম হতে পারে।', 'These are computer tests, not results from a real rescue. A real flood may give different numbers.')}</p>
      {loads.map(([l, title]) => (
        <section key={title} className="card mt-5 p-4 sm:p-6">
          <h2 className="text-[20px] font-bold">{title}</h2>
          <p className="mb-5 text-soft">{t(`৩ ঘণ্টায় ${n(l.setup.reports)}টি রিপোর্ট, ${f(l.table.resqnet.incidents)}টি আসল ঘটনা, ${f(l.table.resqnet.people)} জন মানুষ, ${n(l.setup.boats + l.setup.trucks + l.setup.ambulances)}টি দল`, `${l.setup.reports} reports in 3 hours, about ${f(l.table.resqnet.incidents)} real incidents, ${f(l.table.resqnet.people)} people, ${l.setup.boats + l.setup.trucks + l.setup.ambulances} teams`)}</p>
          <div className="grid gap-x-14 gap-y-8 md:grid-cols-2">
            <div><h3 className="mb-3 text-[19px] font-bold">{t('মারাত্মক ঘটনায় একজন মানুষের গড় অপেক্ষা', 'Average wait of a person in a severe case')}</h3><Bars load={l} k="meanWaitGrave" unit={t('মিনিট', 'min')} best="low" /></div>
            <div><h3 className="mb-3 text-[19px] font-bold">{t('প্রথম ৩ ঘণ্টায় উদ্ধার', 'People rescued in the first 3 hours')}</h3><Bars load={l} k="people60" unit={t('জন', 'people')} best="high" /></div>
          </div>
          <div className="mt-6 overflow-x-auto" role="region" tabIndex={0} aria-label={t('ফলাফলের ছক', 'Table of results')}><table className="w-full min-w-[720px] text-left text-[16px]"><thead><tr className="border-b-2 border-deep">{['', t('সব মানুষের গড় অপেক্ষা (মিনিট)', 'Average wait, everyone (min)'), t('মারাত্মক ঘটনার ৯০% শেষ হতে (মিনিট)', '90% of severe cases done in (min)'), t('বৃথা যাত্রা', 'Wasted trips'), t('মোট যাত্রা', 'All trips'), t('১০ ঘণ্টায়ও বাকি', 'Unfinished after 10 h'), t('এক যাত্রায় উদ্ধার', 'Rescued per trip'), t('দল কাজে ছিল', 'Teams in use')].map((h, i) => <th key={i} className="py-2 pr-4 align-bottom font-semibold">{h}</th>)}</tr></thead>
            <tbody>{(['fcfs_reports', 'fcfs_incidents', 'nearest', 'resqnet'] as const).map((w) => { const r = l.table[w]; return <tr key={w} className={`border-b border-line ${w === 'resqnet' ? 'bg-pale font-bold' : ''}`}><th className="max-w-[210px] py-2 pr-4 pl-1 font-semibold">{NAME[w]}</th>{[f(r.meanWaitAll), f(r.p90Grave), f(r.wasted), f(r.trips), f(r.never), n(r.perTrip.toFixed(1)), `${f(r.busy)}%`].map((x, i) => <td key={i} className="tnum py-2 pr-4">{x}</td>)}</tr> })}</tbody></table></div>
        </section>
      ))}
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="text-[20px] font-bold">{t('কোথায় ResQNet দুর্বল', 'Where ResQNet is weak')}</h2>
        <ul className="mt-3 max-w-[70ch] list-disc space-y-2 pl-5 text-[18px]">
          <li>{t(`খুব বেশি রিপোর্ট এলে কিছু মারাত্মক ঘটনায় দেরি হয়: ৯০% শেষ হতে ${f(R.overload.table.resqnet.p90Grave)} মিনিট লাগে, পুরোনো নিয়মে ${f(R.overload.table.fcfs_reports.p90Grave)}। দূরের আর অস্পষ্ট জায়গার মানুষ বেশি অপেক্ষা করেন।`, `When there are far too many calls, some severe cases still wait very long: 90% are done in ${f(R.overload.table.resqnet.p90Grave)} minutes, against ${f(R.overload.table.fcfs_reports.p90Grave)} with the old rule. People far away or with a vague address wait longest.`)}</li>
          <li>{t(`একই ঘটনার ${f(100 - R.dup.recall)}% জোড়া নিজে নিজে ধরা পড়ে না, বেশিরভাগ ক্ষেত্রে রিপোর্টে শুধু ইউনিয়নের নাম থাকে বলে। তখন মানুষ ফোন করে জায়গা জানেন।`, `${f(100 - R.dup.recall)}% of matching pairs are not joined by themselves, mostly because the report names only a union. Then a person calls and asks for the place.`)}</li>
          <li>{t(`যেগুলো নিজে জোড়া লাগায় তার ${f(R.dup.precision)}% ঠিক। ভুল জোড়া এক চাপে আলাদা করা যায়।`, `Of the pairs it does join, ${f(R.dup.precision)}% are right. A wrong one can be separated with one press.`)}</li>
          <li>{t('নৌকার গতি, ফোন ধরার হার আর ভুয়া খবরের সংখ্যা আমাদের ধারণা, মাপা তথ্য নয়।', 'Boat speed, how often people answer the phone and the number of false alarms are our assumptions, not measured facts.')}</li>
        </ul>
      </section>
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="text-[20px] font-bold">{t('একই ঘটনা জোড়া লাগানো কতটা ঠিক', 'How well the same incident is joined')}</h2>
        <p className="mt-1 mb-3 max-w-[62ch] text-soft">{t(`${n(R.dup.reports)}টি বানানো রিপোর্ট, ${n(R.dup.truth)}টি আসল ঘটনা, উত্তর আগে থেকে জানা। তুলনা একটি সহজ নিয়মের সাথে: ১৫০ মিটারের মধ্যে হলেই এক ঘটনা।`, `${R.dup.reports} made-up reports of ${R.dup.truth} real incidents, where the answer is known. Compared with a simple rule: closer than 150 m is the same incident.`)}</p>
        <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={t('ফলাফলের ছক', 'Table of results')}><table className="w-full min-w-[480px] text-left text-[16px]"><thead><tr className="border-b-2 border-deep">{['', t('জোড়া ঠিক (precision)', 'Joins that are right (precision)'), t('সব জোড়ার কত ধরা পড়ে (recall)', 'True pairs found (recall)'), 'F1'].map((h, i) => <th key={i} className="py-2 pr-4 align-bottom font-semibold">{h}</th>)}</tr></thead>
          <tbody>{([[t('শুধু দূরত্ব', 'Distance only'), R.dup.simple], ['ResQNet', R.dup]] as const).map(([l, x], k) => <tr key={l} className={`border-b border-line ${k ? 'bg-pale font-bold' : ''}`}><th className="py-2 pr-4 pl-1 font-semibold">{l}</th>{[x.precision, x.recall, x.f1].map((v, i) => <td key={i} className="tnum py-2 pr-4">{n(v)}%</td>)}</tr>)}</tbody></table></div>
        <p className="mt-3 max-w-[70ch] text-[18px]">{t(`দুটি রিপোর্টেরই জায়গা ঠিক জানা থাকলে ${n(R.dup.exactRecall)}% জোড়া নিজে ধরা পড়ে। বাকিটা হারায় যখন রিপোর্টে শুধু ইউনিয়নের নাম থাকে; তখন যন্ত্র জোড়া লাগায় না, মানুষ জিজ্ঞেস করে।`, `When both places are known well, ${R.dup.exactRecall}% of the pairs are found. The rest is lost when a report names only a union: then the machine does not join them, and a person asks.`)}</p>
      </section>
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="text-[20px] font-bold">{t('খারাপ নেটে SOS পৌঁছায়?', 'Does an SOS arrive on a bad network?')}</h2>
        <p className="mt-1 mb-3 max-w-[62ch] text-soft">{t('৪০টি ফোন নেট ছাড়া SOS লেখে, তারপর খারাপ নেট পায়। অ্যাপের আসল কোড আর আসল ধরনের ডাটাবেস, তবে নেটওয়ার্ক বানানো।', '40 phones write SOS reports with no network, then get a bad one. The code of the app and the database are the real ones; the network is made up.')}</p>
        <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={t('ফলাফলের ছক', 'Table of results')}><table className="w-full min-w-[520px] text-left text-[16px]"><thead><tr className="border-b-2 border-deep">{[t('হারানো অনুরোধ ও উত্তর', 'Requests and answers lost'), t('পৌঁছেছে', 'Arrived'), t('দুবার জমা', 'Stored twice'), t('ভুল করে “পেয়েছে” বলা', 'Said "received" too early'), t('গড় চেষ্টা', 'Tries on average')].map((h) => <th key={h} className="py-2 pr-4 align-bottom font-semibold">{h}</th>)}</tr></thead>
          <tbody>{evidence.sync.map((x) => <tr key={x.loss} className="border-b border-line"><th className="tnum py-2 pr-4 pl-1 font-semibold">{n(Math.round(x.loss * 100))}%</th>{[`${n(x.delivered)}/${n(x.sos)}`, n(x.twice), n(x.wrong), n(x.meanTries)].map((v, i) => <td key={i} className="tnum py-2 pr-4">{v}</td>)}</tr>)}</tbody></table></div>
      </section>
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="text-[20px] font-bold">{t('দুটি নম্বর কতটা ঠিক', 'How good the two scores are')}</h2>
        <p className="mt-1 mb-3 max-w-[62ch] text-soft">{t(`১০টি বানানো বন্যা, ${n(R.scores.realIncidents)}টি আসল ঘটনা আর ${n(R.scores.falseAlarms)}টি ভুয়া খবর, উত্তর আগে থেকে জানা।`, `10 made-up floods with ${R.scores.realIncidents} real incidents and ${R.scores.falseAlarms} false alarms, where the answer is known.`)}</p>
        <ul className="max-w-[70ch] list-disc space-y-2 pl-5 text-[18px]">
          <li>{t(`আসল ঘটনা ভুয়া খবরের চেয়ে বেশি নির্ভরযোগ্যতার নম্বর পেয়েছে ${n(R.scores.reliabilityAuc)}% বার (এলোমেলো হলে ৫০%)।`, `A real incident got a higher reliability score than a false alarm ${R.scores.reliabilityAuc}% of the time (guessing gives 50%).`)}</li>
          <li>{t(`ভুয়া খবরের ${n(R.scores.falseCalledFirst)}% আগে ফোন করে যাচাই করতে বলা হয়েছে। আসল ঘটনার ${n(R.scores.realCalledFirst)}%-এও আগে ফোন করতে হয়েছে।`, `For ${R.scores.falseCalledFirst}% of false alarms it asked for a phone call first. It also asked for one in ${R.scores.realCalledFirst}% of real incidents.`)}</li>
          <li>{t(`মারাত্মক ঘটনার ${n(R.scores.severeNamedHigh)}% “চরম” বা “বেশি” নাম পেয়েছে। কম মারাত্মক ঘটনার ${n(R.scores.othersNamedHigh)}%-ও পেয়েছে, তাই দল বাছতে নাম নয়, পুরো নম্বর দেখা হয়।`, `${R.scores.severeNamedHigh}% of severe incidents were named Critical or High. So were ${R.scores.othersNamedHigh}% of the less severe ones, so teams are matched by the full score, not by the name.`)}</li>
          <li>{t('বানানো ভুয়া খবরগুলো এক ধরনের (কপি করা পোস্ট)। আসল গুজব আরও নানা রকম, তাই আসল জীবনে ফল খারাপ হতে পারে। আসল চিহ্নিত তথ্য আমাদের কাছে নেই।', 'The made-up false alarms are all of one kind (copied posts). Real rumours vary more, so real results can be worse. We have no real labelled data.')}</li>
        </ul>
      </section>
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="text-[20px] font-bold">{t('একসাথে ১,০০০ রিপোর্ট', '1,000 reports at once')}</h2>
        {live.reports ? <dl className="mt-4 grid gap-6 sm:grid-cols-4">{([[n(live.lost ?? 0), t('টি রিপোর্ট হারিয়েছে', 'reports lost')], [n(live.saveSeconds ?? 0), t('সেকেন্ডে সব জমা', 'seconds to save all')], [n(live.allReadSeconds ?? 0), t(`সেকেন্ডে ${n(live.onMap ?? 0)}টি ম্যাপে, বাকিগুলো মানুষ দেখবে`, `seconds until ${live.onMap} were on the map; a person sees the rest`)], [n(live.appSeconds ?? 0), t('সেকেন্ডে একটি SOS ম্যাপে', 'seconds from one SOS to the map')]] as const).map(([v, l]) => <div key={l}><dd className="tnum text-[46px] leading-none font-bold text-deep">{v}</dd><dt className="mt-1">{l}</dt></div>)}</dl> : <p className="mt-2">{t('লাইভ সার্ভারের পরীক্ষা এখনো বাকি।', 'The test on the live server is not done yet.')}</p>}
        {live.madeAt && <p className="mt-4 text-soft">{t('লাইভ সার্ভারে মাপা', 'Measured on the live server')}: {n(live.madeAt.slice(0, 10))}</p>}
      </section>
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="text-[20px] font-bold">{t('কোন বিপদে কী হয়, পরীক্ষা করে দেখা', 'What happens when things go wrong, tested')}</h2>
        <p className="mt-1 mb-4 max-w-[62ch] text-[18px]">{t(`${n(T.total)}টি পরীক্ষার ${n(T.passed)}টি ঠিক আছে। কম্পিউটার এগুলো নিজে চালায়, আর কোডে বদল এলে আমরা আবার চালাই।`, `${T.passed} of ${T.total} tests pass. A computer runs them, and we run them again after every change.`)}</p>
        <div className="grid gap-x-14 md:grid-cols-2">{SCENARIOS.map((s) => { const list = s.groups.flatMap((g) => T.groups[g] ?? []), ok = list.filter((x) => x[1]).length; return (
          <details key={s.en} className="border-t border-line py-3"><summary className="cursor-pointer list-none"><span className="flex items-baseline gap-3"><b className="flex-1 text-[19px]">{t(s.bn, s.en)}</b><b className={`tnum text-[17px] ${ok === list.length ? 'text-leafdark' : 'text-sosdark'}`}>{n(ok)}/{n(list.length)}</b></span><span className="block text-[16px] text-soft">{t(s.howBn, s.howEn)}</span><span className="text-[15px] font-semibold underline">{t('পরীক্ষাগুলো দেখুন', 'Show the tests')}</span></summary>
            <ul lang={lang} className="mt-2 space-y-1 text-[15px]">{list.map(([x, k], i) => <li key={i} className="flex gap-2"><Icon name={k ? 'check' : 'cross'} size={17} className={`mt-0.5 ${k ? 'text-leafdark' : 'text-sosdark'}`} />{lang === 'bn' ? testBn(x) ?? x : x}</li>)}</ul></details>) })}</div>
        <p className="mt-4 text-soft">{t('শেষ চালানো', 'Last run')}: {n(T.madeAt.slice(0, 10))}. {t('আসল সিম, আসল বন্যা আর আসল উদ্ধারকারী দলের সাথে পরীক্ষা এখনো হয়নি।', 'Not yet tested with a real SIM card, a real flood or a real rescue team.')}</p>
      </section>
      <p className="mt-10 border-t border-line pt-4 text-soft">{t('পরীক্ষার কোড: scripts/evaluate.ts। যে কেউ আবার চালিয়ে একই ফল পাবেন।', 'Test code: scripts/evaluate.ts. Anyone can run it again and get the same numbers.')}</p>
    </Shell>
  )
}
