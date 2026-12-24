'use client'
import type { ReactNode } from 'react'
import { useLang } from '@/lib/lang'
import type { MyHome } from '@/lib/store'
import { Icon } from './icons'

const NUMBER = process.env.NEXT_PUBLIC_SOS_NUMBER ?? ''
/** What a family can really do with no internet, in order, and what does not work yet. */
export function NoNet({ home }: { home: MyHome }) {
  const { t, n } = useLang(), sms = `${home.mode === 'drill' ? 'DRILL ' : ''}SOS ${home.code}`
  const steps: { icon: string; title: string; text: ReactNode }[] = [
    { icon: 'alert', title: t('এই অ্যাপ খুলে SOS চাপুন', 'Open this app and press SOS'), text: t('ইন্টারনেট ছাড়াও অ্যাপ খোলে। SOS এই ফোনে জমা থাকে, আর অ্যাপ খোলা রাখলে ইন্টারনেট এলেই নিজে যায়।', 'The app opens with no internet. The SOS stays on this phone and goes by itself when internet is back, if the app is open.') },
    { icon: 'qr', title: t('কেউ কাছে এলে QR দেখান', 'Show the QR to anybody who comes near'), text: t('SOS লেখার পর QR আসে। যে ফোনে ResQNet আছে, সেটি দিয়ে স্ক্যান করলে SOS ওই ফোনে উঠে যায়। ওই ফোন ইন্টারনেট পেলেই পৌঁছে যাবে।', 'The QR comes after you write the SOS. A phone that has ResQNet scans it and carries your SOS. It is delivered when that phone has internet.') },
    NUMBER
      ? { icon: 'sms', title: t('SMS চললে এই লেখাটি পাঠান', 'If SMS works, send these words'), text: <>{t('যেকোনো ফোন থেকে, বাটন ফোনও চলবে।', 'From any phone, a button phone too.')} <b className="tnum block text-[19px] text-ink select-all">{sms}</b>{t('এই নম্বরে:', 'To this number:')} <a className="tnum inline-flex min-h-11 items-center font-bold text-deep underline" href={`sms:${NUMBER}?body=${encodeURIComponent(sms)}`}>{NUMBER}</a></> }
      : { icon: 'phone', title: t('ফোন করা গেলে ৯৯৯', 'If calls work, call 999'), text: t('SMS দিয়ে SOS পাঠানো এখনো চালু হয়নি, কারণ কন্ট্রোল রুমের নম্বর বসানো হয়নি। তাই এখন SMS পাঠাবেন না।', 'Sending an SOS by SMS is not active yet, because the control room has no number. Please do not send an SMS now.') },
  ]
  return (
    <ol className="rows">
      {steps.map((s, i) => <li key={s.icon} className="flex items-start gap-3 px-4 py-3.5 text-left"><span aria-hidden className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-pale text-[14px] font-bold text-deep">{n(i + 1)}</span><div className="min-w-0 flex-1"><p className="font-semibold">{s.title}</p><div className="text-[15px] text-soft">{s.text}</div></div><Icon name={s.icon} size={22} className="mt-0.5 shrink-0 text-deep" /></li>)}
    </ol>
  )
}
