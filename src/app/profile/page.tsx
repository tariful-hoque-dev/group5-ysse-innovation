'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { isMobile, showPhone } from '@/core/citizen'
import { unionById } from '@/core/geo'
import { supa } from '@/lib/auth'
import { useInstall } from '@/lib/install'
import { useLang } from '@/lib/lang'
import { turnOnPush } from '@/lib/push'
import { kvDel, kvGet, kvSet, myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { useStaff } from '@/lib/usestaff'
import { Icon } from '@/ui/icons'
import { FOOT, Note, Row, Section, Shell, Tag } from '@/ui/kit'
import { Ask, Sheet } from '@/ui/sheet'

const ROLE = { admin: { bn: 'অ্যাডমিন', en: 'Admin' }, operator: { bn: 'অপারেটর', en: 'Operator' }, responder: { bn: 'উদ্ধারকারী', en: 'Responder' }, volunteer: { bn: 'স্বেচ্ছাসেবক', en: 'Volunteer' } }
export default function Profile() {
  const { t, n, say, lang, setLang } = useLang(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : '', me = useStaff(), app = useInstall()
  const [home, setHome] = useState<MyHome | null>(null), [phone, setPhone] = useState(''), [draft, setDraft] = useState<string | null>(null), [push, setPush] = useState<'' | 'on' | 'no' | 'busy'>(''), [ask, setAsk] = useState<'' | 'home' | 'out' | 'late'>(''), [safe, setSafe] = useState(false)
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  useEffect(() => {
    try { setPhone(localStorage.getItem('rq-phone') ?? '') } catch { /* private mode */ }
    void (async () => { if ('Notification' in window && Notification.permission === 'granted' && (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription())) setPush('on') })().catch(() => {})
  }, [])
  const u = home && unionById(home.union_id), shown = home?.name || me?.name
  const signOut = async () => { await supa()!.auth.signOut({ scope: 'local' }); await kvDel('todo'); location.assign('/profile') }
  return (
    <Shell title={t('প্রোফাইল', 'Profile')} wide>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section className="card">
            <div className="flex items-center gap-4 p-4"><span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-pale text-deep"><Icon name="user" size={28} /></span><div className="min-w-0 flex-1"><h2 className="truncate text-[19px] font-bold">{shown ?? t('এই ফোন', 'This phone')}</h2><p className="tnum text-[15px] text-soft">{home ? <>{home.code}{u && ` · ${lang === 'bn' ? u.bn : u.en}`}</> : t('পরিবার নিবন্ধন করা হয়নি', 'No family registered')}</p></div>{mode === 'drill' && <Tag tone="solid">{t('মহড়া', 'Drill')}</Tag>}</div>
            <div className="rows border-t border-line">
              <Row icon="phone" title={t('আমার ফোন নম্বর', 'My phone number')} text={<span className="tnum">{phone ? n(showPhone(phone)) : t('দেওয়া হয়নি', 'Not added')}</span>} onClick={() => setDraft(phone)} end={<Icon name="edit" size={19} className="text-soft" />} />
              {home ? <Row icon="family" title={t('পরিবার ও জরুরি যোগাযোগ', 'Family and emergency contacts')} text={t('সদস্য, QR, ফোন নম্বর', 'Members, QR, phone numbers')} href={`/family${q}`} /> : <Row icon="family" title={t('পরিবার নিবন্ধন করুন', 'Register your family')} href={`/register${q}`} />}
              <Row icon="list" title={t('আমার SOS', 'My SOS requests')} href="/my" />
            </div>
          </section>
          <Section title={t('সেটিংস', 'Settings')}><div className="card rows">
            <div className="p-4"><p className="mb-2.5 flex items-center gap-3 font-medium"><Icon name="globe" size={23} className="text-deep" />{t('ভাষা', 'Language')}</p><div className="seg" role="group" aria-label={t('ভাষা', 'Language')}><button aria-pressed={lang === 'bn'} lang="bn" onClick={() => setLang('bn')}>বাংলা</button><button aria-pressed={lang === 'en'} lang="en" onClick={() => setLang('en')}>English</button></div></div>
            <div className="p-4"><div className="flex items-center gap-3"><Icon name="bell" size={23} className="text-deep" /><div className="min-w-0 flex-1 leading-snug"><p className="font-medium">{t('ফোনে নোটিফিকেশন', 'Phone notifications')}</p><p className="text-[14.5px] text-soft">{t('পানি বাড়লে জিজ্ঞেস করব: আপনি কি নিরাপদ?', 'When the water rises we ask: are you safe?')}</p></div>
              {push === 'on' ? <Tag tone="green">{t('চালু', 'On')}</Tag> : <button className="btn btn-small" disabled={!home || push === 'busy'} onClick={async () => { setPush('busy'); setPush((await turnOnPush(home!)) ? 'on' : 'no') }}>{push === 'busy' ? '…' : t('চালু করুন', 'Turn on')}</button>}</div>
              {!home && <p className="mt-2 text-[14.5px] text-soft">{t('আগে পরিবার নিবন্ধন করতে হবে।', 'Register your family first.')}</p>}{push === 'on' && <p className="mt-2 text-[14.5px] text-soft">{t('বন্ধ করতে ফোনের Settings থেকে ResQNet এর নোটিফিকেশন বন্ধ করুন।', 'To turn it off, open the phone’s Settings and block notifications from ResQNet.')}</p>}
              {push === 'no' && <div className="mt-3"><Note tone="bad">{t('চালু করা যায়নি। ব্রাউজারের অনুমতি দেখুন।', 'It could not be turned on. Check the browser permission.')}</Note></div>}</div>
            {app.can && <Row icon="plus" title={t('হোম স্ক্রিনে যোগ করুন', 'Add to the home screen')} text={t('ইন্টারনেট ছাড়াও অ্যাপের মতো খুলবে', 'Opens like an app, even with no internet')} onClick={() => void app.install()} />}
          </div></Section>
        </div>
        <div className="space-y-5">
          <Section title={t('গোপনীয়তা', 'Privacy')}><div className="card rows">
            <Row icon="shield" title={t('আমার তথ্য কোথায় থাকে', 'Where my details are kept')} onClick={() => setSafe(true)} />
            {home && <Row icon="trash" tone="text-sosdark" title={t('এই ফোন থেকে পরিবার সরান', 'Remove the family from this phone')} onClick={() => setAsk('home')} />}
          </div></Section>
          <Section title={t('কর্মীদের জন্য', 'For staff')}><div className="card rows">
            {me ? <><Row icon="user" title={me.name} text={say(ROLE[me.role])} end={<Tag tone="green">{t('সাইন ইন করা', 'Signed in')}</Tag>} />
              {me.role === 'responder' ? <Row icon="boat" title={t('আমার কাজ', 'My task')} href="/team" /> : <Row icon="list" title={t('কন্ট্রোল রুম', 'Control room')} href="/control" />}
              <Row icon="exit" tone="text-sosdark" title={t('সাইন আউট', 'Sign out')} onClick={async () => { const w = ((await kvGet<unknown[]>('todo')) ?? []).length; setAsk(w ? 'late' : 'out') }} end={<span />} /></>
              : <Row icon="user" title={t('কর্মী সাইন ইন', 'Staff sign in')} text={t('সাহায্য চাইতে সাইন ইন লাগে না', 'Nobody needs to sign in to ask for help')} href="/login" />}
          </div></Section>
          <Section title={t('ResQNet সম্পর্কে', 'About ResQNet')}><div className="card rows">{FOOT.filter((x) => !['/control', '/team'].includes(x.href)).map((x) => <Row key={x.href} icon={x.icon} title={t(x.bn, x.en)} href={x.href} />)}</div></Section>
        </div>
      </div>
      <Sheet open={draft != null} onClose={() => setDraft(null)} title={t('আমার ফোন নম্বর', 'My phone number')}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const v = (draft ?? '').trim(); try { if (v) localStorage.setItem('rq-phone', v); else localStorage.removeItem('rq-phone') } catch { /* private mode */ } setPhone(v); setDraft(null) }}>
          <div><label className="label" htmlFor="my-phone">{t('ফোন নম্বর', 'Phone number')}</label><input id="my-phone" className="field tnum" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="01XXX-XXXXXX" value={draft ?? ''} onChange={(e) => setDraft(e.target.value)} /><p className={`mt-1 text-[14.5px] ${draft && !isMobile(draft) ? 'text-warndark' : 'text-soft'}`}>{draft && !isMobile(draft) ? t('নম্বরটি আরেকবার দেখুন', 'Check the number once more') : t('SOS এর সাথে যাবে, যাতে আমরা ফোন করতে পারি', 'It goes with your SOS so we can call you')}</p></div>
          <button className="btn btn-main w-full">{t('রাখুন', 'Save')}</button>
        </form>
      </Sheet>
      <Sheet open={safe} onClose={() => setSafe(false)} title={t('আমার তথ্য কোথায় থাকে', 'Where my details are kept')}>
        <ul className="space-y-3">{[t('SOS আর নিবন্ধনের তথ্য শুধু কন্ট্রোল রুম আর আপনাকে উদ্ধার করতে আসা দল দেখে।', 'Only the control room and the team sent to rescue you can see your SOS and registration.'), t('পরিবারের মানুষের নাম আর নম্বর শুধু এই ফোনে থাকে।', 'The names and numbers of family members stay on this phone.'), t('সবার ম্যাপে শুধু ইউনিয়ন ধরে SOS এর সংখ্যা থাকে, কারও বাড়ি বা নাম থাকে না।', 'The public map shows only a count for each union, never a home or a name.'), t('নাম আর ফোন নম্বর AI-এর কাছে যায় না।', 'Names and phone numbers are never sent to the AI.')].map((x) => <li key={x} className="flex gap-3"><Icon name="check" size={20} className="mt-0.5 text-leaf" />{x}</li>)}</ul>
        <Link href="/about" className="btn mt-5 w-full">{t('বিস্তারিত', 'Read more')}</Link>
      </Sheet>
      <Ask open={ask === 'home'} onClose={() => setAsk('')} title={t('পরিবার সরাবেন?', 'Remove the family?')} text={t(`আইডি ${home?.code ?? ''} আগে লিখে রাখুন। কন্ট্রোল রুমে নিবন্ধন থাকবে, কিন্তু এই ফোন থেকে আর জানানো যাবে না।`, `Write down the ID ${home?.code ?? ''} first. The control room keeps the registration, but this phone can no longer update it.`)} yes={t('সরান', 'Remove')} onYes={async () => { await kvDel(`home:${mode}`); await kvSet(`last:${mode}`, null); setHome(null); setPush((p) => (p === 'on' ? p : '')) }} />
      <Ask open={ask === 'out' || ask === 'late'} onClose={() => setAsk('')} title={t('সাইন আউট করবেন?', 'Sign out?')} text={ask === 'late' ? t('কিছু আপডেট এখনো পাঠানো হয়নি। বের হলে সেগুলো হারিয়ে যাবে।', 'Some updates are not sent yet. They are lost if you sign out.') : t('এই ফোনে আর কর্মীর কাজ দেখা যাবে না।', 'This phone will no longer show staff work.')} yes={t('সাইন আউট', 'Sign out')} onYes={() => void signOut()} />
    </Shell>
  )
}
