'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ROLE_LABEL } from '@/core/account'
import { fitPeople, leastPeople } from '@/core/people'
import { WATER_LABEL } from '@/core/score'
import type { Water } from '@/core/types'
import { useLang } from '@/lib/lang'
import { signOut, useAccount } from '@/lib/account'
import { keepSending, kvGet } from '@/lib/store'
import { hop, usePlace } from '@/lib/tab'
import { useUnread } from '@/lib/citizen'
import { useMode } from '@/lib/usemode'
import { Icon } from './icons'
import { menuOf, MORE, PARENT } from './nav'
import { OutsideBar } from './outside'
import { SceneBand, ScenePanel } from './scene'
import { Ask } from './sheet'

export function useOnline() {
  const [on, set] = useState(true)
  useEffect(() => {
    const f = () => set(navigator.onLine)
    f(); addEventListener('online', f); addEventListener('offline', f)
    return () => { removeEventListener('online', f); removeEventListener('offline', f) }
  }, [])
  return on
}
export const Logo = ({ h = 44, lazy = false }: { h?: number; lazy?: boolean }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src="/logo.webp" loading={lazy ? 'lazy' : undefined} alt="ResQNet" width={Math.round(h * 1.281)} height={h} style={{ height: h, width: 'auto' }} />
)
/** `short` is for a full header: on a narrow phone only the sign is shown, the name stays for screen readers. */
export function LangSwitch({ short }: { short?: boolean }) {
  const { lang, setLang } = useLang()
  return (
    <button className="press flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[15px] font-semibold text-deep max-md:shrink-0" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} lang={lang === 'bn' ? 'en' : 'bn'}>
      <Icon name="globe" size={19} /><span className={short ? 'max-[480px]:sr-only' : ''}>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
    </button>
  )
}
function Bell() {
  const { t, n } = useLang(), k = useUnread()
  return <Link href="/alerts" className="btn-icon press text-ink" aria-label={k ? t(`নোটিফিকেশন, ${n(k)}টি নতুন`, `Notifications, ${k} new`) : t('নোটিফিকেশন', 'Notifications')}><span className="relative"><Icon name="bell" size={23} />{k > 0 && <span className="tnum absolute -top-1.5 left-3 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-white bg-sos px-0.5 text-[11px] leading-none font-bold text-white">{n(Math.min(k, 9))}</span>}</span></Link>
}
type ShellProps = { children: ReactNode; title?: string; back?: string; wide?: boolean; full?: boolean; actions?: ReactNode; /** The line under the title on the login, sign-up and password pages. These pages have the picture and no side menu. */ intro?: string }
/** The whole menu of one person. On a wide screen it stands on the left, on a phone it slides in from the side. */
export function Menu({ onGo, small = false, extra }: { onGo?: () => void; small?: boolean; extra?: ReactNode }) {
  const { t } = useLang(), path = usePathname(), at = usePlace(path), me = useAccount(), [mode] = useMode(), { all } = menuOf(me?.role), here = PARENT[at] ?? PARENT[path] ?? at, [out, setOut] = useState<'' | 'out' | 'late'>('')
  const row = `press relative flex min-h-[46px] w-full items-center gap-3 rounded px-3 text-left text-[15.5px] leading-tight ${small ? 'md:min-h-[58px] md:flex-col md:justify-center md:gap-1 md:px-1 md:text-center md:text-[11.5px] xl:min-h-[46px] xl:flex-row xl:justify-start xl:gap-3 xl:px-3 xl:text-left xl:text-[15.5px]' : ''}`
  // A part of a page that has no line of its own still lights up the page.
  const now = all.some((x) => x.href === here) ? here : path
  return <>
    <ul className="space-y-0.5">
      {all.map((l) => { const cur = now === l.href, sos = l.href === '/sos'; return <li key={l.href}><Link href={l.href + (mode === 'drill' && !l.href.startsWith('/control') && !l.href.startsWith('/team') ? `${l.href.includes('?') ? '&' : '?'}mode=drill` : '')} aria-current={cur ? 'page' : undefined} onClick={(e) => { hop(e, l.href); onGo?.() }} className={`${row} ${cur ? 'bg-pale font-bold text-deep' : sos ? 'font-bold text-sosdark hover:bg-blush' : 'font-medium text-ink hover:bg-mist'}`}><Icon name={l.icon} size={21} className={cur ? '' : sos ? 'text-sos' : 'text-soft'} /><span>{t(l.bn, l.en)}</span></Link></li> })}
      {extra}
      <li>{me ? <button type="button" className={`${row} font-medium text-ink hover:bg-mist`} onClick={async () => setOut(((await kvGet<unknown[]>('todo')) ?? []).length ? 'late' : 'out')}><Icon name="exit" size={21} className="text-soft" /><span>{t('লগ আউট', 'Log out')}</span></button>
        : me === null && <Link href="/login" onClick={onGo} className={`${row} font-bold text-deep hover:bg-mist`}><Icon name="key" size={21} /><span>{t('লগইন বা সাইন আপ', 'Log in or sign up')}</span></Link>}</li>
    </ul>
    <div className={`mt-3 border-t border-line pt-2 ${small ? 'md:hidden xl:block' : ''}`}>{MORE.map((l) => <Link key={l.href} href={l.href} onClick={onGo} className="press flex min-h-10 items-center rounded px-3 text-[14.5px] text-soft hover:text-ink">{t(l.bn, l.en)}</Link>)}</div>
    <Ask open={!!out} onClose={() => setOut('')} title={t('লগ আউট করবেন?', 'Log out?')} text={out === 'late' ? t('কিছু আপডেট এখনো পাঠানো হয়নি। বের হলে সেগুলো হারিয়ে যাবে।', 'Some updates are not sent yet. They are lost if you log out.') : t('এই ফোনে জমা থাকা SOS আর পরিবারের তথ্য থেকে যাবে।', 'The SOS and the family saved on this phone stay here.')} yes={t('লগ আউট', 'Log out')} onYes={() => void signOut()} />
  </>
}
/** The menu of a phone. It is a dialog, so the keyboard and a screen reader stay inside until it is closed. */
export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useLang(), me = useAccount()
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  return (
    <dialog ref={ref} className="drawer" aria-label={t('মেনু', 'Menu')} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      {open && <div className="flex min-h-full flex-col p-3">
        <div className="mb-2 flex items-center gap-2"><Logo h={46} /><span className="flex-1" /><LangSwitch /><button type="button" className="btn-icon press" onClick={onClose} aria-label={t('মেনু বন্ধ করুন', 'Close the menu')}><Icon name="cross" size={20} /></button></div>
        {me && <p className="mb-2 flex items-center gap-3 rounded bg-mist px-3 py-2.5"><Icon name="user" className="text-deep" /><span className="min-w-0 leading-snug"><b className="block truncate">{me.name}</b><span className="block text-[14px] text-soft">{t(ROLE_LABEL[me.role].bn, ROLE_LABEL[me.role].en)}</span></span></p>}
        {children}
      </div>}
    </dialog>
  )
}
/** The menu on the left of a wide screen: symbols on a tablet, words on a computer. */
export function SideBar() {
  const { t } = useLang(), me = useAccount(), first = menuOf(me?.role).all[0].href
  return (
    <div className="fixed inset-y-0 left-0 z-40 hidden w-[92px] flex-col border-r border-line bg-white pt-3 md:flex xl:w-[244px]">
      <Link href={first} aria-label="ResQNet" className="mb-3 flex shrink-0 justify-center xl:justify-start xl:pl-6"><Logo h={58} lazy /></Link>
      <nav aria-label={t('মূল মেনু', 'Main menu')} className="thin min-h-0 flex-1 overflow-y-auto px-1.5 pb-4 xl:px-3"><Menu small /></nav>
    </div>
  )
}
/** Five places at the bottom of a phone. */
export function BottomBar() {
  const { t } = useLang(), path = usePathname(), at = usePlace(path), me = useAccount(), { bar, all, kind } = menuOf(me?.role), here = PARENT[at] ?? PARENT[path] ?? (all.some((x) => x.href === at) ? at : path), [mode] = useMode(), q = mode === 'drill' && kind === 'user' ? '?mode=drill' : ''
  return (
    <nav aria-label={t('নিচের মেনু', 'Quick menu')} className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto grid h-16 max-w-[520px] grid-cols-5">
        {bar.map((l) => { const cur = here === l.href, sos = kind === 'user' && l.href === '/sos', [bn, en] = l.short ?? [l.bn, l.en]; return (
          <li key={l.href}><Link href={l.href + (l.href.includes('?') ? '' : q)} aria-current={cur ? 'page' : undefined} onClick={(e) => hop(e, l.href)} className={`press flex h-full flex-col items-center justify-center gap-1 text-[12.5px] leading-none ${cur ? 'font-bold text-deep' : 'font-medium text-soft'} ${sos ? 'font-bold !text-sosdark' : ''}`}>
            <span className={`grid h-8 w-14 place-items-center rounded-full ${sos ? 'bg-sos text-white' : cur ? 'bg-pale' : ''}`}><Icon name={l.icon} size={22} /></span>{t(bn, en)}
          </Link></li>) })}
      </ul>
    </nav>
  )
}
/** The frame of the app: top bar, one page, and the menu. Five places are at the bottom of a phone, and all of them behind the button at the top. */
export function Shell({ children, title, back, wide = false, full = false, actions, intro }: ShellProps) {
  const { t } = useLang(), path = usePathname(), at = usePlace(path), on = useOnline(), go = useRouter(), me = useAccount(), { all } = menuOf(me?.role), first = all[0].href, top = all.some((x) => x.href.split('?')[0] === path), [menu, setMenu] = useState(false)
  useEffect(() => { keepSending() }, [])
  return (
    <div className={`${intro ? 'split:pl-[57%]' : 'md:pl-[92px] xl:pl-[244px]'} ${full ? 'flex h-dvh flex-col overflow-hidden' : 'flex min-h-dvh flex-col'}`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{t('মূল অংশে যান', 'Skip to content')}</a>
      {intro && <ScenePanel />}
      <header className={`sticky top-0 z-40 shrink-0 border-b border-line bg-white pt-[env(safe-area-inset-top)] ${intro ? 'split:border-0 split:bg-mist' : ''}`}>
        <div className={`mx-auto flex h-14 w-full items-center gap-0.5 px-1.5 ${full ? '' : intro ? 'max-w-[704px] split:h-[72px] split:max-w-none split:px-6' : wide ? 'max-w-[1144px]' : 'max-w-[704px]'}`}>
          <button type="button" className={`btn-icon press ${intro ? 'split:!hidden' : 'md:!hidden'} ${title && !top ? 'max-[339px]:!hidden' : ''}`} aria-label={t('মেনু', 'Menu')} aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" /></button>
          {title ? <>
            {intro && <><Link href={back ?? '/'} className="press hidden min-h-11 items-center gap-2 rounded-sm px-2 text-[16px] font-semibold text-deep split:flex"><Icon name="back" size={20} />{back === '/login' ? t('লগইন', 'Log in') : t('হোম', 'Home')}</Link><span className="hidden flex-1 split:block" /></>}
            {!top && <button className={`btn-icon press max-md:!w-10 ${intro ? 'split:!hidden' : ''}`} aria-label={t('পেছনে', 'Back')} onClick={() => { if (history.length > 1 && document.referrer.startsWith(location.origin)) go.back(); else go.push(back ?? first) }}><Icon name="back" /></button>}
            <h1 className={`min-w-0 flex-1 truncate text-[19px] font-semibold [text-wrap:nowrap] max-[339px]:text-[16px] max-[339px]:leading-tight max-[339px]:!whitespace-normal ${intro ? 'split:hidden' : top ? 'md:pl-2' : ''}`}>{title}</h1>
          </> : <div className="flex-1"><Link href={first} aria-label="ResQNet" className="inline-block md:hidden"><Logo h={42} /></Link></div>}
          {actions}{title && <a href="tel:999" aria-label={t('জাতীয় জরুরি সেবা ৯৯৯ এ ফোন করুন', 'Call 999, the national emergency service')} className="press flex min-h-11 shrink-0 items-center gap-1.5 rounded-sm px-2 text-[16px] font-bold text-sosdark"><Icon name="phone" size={18} />{t('৯৯৯', '999')}</a>}<span className={title && !intro ? 'max-sm:hidden' : ''}><LangSwitch short={!!intro} /></span>{path !== '/alerts' && (intro ? <span className="max-sm:hidden split:hidden"><Bell /></span> : <Bell />)}
        </div>
        {!on && <p role="status" className="flex items-center justify-center gap-2 bg-ink px-4 py-1.5 text-center text-[14px] font-medium text-white"><Icon name="nowifi" size={17} />{t('ইন্টারনেট নেই। সব কিছু এই ফোনে জমা থাকবে।', 'No internet. Everything stays saved on this phone.')}</p>}
        <OutsideBar />
      </header>
      {intro && <SceneBand />}
      {full ? <main id="main" className="relative min-h-0 flex-1 max-md:mb-[var(--nav)]">{children}</main>
        : <main id="main" key={path} className={`rise mx-auto w-full flex-1 px-4 pt-4 pb-10 max-md:pb-[calc(var(--nav)+24px)] ${wide ? 'max-w-[1144px]' : 'max-w-[704px]'} ${intro ? 'split:flex split:max-w-[492px] split:flex-col split:justify-center' : ''}`}>
          {intro && <div className="mb-5 hidden split:block"><h1 className="text-[31px] leading-tight font-bold">{title}</h1><p className="mt-1 text-[17px] text-soft">{intro}</p></div>}
          {children}
        </main>}
      {!intro && <SideBar />}
      <BottomBar />
      <Drawer open={menu} onClose={() => setMenu(false)}><Menu onGo={() => setMenu(false)} /></Drawer>
    </div>
  )
}
export const FOOT = [
  { href: '/drill', icon: 'play', bn: 'মহড়া', en: 'Drill' },
  { href: '/control', icon: 'list', bn: 'কন্ট্রোল রুম', en: 'Control room' },
  { href: '/team', icon: 'boat', bn: 'উদ্ধারকারী দল', en: 'Rescue teams' },
  { href: '/results', icon: 'chart', bn: 'পরীক্ষার ফল', en: 'Test results' },
  { href: '/about', icon: 'info', bn: 'সীমাবদ্ধতা ও উৎস', en: 'Limits and sources' },
]
/** A titled group of things that belong together. */
export function Section({ title, note, action, children, className = '' }: { title: string; note?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={className}><div className="mb-2 flex min-h-8 items-end gap-3"><div className="flex-1"><h2 className="text-[17px] font-bold">{title}</h2>{note && <p className="text-[14.5px] text-soft">{note}</p>}</div>{action}</div>{children}</section>
}
/** A card with its title inside, so cards that stand side by side start and end on the same line. */
export function Panel({ title, note, action, children, className = '' }: { title: string; note?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}><div className="flex min-h-[52px] items-center gap-3 px-4 pt-2.5 pb-1.5"><div className="min-w-0 flex-1"><h2 className="text-[17px] font-bold">{title}</h2>{note && <p className="text-[14px] leading-snug text-soft">{note}</p>}</div>{action}</div>{children}</section>
}
/** One line of a list: icon, text, and something on the right. */
export function Row({ icon, title, text, end, href, onClick, tone = 'text-deep' }: { icon: string; title: ReactNode; text?: ReactNode; end?: ReactNode; href?: string; onClick?: () => void; tone?: string }) {
  const c = 'press flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left first:rounded-t last:rounded-b'
  const x = <><Icon name={icon} size={23} className={tone} /><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium">{title}</span>{text && <span className="block text-[14.5px] text-soft">{text}</span>}</span>{end ?? ((href || onClick) && <Icon name="next" size={18} className="text-[#8b97a5]" />)}</>
  return href ? (/^(tel|https?):/.test(href) ? <a className={c} href={href}>{x}</a> : <Link className={c} href={href}>{x}</Link>) : onClick ? <button type="button" className={c} onClick={onClick}>{x}</button> : <div className={c.replace('press ', '')}>{x}</div>
}
const TONE = { red: 'bg-blush text-sosdark', amber: 'bg-sand text-warndark', green: 'bg-pale text-leafdark', grey: 'bg-[#edf0f4] text-soft', solid: 'bg-deep text-white' }
export type Tone = keyof typeof TONE
export const Tag = ({ tone = 'grey', children }: { tone?: Tone; children: ReactNode }) => <span className={`inline-flex shrink-0 items-center rounded-sm px-2 py-0.5 text-[13.5px] font-semibold ${TONE[tone]}`}>{children}</span>
export const Bones = ({ rows = 3 }: { rows?: number }) => <div className="card space-y-3 p-4" aria-hidden>{Array.from({ length: rows }, (_, k) => <div key={k} className="flex items-center gap-3"><div className="bone size-9" /><div className="flex-1 space-y-2"><div className="bone h-3.5 w-2/3" /><div className="bone h-3 w-2/5" /></div></div>)}</div>
export const Empty = ({ icon, title, text, children }: { icon: string; title: string; text?: string; children?: ReactNode }) => <div className="card flex flex-col items-center px-6 py-9 text-center"><Icon name={icon} size={34} className="text-[#8b97a5]" /><p className="mt-3 text-[17px] font-semibold">{title}</p>{text && <p className="mt-1 max-w-[38ch] text-soft">{text}</p>}{children && <div className="mt-5 w-full max-w-[320px]">{children}</div>}</div>
export function DrillBar({ text }: { text: string }) {
  const { t } = useLang()
  // A plain link on purpose: leaving the Drill loads the page fresh.
  return <div className="mb-4 overflow-hidden rounded border border-deep bg-white"><div className="tape" /><p className="flex items-center gap-3 px-3 py-1 text-[15px] font-semibold"><span className="flex-1 py-1">{text}</span><a href="?" className="press grid min-h-11 shrink-0 place-items-center rounded-sm px-2 text-deep underline">{t('মহড়া ছাড়ুন', 'Leave')}</a></p></div>
}

const LEVEL_Y = [300, 286, 248, 208, 168, 46]
/** A river gauge with a person beside it. Pointing at your own body is faster than reading a form. */
export function WaterGauge({ value, onChange, compact = false }: { value: Water; onChange: (w: Water) => void; compact?: boolean }) {
  const { say, t, n } = useLang(), y = value == null ? 300 : LEVEL_Y[value], danger = (value ?? 0) >= 4
  return (
    <div className="flex items-stretch gap-0">
      <svg viewBox="0 0 220 312" className={`${compact ? 'w-[42%]' : 'w-[46%]'} shrink-0`} role="img" aria-label={value == null ? t('পানির উচ্চতা বাছাই হয়নি', 'Water level not chosen') : say(WATER_LABEL[value])}>
        <defs><clipPath id="gauge"><rect x="0" y="0" width="220" height="312" /></clipPath></defs>
        <g fill="none" stroke="#25405a" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <path d="M4 92L106 24l108 68" /><path d="M22 84v216M204 86v214" /><path d="M28 104h112" strokeWidth="2" opacity=".35" />
        </g>
        {/* the person */}
        <g fill="#25405a">
          <circle cx="92" cy="133" r="16" />
          <path d="M92 154c-16 0-23 9-24 22l-4 40a6 6 0 0 0 12 2l4-32v112a7 7 0 0 0 14 0v-48h-4 8v48a7 7 0 0 0 14 0V186l4 32a6 6 0 0 0 12-2l-4-40c-1-13-8-22-24-22z" />
        </g>
        {/* the staff gauge */}
        <g>
          <rect x="146" y="52" width="24" height="248" fill="#fff" stroke="#25405a" strokeWidth="2.500" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => <rect key={k} x={k % 2 ? 158 : 146} y={52 + k * 24.800} width="12" height="12.400" fill="#25405a" />)}
          {[1, 2, 3].map((k) => <text key={k} x="176" y={304 - k * 58} fontSize="17" fontWeight="700" fill="#25405a">{n(k)}</text>)}
        </g>
        <g clipPath="url(#gauge)" style={{ transform: `translateY(${y}px)`, transition: 'transform .45s cubic-bezier(.3,1.2,.5,1)' }}>
          <path className="swell" d="M-20 6q12-9 24 0t24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0 24 0V330H-20z" fill={danger ? '#2b7ba6' : '#6fb7dc'} opacity=".72" />
        </g>
        <path d="M0 302h220" stroke="#25405a" strokeWidth="5" />
      </svg>
      <div role="radiogroup" onKeyDown={(e) => radioKeys(e, true)} aria-label={t('পানি কোথায় উঠেছে?', 'Where is the water?')} className="flex flex-1 flex-col-reverse">
        {WATER_LABEL.map((w, k) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(value === k ? null : (k as Water))}
            className={`press flex min-h-[44px] flex-1 items-center gap-2 rounded-sm px-3 text-left text-[16.5px] ${value === k ? (k >= 4 ? 'bg-sos font-bold text-white' : 'bg-deep font-bold text-white') : 'bg-mist font-medium'} ${k ? 'mb-1' : ''}`}>
            <span className="flex-1">{say(w)}</span>{value === k && <Icon name="check" size={20} />}
          </button>
        ))}
      </div>
    </div>
  )
}
/** Arrow keys move between the choices of a group, as people who use a keyboard or a screen reader expect. */
export function radioKeys(e: React.KeyboardEvent<HTMLElement>, upIsMore = false) {
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: upIsMore ? -1 : 1, ArrowUp: upIsMore ? 1 : -1 }[e.key]
  if (!step) return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')], k = all.indexOf(document.activeElement as HTMLElement), next = all[(k + step + all.length) % all.length]
  if (k < 0 || !next) return
  e.preventDefault(); next.focus(); if (next.getAttribute('aria-checked') !== 'true') next.click()
}
const BN = '০১২৩৪৫৬৭৮৯'
/**
 * A number you can type, in Bangla or English digits, with minus and plus beside it for small changes. It never leaves min and max.
 * A button at its end stays there, turns grey, and says why when it is pressed, so nobody thinks it is broken.
 */
