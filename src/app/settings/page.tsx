'use client'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { useAccount } from '@/lib/account'
import { useInstall } from '@/lib/install'
import { useLang } from '@/lib/lang'
import { turnOffAccountPush } from '@/lib/push'
import { kvDel, kvGet, myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { FOOT, Note, Row, Section, Shell, Tag } from '@/ui/kit'
import { KeptLine } from '@/ui/offline'
import { askGps, useGpsWords, whyNot, type NoGps } from '@/ui/place'
import { PushSwitch } from '@/ui/push'
import { Sheet } from '@/ui/sheet'

type Loc = 'granted' | 'denied' | 'prompt' | 'none' | null
/** What the phone allows us. Turning it off again is done in the phone itself, no web page can do that. */
function useLocation(): [Loc, () => void] {
  const [v, set] = useState<Loc>(null)
  const look = useCallback(() => { if (!('geolocation' in navigator)) return set('none'); if (!navigator.permissions) return set('prompt'); void navigator.permissions.query({ name: 'geolocation' }).then((p) => { set(p.state); p.onchange = () => set(p.state) }).catch(() => set('prompt')) }, [])
  useEffect(look, [look])
  return [v, look]
}
export default function Settings() {
  const { t, lang, setLang } = useLang(), me = useAccount(), app = useInstall(), [mode, ready] = useMode(), [home, setHome] = useState<MyHome | null>(null), [push, setPush] = useState(false), [mine, setMine] = useState(false), [safe, setSafe] = useState(false), [loc, look] = useLocation(), [gps, setGps] = useState<'' | 'busy' | 'ok' | NoGps>(''), [kept, setKept] = useState(false), words = useGpsWords()
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  useEffect(() => {
    void (async () => { if ('Notification' in window && Notification.permission === 'granted' && (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())) { setPush(true); setMine(localStorage.getItem('rq-push') === '1') } })().catch(() => {})
    void kvGet('here').then((h) => setKept(!!h)).catch(() => {})
  }, [])
  const allow = async () => { setGps('busy'); try { await askGps(); setGps('ok') } catch (e) { setGps(whyNot(e)) } look() }
  return (
    <Shell title={t('সেটিংস', 'Settings')} wide>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Section title={t('ভাষা', 'Language')}><div className="card p-4"><div className="seg" role="group" aria-label={t('ভাষা', 'Language')}><button aria-pressed={lang === 'bn'} lang="bn" onClick={() => setLang('bn')}>বাংলা</button><button aria-pressed={lang === 'en'} lang="en" onClick={() => setLang('en')}>English</button></div></div></Section>
          <Section title={t('লোকেশন', 'Location')}><div className="card space-y-3 p-4">
            <p className="flex items-start gap-3"><Icon name="gps" size={23} className="text-deep" /><span className="flex-1 leading-snug"><b className="block font-medium">{t('এই ফোনের লোকেশন', 'Location of this phone')}</b><span className="text-[14.5px] text-soft">{t('SOS-এর সাথে আপনার জায়গা পাঠাতে, আর কাছের হাসপাতাল ও আশ্রয়কেন্দ্র আগে দেখাতে লাগে। শুধু যখন আপনি এই পাতাগুলো ব্যবহার করেন, তখনই নেওয়া হয়।', 'It sends your place with an SOS and shows the closest hospitals and shelters first. It is read only while you use these pages.')}</span></span><Tag tone={loc === 'granted' ? 'green' : loc === 'denied' ? 'red' : 'grey'}>{loc === 'granted' ? t('অনুমতি আছে', 'Allowed') : loc === 'denied' ? t('বন্ধ', 'Blocked') : loc === 'none' ? t('নেই', 'Not available') : t('চাওয়া হয়নি', 'Not asked')}</Tag></p>
            {loc === 'none' ? <Note>{t('এই ব্রাউজারে GPS নেই। SOS-এ জায়গা হাতে বেছে দেওয়া যায়।', 'This browser has no GPS. In an SOS you can choose the place by hand.')}</Note>
              : loc === 'denied' ? <Note tone="bad">{words('denied')}</Note>
              : loc === 'granted' ? <p className="text-[14.5px] text-soft">{t('বন্ধ করতে ঠিকানার পাশের চিহ্নে চাপুন, তারপর Permissions থেকে Location বন্ধ করুন। তখনও SOS-এ জায়গা হাতে বেছে দেওয়া যাবে।', 'To turn it off, tap the sign beside the web address and block Location under Permissions. You can still choose the place by hand in an SOS.')}</p>
              : <button type="button" className="btn w-full" disabled={gps === 'busy'} onClick={() => void allow()}>{gps === 'busy' ? t('দেখা হচ্ছে…', 'Checking…') : t('লোকেশনের অনুমতি দিন', 'Allow location')}</button>}
            {gps === 'ok' && <Note tone="good">{t('লোকেশন কাজ করছে।', 'Location works.')}</Note>}{gps && !['ok', 'busy', 'denied'].includes(gps) && <Note tone="bad">{words(gps as NoGps)}</Note>}
            {kept && <button type="button" className="press min-h-11 rounded-sm text-[15px] font-semibold text-deep underline" onClick={() => { void kvDel('here').catch(() => {}); setKept(false) }}>{t('ফোনে মনে রাখা শেষ জায়গা মুছুন', 'Forget the last place kept on this phone')}</button>}
            {me && <Link href="/profile#place" className="press flex min-h-11 items-center gap-2 rounded-sm font-semibold text-deep">{t('অ্যাকাউন্টে রাখা জায়গা বদলান', 'Change the place saved in my account')}<Icon name="next" size={17} /></Link>}
          </div></Section>
          <Section title={t('নোটিফিকেশন', 'Notifications')}><div className="card rows">
            {me && <div className="space-y-3 p-4"><p className="flex items-start gap-3"><Icon name="bell" size={23} className="text-deep" /><span className="flex-1 leading-snug"><b className="block font-medium">{me.role === 'responder' ? t('কাছের SOS আর আমার কাজ', 'An SOS nearby and my tasks') : me.role === 'citizen' ? t('আমার SOS-এর খবর', 'News about my SOS') : t('নতুন SOS', 'A new SOS')}</b><span className="text-[14.5px] text-soft">{t('অ্যাপ বন্ধ থাকলেও ফোনে আসবে, ইন্টারনেট লাগে।', 'It comes even when the app is closed, and needs internet.')}</span></span>{mine && <Tag tone="green">{t('চালু', 'On')}</Tag>}</p>
              {mine ? <button type="button" className="btn w-full" onClick={async () => { await turnOffAccountPush().catch(() => {}); try { localStorage.removeItem('rq-push') } catch { /* private mode */ } setMine(false) }}>{t('বন্ধ করুন', 'Turn off')}</button> : <PushSwitch small onOn={() => { try { localStorage.setItem('rq-push', '1') } catch { /* private mode */ } setMine(true) }} />}</div>}
            <div className="space-y-3 p-4"><p className="flex items-start gap-3"><Icon name="family" size={23} className="text-deep" /><span className="flex-1 leading-snug"><b className="block font-medium">{t('“আপনি কি নিরাপদ?”', '“Are you safe?”')}</b><span className="text-[14.5px] text-soft">{home ? t('পানি বাড়লে নিবন্ধিত পরিবারকে জিজ্ঞেস করা হয়।', 'A registered family is asked when the water rises.') : t('আগে পরিবার নিবন্ধন করতে হবে।', 'Register your family first.')}</span></span>{home && push && <Tag tone="green">{t('চালু', 'On')}</Tag>}</p>{home ? !push && <PushSwitch home={home} small /> : <Link href="/register" className="btn w-full">{t('পরিবার নিবন্ধন করুন', 'Register your family')}</Link>}</div>
          </div></Section>
        </div>
        <div className="space-y-5">
          <Section title={t('অ্যাপ', 'The app')}><div className="card rows"><div className="px-4 pb-2"><KeptLine /></div>{app.can && <Row icon="plus" title={t('হোম স্ক্রিনে যোগ করুন', 'Add to the home screen')} text={t('ইন্টারনেট ছাড়াও অ্যাপের মতো খুলবে', 'Opens like an app, even with no internet')} onClick={() => void app.install()} />}</div></Section>
          <Section title={t('অ্যাকাউন্ট ও গোপনীয়তা', 'Account and privacy')}><div className="card rows">{me ? <Row icon="key" title={t('পাসওয়ার্ড বদলান', 'Change the password')} href="/profile#password" /> : <Row icon="key" title={t('লগইন বা সাইন আপ', 'Log in or sign up')} href="/login" />}<Row icon="shield" title={t('আমার তথ্য কোথায় থাকে', 'Where my details are kept')} onClick={() => setSafe(true)} /></div></Section>
          <Section title={t('ResQNet সম্পর্কে', 'About ResQNet')}><div className="card rows">{FOOT.filter((x) => !['/control', '/team'].includes(x.href)).map((x) => <Row key={x.href} icon={x.icon} title={t(x.bn, x.en)} href={x.href} />)}</div></Section>
        </div>
      </div>
      <Sheet open={safe} onClose={() => setSafe(false)} title={t('আমার তথ্য কোথায় থাকে', 'Where my details are kept')}>
        <ul className="space-y-3">{[t('SOS আর নিবন্ধনের তথ্য শুধু কন্ট্রোল রুম আর আপনাকে উদ্ধার করতে আসা দল দেখে।', 'Only the control room and the team sent to rescue you can see your SOS and registration.'), t('অ্যাকাউন্টের নাম, নম্বর আর জরুরি যোগাযোগ শুধু আপনি আর কন্ট্রোল রুমের অ্যাডমিন দেখেন।', 'Only you and the admins of the control room see the name, number and emergency contact of your account.'), t('পরিবারের মানুষের নাম আর নম্বর শুধু এই ফোনে থাকে।', 'The names and numbers of family members stay on this phone.'), t('সবার ম্যাপে শুধু এলাকা ধরে SOS-এর সংখ্যা থাকে, কারও বাড়ি বা নাম থাকে না।', 'The public map shows only a count for each area, never a home or a name.'), t('স্বেচ্ছাসেবীর জায়গা শুধু তিনি রাজি হলে আর কাজে থাকলে দেখানো হয়, তাও প্রায় ১ কিলোমিটার ধরে।', 'The place of a volunteer is shown only with consent and while on duty, and only to about 1 km.'), t('নাম আর ফোন নম্বর AI-এর কাছে যায় না।', 'Names and phone numbers are never sent to the AI.')].map((x) => <li key={x} className="flex gap-3"><Icon name="check" size={20} className="mt-0.5 text-leaf" />{x}</li>)}</ul>
        <Link href="/about" className="btn mt-5 w-full">{t('বিস্তারিত', 'Read more')}</Link>
      </Sheet>
    </Shell>
  )
}
