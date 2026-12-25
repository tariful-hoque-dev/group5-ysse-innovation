'use client'
import Link from 'next/link'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'
import { LangSwitch, Logo, useOnline } from './kit'
import { KeptLine } from './offline'
import { OutsideBar } from './outside'

/** The first screen: what ResQNet is, who does what in it, and the way in. The red button is above everything else, because a person in the water has no time for an account. */
export function Welcome({ onGuest }: { onGuest: () => void }) {
  const { t } = useLang(), on = useOnline()
  const roles = [
    ['user', t('ব্যবহারকারী', 'User'), t('SOS পাঠান, অবস্থা দেখুন, কাছের হাসপাতাল, ফায়ার স্টেশন আর আশ্রয়কেন্দ্র খুঁজুন।', 'Send an SOS, follow it, and find hospitals, fire stations and shelters near you.')],
    ['boat', t('স্বেচ্ছাসেবী', 'Volunteer'), t('কাছের SOS-এর খবর পান, কাজ নিন, পথ দেখে পৌঁছান। অ্যাডমিন যাচাই করার পর কাজ শুরু।', 'Hear about an SOS near you, take it, and find the way there. Work starts after an admin has checked you.')],
    ['shield', t('অ্যাডমিন', 'Admin'), t('কন্ট্রোল রুম থেকে সব SOS, দল আর ত্রাণ সামলান। এই অ্যাকাউন্ট এখান থেকে খোলা যায় না।', 'Runs every SOS, team and supply from the control room. This account cannot be made here.')],
  ] as const
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <a href="#in" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{t('লগইনে যান', 'Skip to the login')}</a>
      <OutsideBar />
      <header className="mx-auto flex w-full max-w-[1080px] items-center px-4 pt-[calc(10px+env(safe-area-inset-top))]"><Logo h={56} /><span className="flex-1" /><LangSwitch /></header>
      <main className="mx-auto grid w-full max-w-[1080px] flex-1 content-center items-start gap-x-14 gap-y-7 px-4 py-6 lg:grid-cols-[1fr_400px]">
        <div className="lg:py-4">
          <h1 className="max-w-[20ch] text-[27px] leading-tight font-bold text-deep sm:text-[36px]">{t('বন্যায় আটকে গেলে সাহায্য যেন পৌঁছায়', 'When a flood traps you, help should still reach you')}</h1>
          <p className="mt-2.5 max-w-[52ch] text-[17px] text-soft">{t('ResQNet বিপদে পড়া মানুষকে কন্ট্রোল রুম আর কাছের যাচাই করা স্বেচ্ছাসেবীর সাথে জোড়ে। ইন্টারনেট না থাকলে SOS ফোনে জমা থাকে, সংযোগ ফিরলে নিজে থেকেই যায়।', 'ResQNet connects people in danger with the control room and checked volunteers nearby. With no internet an SOS waits on the phone and goes by itself when the connection returns.')}</p>
        </div>
        <section id="in" className="card space-y-3 p-5 lg:row-span-2 lg:mt-4" aria-label={t('শুরু করুন', 'Get started')}>
          <Link href="/sos" className="btn btn-sos min-h-[60px] w-full text-[18px] font-bold"><Icon name="alert" size={24} />{t('এখনই বিপদে? SOS পাঠান', 'In danger now? Send an SOS')}</Link>
          <p className="text-center text-[14.5px] text-soft">{t('SOS পাঠাতে অ্যাকাউন্ট লাগে না', 'An SOS needs no account')}</p>
          <div className="!mt-5 border-t border-line pt-5"><Link href="/login" className="btn btn-main w-full">{t('লগইন', 'Log in')}</Link></div>
          <div className="grid grid-cols-2 gap-3"><Link href="/signup" className="btn !px-2">{t('সাইন আপ', 'Sign up')}</Link><Link href="/signup?as=volunteer" className="btn !px-2 leading-tight">{t('স্বেচ্ছাসেবী হোন', 'Volunteer')}</Link></div>
          <button type="button" className="press min-h-11 w-full rounded-sm font-semibold text-deep underline" onClick={onGuest}>{t('অ্যাকাউন্ট ছাড়া দেখুন', 'Continue without an account')}</button>
          {!on && <p role="status" className="flex items-center gap-2 text-[14.5px] text-warndark"><Icon name="nowifi" size={18} />{t('এখন ইন্টারনেট নেই। SOS লেখা যাবে, লগইন যাবে না।', 'No internet now. You can write an SOS, but not log in.')}</p>}
        </section>
        <ul className="rows max-w-[620px] border-y border-line">{roles.map(([icon, name, text]) => <li key={icon} className="flex gap-4 py-3.5"><Icon name={icon} size={26} className="mt-0.5 text-deep" /><div className="leading-snug"><h2 className="text-[17px] font-bold">{name}</h2><p className="mt-0.5 text-[15px] text-soft">{text}</p></div></li>)}</ul>
      </main>
      <footer className="mx-auto w-full max-w-[1080px] px-4 pb-[calc(16px+env(safe-area-inset-bottom))]"><div className="flex flex-wrap items-center gap-x-5 text-[15px] text-soft"><a className="press inline-flex min-h-11 items-center gap-1.5 font-bold text-sosdark" href="tel:999"><Icon name="phone" size={18} />{t('৯৯৯ জাতীয় জরুরি সেবা', '999 national emergency')}</a><Link className="inline-flex min-h-11 items-center" href="/numbers">{t('সব জরুরি নম্বর', 'All emergency numbers')}</Link><Link className="inline-flex min-h-11 items-center" href="/drill">{t('মহড়া', 'Drill')}</Link><Link className="inline-flex min-h-11 items-center" href="/about">{t('সীমাবদ্ধতা ও উৎস', 'Limits and sources')}</Link></div><KeptLine /></footer>
    </div>
  )
}