export function Stepper({ label, icon, value, onChange, min = 0, max = 500, soft = 0, low, high }: { label: string; icon?: string; value: number; onChange: (n: number) => void; min?: number; max?: number; /** Below this, typing waits until the person is done: on the way to 12 the field says 1. */ soft?: number; /** Why it cannot be smaller. */ low?: string; /** Why it cannot be larger. */ high?: string }) {
  const { n, t } = useLang(), id = useId(), [typing, setTyping] = useState<string | null>(null), [end, setEnd] = useState<'' | 'low' | 'high'>(''), held = useRef<number | null>(null)
  const top = Math.max(min, max), why = end === 'low' && value <= min ? low ?? '' : end === 'high' && value >= top ? high ?? t(`সর্বোচ্চ ${n(top)}`, `${top} at most`) : ''
  const go = (x: number) => { held.current = null; setEnd(x < min ? 'low' : x > top ? 'high' : ''); const v = Math.min(top, Math.max(min, x)); if (v !== value) onChange(v) }
  const type = (d: string) => { if (d ? Number(d) < soft : soft) held.current = d ? Number(d) : null; else go(Number(d)) }
  const settle = () => { if (held.current != null) go(held.current) }
  const button = (d: -1 | 1) => <button type="button" className="btn-icon press !size-11 shrink-0 border border-[#b9c5d1] bg-white text-deep aria-disabled:border-line aria-disabled:bg-mist aria-disabled:text-[#8a97a5]" aria-label={`${label}: ${d < 0 ? t('কমান', 'less') : t('বাড়ান', 'more')}`} aria-disabled={d < 0 ? value <= min : value >= top} onClick={() => go(value + d)}><Icon name={d < 0 ? 'minus' : 'plus'} /></button>
  return (
    <div className="border-b border-line py-2 last:border-0">
      <div className="flex min-h-11 items-center gap-2">
        {icon && <Icon name={icon} className="shrink-0 text-deep" />}<label htmlFor={id} className="min-w-0 flex-1 leading-snug font-medium">{label}</label>
        {button(-1)}
        <input id={id} inputMode="numeric" autoComplete="off" className="field tnum !h-11 !min-h-11 !w-16 shrink-0 !px-1 !py-0 text-center !text-[20px] !leading-none font-bold" value={typing ?? n(value)} aria-describedby={why ? `${id}-why` : undefined} onFocus={(e) => { setTyping(value ? n(value) : ''); e.target.select() }} onBlur={() => { settle(); setTyping(null) }} onKeyDown={(e) => { if (e.key === 'Enter') settle() }}
          onChange={(e) => { const d = e.target.value.replace(/[০-৯]/g, (c) => String(BN.indexOf(c))).replace(/\D/g, '').slice(0, String(top).length); setTyping(d ? n(Math.min(top, Number(d))) : ''); type(d) }} />
        {button(1)}
      </div>
      {why && <p id={`${id}-why`} role="status" className="mt-1.5 text-[14.5px] text-warndark">{why}</p>}
    </div>
  )
}
/**
 * Everybody in one place, and who among them needs more help. The total is never smaller than its parts added up: two children, two elderly and one sick person are five.
 * It works the other way too: a lower total lowers the parts that no longer fit, and says which ones.
 */
