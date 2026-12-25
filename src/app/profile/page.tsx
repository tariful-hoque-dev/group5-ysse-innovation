'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { APPROVAL_LABEL, KIND_LABEL, mobile, realMail, ROLE_LABEL, SKILLS, weakPassword, type Account } from '@/core/account'
import { showPhone } from '@/core/citizen'
import { district } from '@/core/districts'
import { unionById } from '@/core/geo'
import { refreshAccount, signOut, useAccount } from '@/lib/account'
import { supa } from '@/lib/auth'
import { useClock, useLang } from '@/lib/lang'
import { post } from '@/lib/post'
import { kvDel, kvGet, kvSet, myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Field, Password, PlaceForm, WorkForm, type SavedPlace, type Work } from '@/ui/account'
import { Icon } from '@/ui/icons'
import { Bones, Note, Row, Section, Shell, Tag } from '@/ui/kit'
import { Ask, Sheet } from '@/ui/sheet'

type Form = 'me' | 'contact' | 'place' | 'work' | 'password'
/** One part of the account is changed at a time, so a mistake in one field never blocks another. */
function Edit({ me, form, onDone }: { me: Account; form: Form; onDone: (msg: string) => void }) {
  const { t, say } = useLang(), [f, set] = useState({ name: me.name, phone: me.phone ?? '', email: realMail(me.email) ?? '', contact_name: me.contact_name ?? '', contact_phone: me.contact_phone ?? '', now: '', pass: '', again: '' })
  const [where, setWhere] = useState<SavedPlace>({ place: me.place ?? '', district: me.district ?? '', at: me.lat != null && me.lng != null ? { lat: me.lat, lng: me.lng } : null }), [work, setWork] = useState<Work>({ kind: me.kind ?? '', skills: me.skills ?? [], about: me.about ?? '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const moved = form === 'me' && !!me.phone && mobile(f.phone) !== me.phone, text = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }) })
  const save = async () => {
    setBusy(true); setErr('')
    const no = (m: string) => { setErr(m); setBusy(false) }
    if (form === 'password') {
      const weak = weakPassword(f.pass, me.phone); if (weak) return no(say(weak)); if (f.pass !== f.again) return no(t('দুটি পাসওয়ার্ড এক নয়', 'The two passwords are not the same'))
      const s = supa()!, u = (await s.auth.getSession()).data.session?.user
      if (!navigator.onLine || !u?.email) return no(t('পাসওয়ার্ড বদলাতে ইন্টারনেট লাগে।', 'Changing the password needs internet.'))
      // The old password is asked for, so nobody can take over an account on a phone that was left open.
      const old = await s.auth.signInWithPassword({ email: u.email, password: f.now }); if (old.error) return no(old.error.status === 400 ? t('এখনকার পাসওয়ার্ড ঠিক নেই', 'The current password is wrong') : t('এখন করা যাচ্ছে না। একটু পরে চেষ্টা করুন।', 'Not possible now. Try again shortly.'))
      const r = await s.auth.updateUser({ password: f.pass }); if (r.error) return no(t('পাসওয়ার্ড বদলানো যায়নি। আগেরটির মতো একই হলে হবে না।', 'The password could not be changed. It must differ from the old one.'))
      await s.auth.signOut({ scope: 'others' }).catch(() => {})
      return onDone(t('পাসওয়ার্ড বদলানো হয়েছে। অন্য ফোনে লগইন থাকলে সেখানে আবার লগইন লাগবে।', 'The password is changed. Other phones have to log in again.'))
    }
    if (form === 'me' && (me.phone || f.phone.trim()) && !mobile(f.phone)) return no(t('১১ সংখ্যার মোবাইল নম্বর লিখুন', 'Enter a mobile number with 11 digits'))
    if (form === 'work' && !work.kind) return no(t('উদ্ধারে কীভাবে যাবেন, বেছে নিন', 'Choose how you move in a rescue'))
    const b = form === 'me' ? { name: f.name, email: f.email.trim() || null, ...(f.phone.trim() ? { phone: f.phone } : {}), ...(moved ? { password: f.now } : {}) } : form === 'contact' ? { contact_name: f.contact_name, contact_phone: f.contact_phone } : form === 'place' ? { place: where.place, district: where.district || null, lat: where.at?.lat ?? null, lng: where.at?.lng ?? null } : { kind: work.kind, skills: work.skills, about: work.about }
    const r = await post('/api/account/profile', b); if (!r.ok) return no(t(r.bn, r.en))
    if (moved) { try { localStorage.setItem('rq-phone', mobile(f.phone)!) } catch { /* private mode */ } }
    await refreshAccount(); onDone(t('রাখা হয়েছে।', 'Saved.'))
  }
  return (
    <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
      {form === 'me' && <><Field id="e-name" label={t('পুরো নাম', 'Full name')}>{(x) => <input {...x} className="field" autoComplete="name" maxLength={80} {...text('name')} />}</Field><Field id="e-phone" label={t('মোবাইল নম্বর', 'Mobile number')} help={me.phone ? t('এই নম্বর দিয়েই লগইন হয়', 'You log in with this number') : undefined}>{(x) => <input {...x} className="field tnum" inputMode="tel" autoComplete="tel" maxLength={20} {...text('phone')} />}</Field>{moved && <Field id="e-now" label={t('পাসওয়ার্ড', 'Password')} help={t('নম্বর বদলাতে লাগে', 'Needed to change the number')}>{(x) => <Password {...x} value={f.now} set={(now) => set({ ...f, now })} />}</Field>}<Field id="e-mail" label={t('ইমেইল (না দিলেও চলবে)', 'E-mail (optional)')}>{(x) => <input {...x} className="field" type="email" autoComplete="email" maxLength={120} {...text('email')} />}</Field></>}
      {form === 'contact' && <><Field id="e-cn" label={t('নাম', 'Name')}>{(x) => <input {...x} className="field" maxLength={80} {...text('contact_name')} />}</Field><Field id="e-cp" label={t('মোবাইল নম্বর', 'Mobile number')}>{(x) => <input {...x} className="field tnum" inputMode="tel" maxLength={20} {...text('contact_phone')} />}</Field></>}
      {form === 'place' && <PlaceForm value={where} set={setWhere} need={!!me.approval} why={me.approval ? t('এই এলাকার কাছের SOS আপনাকে জানানো হয়।', 'You are told about an SOS near this area.') : t('GPS কাজ না করলে SOS আর পথ খোঁজায় কাজে লাগে।', 'It helps with an SOS and with finding a way when GPS fails.')} />}
      {form === 'work' && <WorkForm value={work} set={setWork} />}
      {form === 'password' && <><Field id="e-old" label={t('এখনকার পাসওয়ার্ড', 'Current password')}>{(x) => <Password {...x} value={f.now} set={(now) => set({ ...f, now })} />}</Field><Field id="e-new" label={t('নতুন পাসওয়ার্ড', 'New password')} help={t('অন্তত ৮ অক্ষর, অক্ষর আর সংখ্যা মিলিয়ে', 'At least 8 characters, with letters and numbers')}>{(x) => <Password {...x} fresh value={f.pass} set={(pass) => set({ ...f, pass })} />}</Field><Field id="e-again" label={t('আবার লিখুন', 'Once more')}>{(x) => <Password {...x} fresh value={f.again} set={(again) => set({ ...f, again })} />}</Field></>}
      {err && <Note tone="bad">{err}</Note>}
      <button className="btn btn-main w-full" disabled={busy}>{busy ? t('রাখা হচ্ছে…', 'Saving…') : t('রাখুন', 'Save')}</button>
    </form>
  )
}
export default function Profile() {
  const { t, n, say, lang } = useLang(), clock = useClock(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : '', me = useAccount()
  const [home, setHome] = useState<MyHome | null>(null), [form, setForm] = useState<Form | null>(null), [msg, setMsg] = useState(''), [fresh, setFresh] = useState(false), [ask, setAsk] = useState<'' | 'home' | 'out' | 'late'>('')
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  useEffect(() => { setFresh(new URLSearchParams(location.search).has('new')); const h = location.hash.slice(1); if (h === 'password' || h === 'place') setForm(h); void refreshAccount() }, [])
  const u = home && unionById(home.union_id), d = district(me?.district), empty = t('দেওয়া হয়নি', 'Not added'), open = (f: Form) => () => { setMsg(''); setForm(f) }, pen = <Icon name="edit" size={19} className="text-soft" />
  const TITLE: Record<Form, string> = { me: t('নাম ও নম্বর', 'Name and number'), contact: t('জরুরি যোগাযোগ', 'Emergency contact'), place: t('আমার জায়গা', 'My place'), work: t('স্বেচ্ছাসেবীর তথ্য', 'Volunteer details'), password: t('পাসওয়ার্ড বদলান', 'Change the password') }
  const family = <Section title={t('পরিবার ও SOS', 'Family and SOS')}><div className="card rows">{home ? <Row icon="family" title={home.name || t('আমার পরিবার', 'My family')} text={<span className="tnum">{home.code}{u && ` · ${lang === 'bn' ? u.bn : u.en}`} · {t(`${n(home.people)} জন`, `${home.people} people`)}</span>} href={`/family${q}`} /> : <Row icon="family" title={t('পরিবার নিবন্ধন করুন', 'Register your family')} text={t('তখন SOS দিলে বাড়ির তথ্য নিজেই সাথে যাবে', 'Then an SOS takes your home details with it')} href={`/register${q}`} />}<Row icon="list" title={t('আমার SOS', 'My SOS requests')} href="/my" />{home && <Row icon="trash" tone="text-sosdark" title={t('এই ফোন থেকে পরিবার সরান', 'Remove the family from this phone')} onClick={() => setAsk('home')} />}</div></Section>
  return (
    <Shell title={t('প্রোফাইল', 'Profile')} wide>
      {me === undefined ? <Bones rows={4} /> : !me ? (
        <div className="mx-auto max-w-[560px] space-y-5">
          <section className="card p-5"><h2 className="text-[19px] font-bold">{t('আপনি লগইন করেননি', 'You are not logged in')}</h2><p className="mt-1 text-soft">{t('SOS পাঠাতে অ্যাকাউন্ট লাগে না। অ্যাকাউন্ট থাকলে নাম আর নম্বর নিজে থেকেই যায়, কাছের স্বেচ্ছাসেবী দেখা যায়, আর SOS-এর খবর নোটিফিকেশনে আসে।', 'An SOS needs no account. With an account your name and number go along, you see nearby volunteers, and news about your SOS comes as a notification.')}</p><div className="mt-4 grid grid-cols-2 gap-3"><Link href="/login" className="btn btn-main">{t('লগইন', 'Log in')}</Link><Link href="/signup" className="btn">{t('সাইন আপ', 'Sign up')}</Link></div></section>
          {family}
          <div className="card rows"><Row icon="gear" title={t('সেটিংস', 'Settings')} text={t('ভাষা, লোকেশন, নোটিফিকেশন', 'Language, location, notifications')} href="/settings" /></div>
        </div>
      ) : <>
        {msg && <div className="mb-4"><Note tone="good">{msg}</Note></div>}
        {fresh && me.approval === 'pending' && <div className="mb-4"><Note tone="good">{t('অ্যাকাউন্ট খোলা হয়েছে, আবেদন কন্ট্রোল রুমে গেছে। একজন অ্যাডমিন আপনার নম্বরে ফোন করবেন।', 'Your account is ready and your request is with the control room. An admin will call your number.')}</Note></div>}
        <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-2">
          <div className="space-y-5">
            <section className="card">
              <div className="flex items-center gap-4 p-4"><span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-pale text-deep"><Icon name={me.role === 'responder' ? (me.kind ?? 'boat') : me.role === 'citizen' ? 'user' : 'shield'} size={28} /></span><div className="min-w-0 flex-1"><h2 className="text-[19px] leading-snug font-bold break-words">{me.name}</h2><p className="text-[15px] text-soft">{say(ROLE_LABEL[me.role])}{me.volunteer_no && <span className="tnum"> · {me.volunteer_no}</span>}</p></div></div>
              <div className="rows border-t border-line">
                <Row icon="phone" title={t('নাম, মোবাইল, ইমেইল', 'Name, mobile, e-mail')} text={<span className="tnum">{[me.phone && n(showPhone(me.phone)), realMail(me.email)].filter(Boolean).join(' · ') || empty}</span>} onClick={open('me')} end={pen} />
                <Row icon="pin" title={me.approval ? t('কাজের এলাকা', 'Area of work') : t('আমার সাধারণ জায়গা', 'My usual place')} text={[me.place, d && (lang === 'bn' ? d.bn : d.en)].filter(Boolean).join(', ') || (me.lat != null ? t('ম্যাপে দেওয়া আছে', 'Set on the map') : empty)} onClick={open('place')} end={pen} />
                <Row icon="people" title={t('জরুরি যোগাযোগ', 'Emergency contact')} text={<span className="tnum">{[me.contact_name, me.contact_phone && n(showPhone(me.contact_phone))].filter(Boolean).join(' · ') || empty}</span>} onClick={open('contact')} end={pen} />
                <Row icon="key" title={t('পাসওয়ার্ড বদলান', 'Change the password')} onClick={open('password')} />
              </div>
            </section>
            {me.approval && <Section title={t('স্বেচ্ছাসেবী', 'Volunteer')}><div className="card rows">
              <div className="flex items-start gap-3 p-4"><Icon name="shield" size={23} className={me.approval === 'approved' ? 'text-leaf' : 'text-warndark'} /><div className="min-w-0 flex-1 leading-snug"><p className="font-medium">{t('যাচাই', 'Verification')}</p><p className="text-[14.5px] text-soft">{me.approval === 'approved' ? <>{me.volunteer_no && <span className="tnum block">{t('নম্বর', 'Number')}: {me.volunteer_no}</span>}{me.reviewed_at && clock(me.reviewed_at)}</> : me.approval === 'pending' ? t('একজন অ্যাডমিন ফোন করে যাচাই করবেন। তার আগে SOS দেখা বা কাজ নেওয়া যায় না।', 'An admin will call and check. Before that you cannot see an SOS or take a task.') : me.approval === 'suspended' ? t('কাজ আপাতত বন্ধ রাখা হয়েছে। কন্ট্রোল রুমে কথা বলুন।', 'Your work is paused. Talk to the control room.') : t('আবেদন মঞ্জুর হয়নি। তথ্য ঠিক করে কন্ট্রোল রুমে কথা বলুন।', 'The request was not approved. Correct your details and talk to the control room.')}</p></div><Tag tone={me.approval === 'approved' ? 'green' : me.approval === 'pending' ? 'amber' : 'red'}>{say(APPROVAL_LABEL[me.approval])}</Tag></div>
              <Row icon={me.kind ?? 'boat'} title={me.kind ? say(KIND_LABEL[me.kind]) : t('উদ্ধারে কীভাবে যান', 'How you move')} text={me.skills?.length ? me.skills.map((s) => say(SKILLS[s])).join(', ') : t('দক্ষতা দেওয়া হয়নি', 'No skills added')} onClick={open('work')} end={pen} />
              {me.role === 'responder' && <Row icon="clock" title={t('কাজে আছি কি না, জায়গা দেখানো', 'Availability and sharing my place')} href="/team?tab=duty" />}
            </div></Section>}
            {!me.approval && me.role === 'citizen' && <p className="px-1 text-[15px] text-soft">{t('উদ্ধারে সাহায্য করতে চান? কন্ট্রোল রুমে জানান, অথবা অন্য নম্বর দিয়ে স্বেচ্ছাসেবী হিসেবে সাইন আপ করুন।', 'Want to help in rescues? Tell the control room, or sign up as a volunteer with another number.')}</p>}
          </div>
          <div className="space-y-5">
            {me.role === 'citizen' ? family : <Section title={t('আমার কাজ', 'My work')}><div className="card rows">{me.role === 'responder' ? <Row icon="boat" title={t('উদ্ধার কাজ', 'Rescues')} href="/team" /> : <Row icon="list" title={t('কন্ট্রোল রুম', 'Control room')} href="/control" />}<Row icon="alert" title={t('এই ফোন থেকে পাঠানো SOS', 'SOS sent from this phone')} href="/my" />{home && <Row icon="family" title={t('পরিবার', 'Family')} href="/family" />}</div></Section>}
            <div className="card rows"><Row icon="gear" title={t('সেটিংস', 'Settings')} text={t('ভাষা, লোকেশন, নোটিফিকেশন', 'Language, location, notifications')} href="/settings" /><Row icon="exit" tone="text-sosdark" title={t('লগ আউট', 'Log out')} onClick={async () => setAsk(((await kvGet<unknown[]>('todo')) ?? []).length ? 'late' : 'out')} end={<span />} /></div>
          </div>
        </div>
      </>}
      <Sheet open={!!form && !!me} onClose={() => setForm(null)} title={form ? TITLE[form] : ''}>{form && me && <Edit key={form} me={me} form={form} onDone={(m) => { setForm(null); setMsg(m); scrollTo({ top: 0 }) }} />}</Sheet>
      <Ask open={ask === 'home'} onClose={() => setAsk('')} title={t('পরিবার সরাবেন?', 'Remove the family?')} text={t(`আইডি ${home?.code ?? ''} আগে লিখে রাখুন। কন্ট্রোল রুমে নিবন্ধন থাকবে, কিন্তু এই ফোন থেকে আর জানানো যাবে না।`, `Write down the ID ${home?.code ?? ''} first. The control room keeps the registration, but this phone can no longer update it.`)} yes={t('সরান', 'Remove')} onYes={async () => { await kvDel(`home:${mode}`); await kvSet(`last:${mode}`, null); setHome(null) }} />
      <Ask open={ask === 'out' || ask === 'late'} onClose={() => setAsk('')} title={t('লগ আউট করবেন?', 'Log out?')} text={ask === 'late' ? t('কিছু আপডেট এখনো পাঠানো হয়নি। বের হলে সেগুলো হারিয়ে যাবে।', 'Some updates are not sent yet. They are lost if you log out.') : t('এই ফোনে জমা থাকা SOS আর পরিবারের তথ্য থেকে যাবে।', 'The SOS and the family saved on this phone stay here.')} yes={t('লগ আউট', 'Log out')} onYes={() => void signOut()} />
    </Shell>
  )
}
