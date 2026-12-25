'use client'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { DATA, FACTS, OTHERS } from '@/data/sources'
import { useLang } from '@/lib/lang'
import { Diagram } from '@/ui/diagram'
import { Shell } from '@/ui/kit'

type Health = Record<'database' | 'gemini' | 'sms' | 'push' | 'mail' | 'number', boolean>
const Part = ({ title, children }: { title: string; children: ReactNode }) => <section className="card mt-5 grid gap-x-10 gap-y-3 p-4 sm:p-6 lg:grid-cols-[230px_1fr]"><h2 className="text-[20px] font-bold">{title}</h2><div className="min-w-0">{children}</div></section>
export default function About() {
  const { t, n } = useLang(), [h, setH] = useState<Health | null>(null)
  useEffect(() => { fetch('/api/health').then((r) => r.json()).then(setH).catch(() => {}) }, [])
  const on = (k: keyof Health) => (h ? (h[k] ? <b className="text-leafdark">{t('চালু', 'On')}</b> : <b className="text-sosdark">{t('বন্ধ', 'Off')}</b>) : <span className="text-soft">…</span>)
  const parts: [string, ReactNode, string][] = [
    [t('তথ্য জমা ও কন্ট্রোল রুম', 'Saving reports and the control room'), on('database'), ''],
    [t('SMS ফোন', 'SMS phone'), on('sms'), t('একটি Android ফোন SMS এগিয়ে দেয়। ফোনটি বন্ধ হলে অপারেটর হাতে বসান।', 'An Android phone passes on the SMS. If it stops, an operator pastes them.')],
    [t('Gemini দিয়ে লেখা পড়া', 'Reading text with Gemini'), on('gemini'), t('শুধু লেখা থেকে তথ্য আলাদা করে। বন্ধ থাকলে আমাদের নিজের নিয়ম কাজ করে। নাম আর ফোন নম্বর Gemini-তে যায় না।', 'Only picks details out of text. When it is off, our own rules do it. Names and phone numbers are never sent.')],
    [t('ফোনে নোটিফিকেশন', 'Phone notifications'), on('push'), ''],
    [t('ইমেইল', 'E-mail'), on('mail'), t('ইমেইল পৌঁছেছে কি না জানা যায় না, তাই “অজানা” দেখানো হয়।', 'We cannot know if an e-mail arrived, so it is shown as unknown.')],
    ['999', <b key="9">{t('যুক্ত নয়', 'Not connected')}</b>, t('মহড়ায় 999-এর কল আর ফেসবুকের পোস্ট বানানো (Simulated)। ', 'In the Drill, 999 calls and Facebook posts are Simulated.')],
    [t('স্যাটেলাইট SMS', 'Satellite SMS'), <b key="s">{t('পরীক্ষা করা হয়নি', 'Not tested')}</b>, t('আমাদের কাছে পরীক্ষার সুযোগ ছিল না।', 'We had no way to test it.')],
  ]
  const limits = [
    t('স্বেচ্ছাসেবীর নম্বর SMS দিয়ে যাচাই হয় না। একজন অ্যাডমিন ফোন করে কথা বলে তবে অনুমোদন দেন।', 'The number of a volunteer is not checked by SMS. An admin calls and talks to the person before saying yes.'),
    t('পথ দেখানোর পাতা শুধু জানা বন্ধ রাস্তা আর যাচাই করা প্লাবিত এলাকা এড়ায়। রাস্তায় নেমে নিজের চোখে দেখে এগোন।', 'The way to safety avoids only the closed roads and verified floods that we know of. Trust your own eyes on the road.'),
    t('সারা বাংলাদেশ থেকে SOS নেওয়া হয়, আর হাসপাতাল, ফায়ার স্টেশন, থানা ও আশ্রয়কেন্দ্রের তালিকা সারা দেশের। কিন্তু নিজের রাস্তার ম্যাপ আর তৈরি উদ্ধারকারী দল এখন শুধু ফেনীতে। এটি বন্যার জন্য বানানো।', 'An SOS is taken from all of Bangladesh, and the list of hospitals, fire stations, police and shelters covers the whole country. But our own road map and the prepared rescue teams are only in Feni for now. It is made for floods.'),
    t('কন্ট্রোল রুমের SMS ফোন এখনো যুক্ত হয়নি, তাই আসল SMS এখন আসে না। ৯৯৯-এর কল আর ফেসবুক পোস্ট একজন অপারেটর হাতে লেখেন।', 'The control room SMS phone is not connected yet, so a real SMS cannot arrive now. Calls to 999 and Facebook posts are typed in by an operator.'),
    t('অনেক নতুন ফোন থেকে একই মিথ্যা খবর এলে নির্ভরযোগ্যতার নম্বর বাড়তে পারে। তাই দল পাঠানোর আগে মানুষ যাচাই করেন।', 'If many new phones send the same lie, the reliability score can rise. That is why a person checks before a team is sent.'),
    t('ResQNet নিজে উদ্ধারকারী দল নয়। কোনো সরকারি সংস্থার সাথে এখনো চুক্তি হয়নি।', 'ResQNet is not a rescue team. There is no agreement with any government agency yet.'),
    t('টাওয়ার, ইন্টারনেট, স্যাটেলাইট, কাছের কোনো নৌকা, কিছুই না থাকলে একটি ফোন বার্তা পাঠাতে পারে না। তখন SOS ফোনে জমা থাকে।', 'With no tower, internet, satellite or boat nearby, a phone cannot send a message. The SOS then waits on the phone.'),
    t('নির্ভরযোগ্যতা আর অগ্রাধিকারের নম্বর একটি হিসাব, সত্যের প্রমাণ নয়। তাই কম নম্বরের SOS কখনো নিজে নিজে বাতিল হয় না, আর দল পাঠান একজন মানুষ।', 'The reliability and priority scores are estimates, not proof. A low score never cancels an SOS by itself, and a person sends every team.'),
    t('নৌকার পথ সোজা দাগে হিসাব করা, পানির নিচে কী আছে জানা যায় না। চালক শেষ সিদ্ধান্ত নেবেন।', 'Boat routes are straight lines. We cannot know what is under the water, so the crew has the last word.'),
    t('নীরবতা মানে বিপদ নয়। ফোনে চার্জ না থাকলেও মানুষ চুপ থাকে। তাই আমরা শুধু খোঁজ নিতে বলি।', 'Silence does not mean danger. A flat battery is silent too. So we only suggest checking.'),
    t('আসল উদ্ধারকারী দলের সাথে এখনো পরীক্ষা হয়নি। ফ্রি সার্ভারে সীমা আছে; আসল কাজে শক্তিশালী সার্ভার লাগবে।', 'It has not been tested with a real rescue team. We use free servers with limits; real use needs stronger ones.'),
  ]
  const phases = [
    [t('এখন', 'Now'), t('সারা দেশের SOS, উদ্ধার ফেনীতে, মহড়াসহ', 'SOS from the whole country, rescue in Feni, with a Drill')],
    [t('পাইলট', 'Pilot'), t('একটি উপজেলা, প্রশিক্ষিত স্বেচ্ছাসেবী, একটি উদ্ধারকারী সংস্থা। দরকার: অনুমতি, দুটি ফোন, প্রশিক্ষণ', 'One upazila, trained volunteers and one rescue partner. Needs: permission, two phones, training')],
    [t('সংযোগ', 'Connection'), t('999 ও FFWC-এর সাথে অফিসিয়াল সংযোগ, পেইড SMS গেটওয়ে, আশ্রয়কেন্দ্রে স্যাটেলাইট ইন্টারনেট। দরকার: চুক্তি ও বাজেট', 'Official links with 999 and FFWC, a paid SMS gateway, satellite internet at shelters. Needs: agreements and a budget')],
    [t('সারা দেশ', 'Whole country'), t('৬৪ জেলা, পরে ঘূর্ণিঝড়। দরকার: শক্তিশালী সার্ভার, ব্যাকআপ, স্বাধীন নিরাপত্তা পরীক্ষা', '64 districts, then cyclones. Needs: stronger servers, backups, an independent security review')],
  ]
  return (
    <Shell wide title={t('সীমাবদ্ধতা ও উৎস', 'Limits and sources')} back="/profile">
      <h1 className="max-w-[26ch] text-[26px] font-bold text-deep sm:text-[32px]">{t('যা পারি, যা পারি না', 'What it can and cannot do')}</h1>
      <p className="mt-3 max-w-[62ch] text-[19px]">{t('বিপদের সময় ভুল ভরসা ক্ষতি করে। তাই সীমাবদ্ধতাগুলো এখানে খোলাখুলি লেখা।', 'False trust does harm in an emergency. So the limits are written here in the open.')}</p>
      <Part title={t('সীমাবদ্ধতা', 'Limits')}><ul className="space-y-3 text-[18px]">{limits.map((x) => <li key={x} className="border-b border-line pb-3">{x}</li>)}</ul></Part>
      <Part title={t('এই মুহূর্তে কী চালু', 'What is on right now')}><dl>{parts.map(([k, v, x]) => <div key={k} className="grid grid-cols-[1fr_auto] gap-x-4 border-b border-line py-2.5"><dt className="font-semibold">{k}</dt><dd>{v}</dd>{x && <dd className="col-span-2 text-[15px] text-soft">{x}</dd>}</div>)}</dl></Part>
      <Part title={t('ভেতরে কীভাবে চলে', 'How it works inside')}><Diagram /></Part>
      <Part title={t('সমস্যাটা কত বড়', 'How big the problem is')}><ul className="space-y-4 text-[18px]">{FACTS.map((f) => <li key={f.url}>{t(f.bn, f.en)} <a className="text-[15px] font-semibold text-leafdark underline" href={f.url} target="_blank" rel="noreferrer">{f.from}</a></li>)}</ul></Part>
      <Part title={t('সাহায্য কেন দেরি হয়', 'Why help comes late')}><ul className="space-y-4 text-[18px]"><li><b>{t('যখন সবচেয়ে দরকার, তখনই নেটওয়ার্ক থাকে না।', 'The network fails when it is needed most.')}</b> {t('টাওয়ারের বিদ্যুৎ যায়, তাই সবচেয়ে বিপদের জায়গা চুপ হয়ে যায়।', 'Towers lose power, so the places in most danger go silent.')}</li><li><b>{t('খবর আছে, কিন্তু ছড়ানো।', 'The news exists, but it is scattered.')}</b> {t('একই বাড়ির খবর অনেকবার আসে, আর ঠিকানা অনেক সময় অস্পষ্ট।', 'One house is reported many times, and the place is often unclear.')}</li><li><b>{t('নৌকা কম, আর সবাই আলাদা চলে।', 'Boats are few, and each group works alone.')}</b> {t('কে কোথায় যাচ্ছে তা এক জায়গায় দেখা যায় না, তাই কোথাও দুই নৌকা যায়, কোথাও একটিও না।', 'Nobody sees in one place who is going where. Two boats reach one house and none reach another.')}</li></ul><p className="mt-3 text-[16px] text-soft">{t('উপরের সূত্রগুলো পড়ে এটি আমাদের বিশ্লেষণ।', 'This is our own analysis, from the sources above.')}</p></Part>
      <Part title={t('আগে যা আছে, তা থেকে কী শিখেছি', 'What we learned from what exists')}><div>{OTHERS.map((o) => <div key={o.name} className="border-b border-line py-4 first:pt-0"><h3 className="text-[21px] font-bold">{o.name}</h3><p className="mt-1"><span className="text-soft">{t('যা ভালো করে:', 'Does well:')}</span> {t(o.wellBn, o.wellEn)}</p><p className="mt-1"><span className="text-soft">{t('আমরা যা শিখেছি:', 'What we learned:')}</span> {t(o.learnBn, o.learnEn)}</p><a className="text-[15px] font-semibold text-leafdark underline" href={o.url} target="_blank" rel="noreferrer">{o.from}</a></div>)}<p className="mt-4 text-soft">{t('আমরা দাবি করি না যে এগুলোর কোনোটিতে এই সুবিধা নেই, বা আমরাই প্রথম।', 'We do not claim that any of these lacks a feature, or that we are the first.')}</p></div></Part>
      <Part title={t('তথ্যের উৎস', 'Data sources')}><div>{DATA.map((d) => <div key={d.en} className="border-b border-line py-3 first:pt-0"><p className="font-bold">{t(d.bn, d.en)}</p><p className="text-[16px]">{d.url ? <a className="font-semibold text-leafdark underline" href={d.url} target="_blank" rel="noreferrer">{d.from}</a> : d.from}{d.date && ` · ${n(d.date)}`}{d.terms && ` · ${d.terms}`}</p><p className="text-[16px] text-soft">{t(d.limitBn, d.limitEn)}</p></div>)}</div></Part>
      <Part title={t('আপনার তথ্য', 'Your data')}><ul className="list-disc space-y-2 pl-5 text-[18px]"><li>{t('নাম ও ফোন নম্বর শুধু কন্ট্রোল রুম আর যে দল আপনার কাছে যাচ্ছে তারা দেখে।', 'Names and phone numbers are seen only by the control room and the team coming to you.')}</li><li>{t('পাবলিক ম্যাপে কোনো মানুষের তথ্য থাকে না।', 'No personal details are shown to the public.')}</li><li>{t('অ্যাকাউন্ট খুললে নাম, মোবাইল নম্বর আর আপনার দেওয়া জায়গা জমা থাকে। শুধু আপনি আর অ্যাডমিন দেখেন। অ্যাকাউন্ট ছাড়াও SOS পাঠানো যায়।', 'An account keeps your name, mobile number and the place you gave. Only you and the admins see it. An SOS works without an account too.')}</li><li>{t('স্বেচ্ছাসেবীর জায়গা নেওয়া হয় শুধু তিনি রাজি হলে, কাজে থাকলে আর পাতা খোলা থাকলে। অন্যরা দেখেন প্রায় ১ কিলোমিটার ধরে।', 'The place of a volunteer is read only with consent, on duty and with the page open. Others see it to about 1 km.')}</li><li>{t('প্রতিটি সিদ্ধান্ত একটি খাতায় লেখা থাকে, যা কেউ মুছতে পারে না।', 'Every decision is written in a log that nobody can erase.')}</li></ul></Part>
      <Part title={t('আসল ব্যবহারের পথ', 'The way to real use')}><ol className="relative space-y-6">{phases.map(([k, v], i) => <li key={k} className="relative flex gap-4">{i < phases.length - 1 && <span aria-hidden className="absolute top-3 left-[11px] h-[calc(100%+24px)] w-[6px] bg-line" />}<span aria-hidden className={`relative mt-0.5 size-7 shrink-0 rounded-full border-[7px] bg-white ${i === 0 ? 'border-leaf' : 'border-line'}`} /><p className="text-[18px]"><b>{k}.</b> {v}</p></li>)}</ol><p className="mt-5 text-soft">{t('প্রথমটি ছাড়া সবই পরিকল্পনা, কাজ শেষ হয়নি।', 'All but the first are plans, not finished work.')}</p></Part>
      <p className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-[17px]"><Link className="inline-flex min-h-11 items-center font-bold text-leafdark underline" href="/results">{t('পরীক্ষার ফল', 'Test results')}</Link><Link className="inline-flex min-h-11 items-center font-bold text-leafdark underline" href="/drill">{t('মহড়া চালান', 'Try the Drill')}</Link><span className="text-soft">Next.js, Supabase, Leaflet, Gemini API, qrcode, jsQR, web-push, Anek Bangla (OFL)</span></p>
    </Shell>
  )
}
