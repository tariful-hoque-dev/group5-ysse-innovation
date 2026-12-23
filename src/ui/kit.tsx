'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { WATER_LABEL } from '@/core/score'
import type { Water } from '@/core/types'
import { useLang } from '@/lib/lang'
import { keepSending } from '@/lib/store'
import { Icon } from './icons'

export function useOnline() {
  const [on, set] = useState(true)
  useEffect(() => {
    const f = () => set(navigator.onLine)
    f(); addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  return on
}
export const Logo = ({ h = 60 }: { h?: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/logo.webp" alt="ResQNet" width={Math.round(h * 1.281)} height={h} style={{ height: h, width: 'auto' }} />
)
export function LangSwitch() {
  const { lang, setLang } = useLang()
  return (
    <button className="min-h-11 px-3 font-semibold underline decoration-leaf decoration-2 underline-offset-4" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} lang={lang === 'bn' ? 'en' : 'bn'}>
      {lang === 'bn' ? 'English' : 'বাংলা'}
    </button>
  )
}
const LINKS = [
  { href: '/', icon: 'alert', bn: 'সাহায্য চাই', en: 'Get help', sbn: 'সাহায্য', sen: 'Help' },
  { href: '/my', icon: 'clock', bn: 'আমার SOS', en: 'My SOS', sbn: 'আমার SOS', sen: 'My SOS' },
  { href: '/carry', icon: 'qr', bn: 'QR দিয়ে পাঠান', en: 'Send by QR', sbn: 'QR', sen: 'QR' },
  { href: '/register', icon: 'home', bn: 'পরিবার নিবন্ধন', en: 'Register home', sbn: 'নিবন্ধন', sen: 'Register' },
  { href: '/check', icon: 'check', bn: 'আমি ঠিক আছি', en: 'I am safe', sbn: 'ঠিক আছি', sen: 'I am safe' },
]
/** Frame for every public page. */
export function Shell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  const { t } = useLang(), path = usePathname(), on = useOnline()
  useEffect(() => { keepSending() }, [])
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{t('মূল অংশে যান', 'Skip to content')}</a>
      <p className="bg-deep px-4 py-2 text-center text-[15px] leading-snug text-white">
        {t('জরুরি হলে ', 'In an emergency, call ')}<a href="tel:999" className="font-bold underline underline-offset-2">{t('৯৯৯', '999')}</a>
        {t(' নম্বরে ফোন করুন। ResQNet এখনো কোনো সরকারি উদ্ধারকারী দলের সাথে যুক্ত নয়।', '. ResQNet is not yet connected to any government rescue team.')}
      </p>
      <header className="mx-auto flex w-full max-w-[1180px] items-center justify-between gap-3 px-4 pt-3 pb-2">
        <Link href="/" aria-label="ResQNet"><Logo /></Link>
        <nav aria-label={t('মূল মেনু', 'Main menu')} className="hidden gap-1 md:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined}
              className={`px-3 py-2 font-semibold ${path === l.href ? 'text-deep underline decoration-leaf decoration-[3px] underline-offset-8' : 'text-soft hover:text-deep'}`}>{t(l.bn, l.en)}</Link>
          ))}
        </nav>
        <LangSwitch />
      </header>
      {!on && (
        <p role="status" className="mx-auto mb-2 flex w-full max-w-[1180px] items-center gap-2 px-4 text-[15px] font-semibold text-ink">
          <Icon name="nowifi" size={20} /> {t('ইন্টারনেট নেই। সব কিছু এই ফোনে জমা থাকবে।', 'No internet. Everything stays saved on this phone.')}
        </p>
      )}
      <main id="main" className={`mx-auto w-full flex-1 px-4 pb-10 md:pb-16 ${wide ? 'max-w-[1180px]' : 'max-w-[720px]'}`}>{children}</main>
      <footer className="border-t border-line max-md:pb-16">
        <div className="mx-auto flex max-w-[1180px] flex-wrap gap-x-6 gap-y-1 px-4 py-5 text-[15px] text-soft"><FootLinks /></div>
      </footer>
      <nav aria-label={t('নিচের মেনু', 'Bottom menu')} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t-2 border-deep bg-white md:hidden">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined}
            aria-label={t(l.bn, l.en)} className={`thin flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[14px] leading-tight font-semibold ${path === l.href ? 'bg-deep text-white' : 'text-deep'}`}>
            <Icon name={l.icon} size={21} />{t(l.sbn, l.sen)}
          </Link>
        ))}
      </nav>
    </div>
  )
}
export function FootLinks() {
  const { t } = useLang()
  return <>
    <Link className="py-1.5 hover:text-deep hover:underline" href="/control">{t('কন্ট্রোল রুম', 'Control room')}</Link>
    <Link className="py-1.5 hover:text-deep hover:underline" href="/team">{t('উদ্ধারকারী দল', 'Rescue teams')}</Link>
    <Link className="py-1.5 hover:text-deep hover:underline" href="/drill">{t('মহড়া', 'Drill')}</Link>
    <Link className="py-1.5 hover:text-deep hover:underline" href="/results">{t('পরীক্ষার ফল', 'Test results')}</Link>
    <Link className="py-1.5 hover:text-deep hover:underline" href="/about">{t('সীমাবদ্ধতা ও উৎস', 'Limits and sources')}</Link>
  </>
}