export function PeopleCount({ people, children, elderly, sick, set, parts = true, sickLabel, more }: { people: number; children: number; elderly: number; sick: number; set: (k: 'people' | 'children' | 'elderly' | 'sick', n: number) => void; parts?: boolean; sickLabel?: string; more?: ReactNode }) {
  const { t, n } = useLang(), least = leastPeople({ children, elderly, sick }), total = Math.max(people, least), MOST = 500, [cut, setCut] = useState<('children' | 'elderly' | 'sick')[]>([])
  const sickName = sickLabel ?? t('অসুস্থ বা আহত', 'Sick or injured'), name = { children: t('শিশু', 'Children'), elderly: t('বয়স্ক', 'Elderly'), sick: sickName }, now = { children, elderly, sick }
  const all = (x: number) => {
    const fit = fitPeople(x, now), less = (['children', 'elderly', 'sick'] as const).filter((k) => fit[k] !== now[k])
    set('people', x); for (const k of less) set(k, fit[k])
    setCut(less)
  }
  const part = (k: 'children' | 'elderly' | 'sick') => (x: number) => { setCut([]); set(k, x) }
  return (<>
    <Stepper label={t('মোট মানুষ', 'People in total')} icon="people" value={total} max={MOST} soft={least} onChange={all} />
    {parts ? <>
      <Stepper label={name.children} icon="child" value={children} max={MOST - elderly - sick} onChange={part('children')} />
      <Stepper label={name.elderly} icon="elder" value={elderly} max={MOST - children - sick} onChange={part('elderly')} />
      <Stepper label={sickName} icon="sick" value={sick} max={MOST - children - elderly} onChange={part('sick')} />
      {cut.length > 0
        ? <p role="status" className="border-t border-line pt-2.5 text-[14.5px] text-soft">{t(`মোট ${n(total)} জনের সাথে মেলাতে কমানো হয়েছে: ${cut.map((k) => `${name[k]} ${n(now[k])}`).join(', ')}।`, `Lowered to fit a total of ${total}: ${cut.map((k) => `${name[k].toLowerCase()} ${now[k]}`).join(', ')}.`)}</p>
        : least > people && <p role="status" className="border-t border-line pt-2.5 text-[14.5px] text-soft">{t(`${n(children)} + ${n(elderly)} + ${n(sick)} = মোট ${n(total)} জন। সুস্থ বড়রা থাকলে মোট বাড়ান। একজনকে একবারই গুনুন।`, `${children} + ${elderly} + ${sick} = ${total} people in total. If there are healthy adults too, raise the total. Count each person once.`)}</p>}
    </> : more}
  </>)
}
export type Stop = { label: string; note?: string; state: 'done' | 'now' | 'next' | 'bad' }
/** The ribbon and ring from our logo, used as the honest path of one report. */
export function Track({ stops }: { stops: Stop[] }) {
  return (
    <ol className="relative">
      {stops.map((s, k) => (
        <li key={k} className="relative flex gap-4 pb-5 last:pb-0">
          {k < stops.length - 1 && <span aria-hidden className={`absolute top-3 left-[9px] h-full w-[3px] ${s.state === 'done' && stops[k + 1].state !== 'next' ? 'bg-leaf' : 'bg-line'}`} />}
          <span aria-hidden className={`relative mt-0.5 size-[21px] shrink-0 rounded-full border-[6px] bg-white ${s.state === 'done' ? 'border-leaf' : s.state === 'now' ? 'border-deep' : s.state === 'bad' ? 'border-sos' : 'border-line'}`} />
          <div><p className={`text-[16px] leading-snug font-semibold ${s.state === 'next' ? 'text-soft' : ''}`}>{s.label}</p>{s.note && <p className="text-[14.5px] text-soft">{s.note}</p>}</div>
        </li>
      ))}
    </ol>
  )
}
export const Note = ({ tone = 'info', children }: { tone?: 'info' | 'bad' | 'good'; children: ReactNode }) => (
  <p role={tone === 'bad' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded px-3.5 py-3 text-[15.5px] ${tone === 'bad' ? 'bg-blush text-sosdark' : tone === 'good' ? 'bg-pale text-deep' : 'bg-[#edf0f4]'}`}>
    <Icon name={tone === 'bad' ? 'alert' : tone === 'good' ? 'check' : 'info'} size={20} className="mt-0.5" /><span>{children}</span>
  </p>
)
/** Drill numbers are made up but could belong to somebody, so they can never be dialled. */
export function Call({ to, mode, label, className = 'btn btn-small' }: { to: string; mode: string; label?: string; className?: string }) {
  const { n, t } = useLang(), size = className.includes('btn-small') ? 18 : 24
  return mode === 'drill'
    ? <span className={`${className} cursor-default border-dashed text-soft`}><Icon name="phone" size={size} />{label ?? n(to)}<span className="text-[13px] font-normal">{t('বানানো নম্বর', 'made-up number')}</span></span>
    : <a className={className} href={`tel:${to}`}><Icon name="phone" size={size} />{label ?? n(to)}</a>
}