const LEVEL_Y = [300, 286, 248, 208, 168, 46]
/** A river gauge with a person beside it. Pointing at your own body is faster than reading a form. */
export function WaterGauge({ value, onChange, compact = false }: { value: Water; onChange: (w: Water) => void; compact?: boolean }) {
  const { say, t, n } = useLang(), y = value == null ? 300 : LEVEL_Y[value], danger = (value ?? 0) >= 4
  return (
    <div className="flex items-stretch gap-0">
      <svg viewBox="0 0 220 312" className={`${compact ? 'w-[42%]' : 'w-[46%]'} shrink-0`} role="img" aria-label={value == null ? t('পানির উচ্চতা বাছাই হয়নি', 'Water level not chosen') : say(WATER_LABEL[value])}>
        <defs><clipPath id="gauge"><rect x="0" y="0" width="220" height="312" /></clipPath></defs>
        <g fill="none" stroke="#014c2b" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <path d="M4 92L106 24l108 68" /><path d="M22 84v216M204 86v214" /><path d="M28 104h112" strokeWidth="2" opacity=".35" />
        </g>
        {/* the person */}
        <g fill="#014c2b">
          <circle cx="92" cy="133" r="16" />
          <path d="M92 154c-16 0-23 9-24 22l-4 40a6 6 0 0 0 12 2l4-32v112a7 7 0 0 0 14 0v-48h-4 8v48a7 7 0 0 0 14 0V186l4 32a6 6 0 0 0 12-2l-4-40c-1-13-8-22-24-22z" />
        </g>
        {/* the staff gauge */}
        <g>
          <rect x="146" y="52" width="24" height="248" fill="#fff" stroke="#014c2b" strokeWidth="2.500" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => <rect key={k} x={k % 2 ? 158 : 146} y={52 + k * 24.800} width="12" height="12.400" fill="#014c2b" />)}
          {[1, 2, 3].map((k) => <text key={k} x="176" y={304 - k * 58} fontSize="17" fontWeight="700" fill="#014c2b">{n(k)}</text>)}
        </g>
        <g clipPath="url(#gauge)" style={{ transform: `translateY(${y}px)`, transition: 'transform .45s cubic-bezier(.3,1.2,.5,1)' }}>
          <path className="swell" d="M-20 6q12-9 24 0t24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0V330H-20z" fill={danger ? '#2b8577' : '#58b3a4'} opacity=".72" />
        </g>
        <path d="M0 302h220" stroke="#014c2b" strokeWidth="5" />
      </svg>
      <div role="radiogroup" aria-label={t('পানি কোথায় উঠেছে?', 'Where is the water?')} className="flex flex-1 flex-col-reverse">
        {WATER_LABEL.map((w, k) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(value === k ? null : (k as Water))}
            className={`flex min-h-[46px] flex-1 items-center gap-2 border-b border-line px-3 text-left text-[19px] font-semibold ${value === k ? (k >= 4 ? 'bg-sos text-white' : 'bg-deep text-white') : 'hover:bg-mist'} ${k === 5 ? 'border-t' : ''}`}>
            <span className="flex-1">{say(w)}</span>{value === k && <Icon name="check" size={20} />}
          </button>
        ))}
      </div>
    </div>
  )
}
export function Stepper({ label, icon, value, onChange, max = 99 }: { label: string; icon: string; value: number; onChange: (n: number) => void; max?: number }) {
  const { n, t } = useLang()
  return (
    <div className="flex items-center gap-2 border-b border-line py-1.5">
      <Icon name={icon} className="text-deep" /><span className="flex-1 font-semibold">{label}</span>
      <button type="button" className="grid size-12 place-items-center rounded border-[1.5px] border-deep text-deep" aria-label={`${label}: ${t('কমান', 'less')}`} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - 1))}><Icon name="minus" /></button>
      <output className="tnum w-9 text-center text-[22px] font-bold" aria-live="polite">{n(value)}</output>
      <button type="button" className="grid size-12 place-items-center rounded border-[1.5px] border-deep bg-deep text-white" aria-label={`${label}: ${t('বাড়ান', 'more')}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}><Icon name="plus" /></button>
    </div>
  )
}
export type Stop = { label: string; note?: string; state: 'done' | 'now' | 'next' | 'bad' }
/** The ribbon and ring from our logo, used as the honest path of one report. */
export function Track({ stops }: { stops: Stop[] }) {
  return (
    <ol className="relative">
      {stops.map((s, k) => (
        <li key={k} className="relative flex gap-4 pb-6 last:pb-0">
          {k < stops.length - 1 && <span aria-hidden className={`absolute top-3 left-[11px] h-full w-[6px] ${s.state === 'done' && stops[k + 1].state !== 'next' ? 'bg-leaf' : 'bg-line'}`} />}
          <span aria-hidden className={`relative mt-0.5 size-7 shrink-0 rounded-full border-[7px] bg-white ${s.state === 'done' ? 'border-leaf' : s.state === 'now' ? 'border-deep' : s.state === 'bad' ? 'border-sos' : 'border-line'}`} />
          <div><p className={`text-[18px] leading-snug font-semibold ${s.state === 'next' ? 'text-soft' : ''}`}>{s.label}</p>{s.note && <p className="text-[15px] text-soft">{s.note}</p>}</div>
        </li>
      ))}
    </ol>
  )
}
export const Note = ({ tone = 'info', children }: { tone?: 'info' | 'bad' | 'good'; children: ReactNode }) => (
  <p role={tone === 'bad' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded px-3 py-2.5 text-[16px] ${tone === 'bad' ? 'bg-blush text-sosdark' : tone === 'good' ? 'bg-pale' : 'bg-mist'}`}>
    <Icon name={tone === 'bad' ? 'alert' : tone === 'good' ? 'check' : 'drop'} size={20} className="mt-0.5" /><span>{children}</span>
  </p>
)
/** Drill numbers are made up but could belong to somebody, so they can never be dialled. */
export function Call({ to, mode, label, className = 'btn btn-small' }: { to: string; mode: string; label?: string; className?: string }) {
  const { n, t } = useLang(), size = className.includes('btn-small') ? 18 : 24
  return mode === 'drill'
    ? <span className={`${className} cursor-default border-dashed text-soft`}><Icon name="phone" size={size} />{label ?? n(to)}<span className="text-[13px] font-normal">{t('বানানো নম্বর', 'made-up number')}</span></span>
    : <a className={className} href={`tel:${to}`}><Icon name="phone" size={size} />{label ?? n(to)}</a>
}
