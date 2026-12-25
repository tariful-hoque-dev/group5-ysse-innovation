'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { landing, mobile, phoneAddress, weakPassword } from '@/core/account'
import { signIn, useAccount } from '@/lib/account'
import { useLang } from '@/lib/lang'
import { post } from '@/lib/post'
import { Field, Password, PlaceForm, WorkForm, type SavedPlace, type Work } from '@/ui/account'
import { Note, Shell } from '@/ui/kit'
import { useReady } from '@/lib/ready'

export default function SignUp() {
  const { t, say } = useLang(), up = useReady(), me = useAccount(), [as, setAs] = useState<'user' | 'volunteer'>('user'), vol = as === 'volunteer'
  const [f, set] = useState({ name: '', phone: '', email: '', contact_name: '', contact_phone: '', pass: '', again: '' }), [where, setWhere] = useState<SavedPlace>({ place: '', district: '', at: null }), [work, setWork] = useState<Work>({ kind: '', skills: [], about: '' })
  const [ok, setOk] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [tried, setTried] = useState(false)
  useEffect(() => { if (new URLSearchParams(location.search).get('as') === 'volunteer') setAs('volunteer') }, [])
  useEffect(() => { if (me && !busy) location.replace(landing(me.role)) }, [me]) // eslint-disable-line react-hooks/exhaustive-deps
  const text = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }) })
  const phone = mobile(f.phone), weak = weakPassword(f.pass, phone), bad = { name: !f.name.trim() ? t('নাম লিখুন', 'Enter your name') : '', phone: !phone ? t('১১ সংখ্যার মোবাইল নম্বর লিখুন, যেমন 01712345678', 'Enter a mobile number with 11 digits, for example 01712345678') : '', pass: weak ? say(weak) : '', again: f.again !== f.pass ? t('দুটি পাসওয়ার্ড এক নয়', 'The two passwords are not the same') : '', contact: f.contact_phone.trim() && !mobile(f.contact_phone) ? t('নম্বরটি আরেকবার দেখুন', 'Check the number once more') : '', work: vol && !work.kind ? t('উদ্ধারে কীভাবে যাবেন, বেছে নিন', 'Choose how you move in a rescue') : '', district: vol && !where.district ? t('কাজের জেলা বেছে নিন', 'Choose the district you work in') : '', ok: !ok ? t('সম্মতির ঘরে টিক দিন', 'Tick the consent box') : '' }
  const submit = async () => {
    setTried(true)
    const first = Object.values(bad).find(Boolean); if (first) { setErr(first); return }
    setBusy(true); setErr('')
    const r = await post('/api/account/signup', { as, name: f.name, phone, email: f.email.trim() || null, contact_name: f.contact_name, contact_phone: f.contact_phone, password: f.pass, consent: true, place: where.place, district: where.district || null, ...(where.at ?? {}), ...(vol ? { kind: work.kind, skills: work.skills, about: work.about } : {}) })
    if (!r.ok) { setErr(r.network && !navigator.onLine ? t('অ্যাকাউন্ট খুলতে ইন্টারনেট লাগে।', 'Making an account needs internet.') : t(r.bn, r.en)); setBusy(false); return }
    const s = await signIn(phoneAddress(phone!), f.pass)
    location.assign(s.ok ? (vol ? '/profile?new=1' : '/') : '/login?made=1')
  }
  return (
    <Shell title={vol ? t('স্বেচ্ছাসেবী সাইন আপ', 'Volunteer sign up') : t('সাইন আপ', 'Sign up')} back="/" intro={vol ? t('অ্যাডমিন যাচাই করার পর কাজে নামতে পারবেন', 'You can start after an admin has checked you') : t('একবার খুললে SOS দেওয়া আরও সহজ', 'With an account, sending an SOS is easier')}>
      <form className="mx-auto w-full max-w-[520px] space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
        <div className="seg" role="group" aria-label={t('অ্যাকাউন্টের ধরন', 'Kind of account')}>{([['user', t('ব্যবহারকারী', 'User')], ['volunteer', t('স্বেচ্ছাসেবী', 'Volunteer')]] as const).map(([k, l]) => <button type="button" key={k} aria-pressed={as === k} onClick={() => setAs(k)}>{l}</button>)}</div>
        {vol && <Note>{t('অ্যাকাউন্ট খোলার পর একজন অ্যাডমিন আপনাকে ফোন করে যাচাই করবেন। অনুমোদনের আগে কোনো SOS বা কারও তথ্য দেখতে পাবেন না।', 'After you sign up, an admin phones you to check who you are. Before the approval you cannot see any SOS or anybody’s details.')}</Note>}
        <section className="card space-y-4 p-5">
          <Field id="name" label={t('পুরো নাম', 'Full name')} bad={tried ? bad.name : ''}>{(x) => <input {...x} className="field" autoComplete="name" maxLength={80} {...text('name')} />}</Field>
          <Field id="phone" label={t('মোবাইল নম্বর', 'Mobile number')} help={t('এই নম্বর দিয়ে লগইন করবেন, আর বিপদে এই নম্বরে ফোন যাবে।', 'You log in with this number, and we call it in an emergency.')} bad={tried ? bad.phone : ''}>{(x) => <input {...x} className="field tnum" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="01XXXXXXXXX" {...text('phone')} />}</Field>
          <Field id="email" label={t('ইমেইল (না দিলেও চলবে)', 'E-mail (optional)')}>{(x) => <input {...x} className="field" type="email" autoComplete="email" maxLength={120} {...text('email')} />}</Field>
          <Field id="pass" label={t('পাসওয়ার্ড', 'Password')} help={t('অন্তত ৮ অক্ষর, অক্ষর আর সংখ্যা মিলিয়ে', 'At least 8 characters, with letters and numbers')} bad={tried ? bad.pass : ''}>{(x) => <Password {...x} fresh value={f.pass} set={(pass) => set({ ...f, pass })} />}</Field>
          <Field id="again" label={t('পাসওয়ার্ড আবার লিখুন', 'The password once more')} bad={tried ? bad.again : ''}>{(x) => <Password {...x} fresh value={f.again} set={(again) => set({ ...f, again })} />}</Field>
        </section>
        {vol && <section className="card space-y-4 p-5"><WorkForm value={work} set={setWork} /></section>}
        <section className="card space-y-4 p-5"><h2 className="text-[17px] font-bold">{t('জরুরি যোগাযোগ (না দিলেও চলবে)', 'Emergency contact (optional)')}</h2>
          <div className="grid gap-4 sm:grid-cols-2"><Field id="cname" label={t('নাম', 'Name')}>{(x) => <input {...x} className="field" maxLength={80} {...text('contact_name')} />}</Field><Field id="cphone" label={t('মোবাইল', 'Mobile')} bad={tried ? bad.contact : ''}>{(x) => <input {...x} className="field tnum" inputMode="tel" maxLength={20} {...text('contact_phone')} />}</Field></div></section>
        <div className="card p-4"><PlaceForm value={where} set={setWhere} need={vol} why={vol ? t('কোন এলাকার SOS আপনাকে জানানো হবে, তা ঠিক করতে লাগে। কাজে থাকার সময় জায়গা দেখাবেন কি না, পরে আপনিই ঠিক করবেন।', 'It decides which SOS you hear about. Whether you share your place while on duty is your choice, later.') : t('SOS-এর সময় GPS কাজ না করলে কাজে লাগে। শুধু আপনি আর কন্ট্রোল রুম দেখে, আর এটি পরে বদলানো যায়।', 'It helps when GPS fails during an SOS. Only you and the control room see it, and you can change it later.')} /></div>
        <label className="flex cursor-pointer items-start gap-3 px-1"><input type="checkbox" className="mt-1 size-5 accent-[#014c2b]" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>{t('আমার তথ্য উদ্ধারের কাজে ResQNet-এ রাখা যাবে।', 'ResQNet may keep my details for rescue work.')} <Link href="/about" className="font-semibold text-deep underline">{t('কী রাখা হয়', 'What is kept')}</Link></span></label>
        {err && <Note tone="bad">{err}</Note>}
        <button className="btn btn-main w-full" disabled={!up || busy}>{busy ? t('অ্যাকাউন্ট খোলা হচ্ছে…', 'Making your account…') : t('অ্যাকাউন্ট খুলুন', 'Make my account')}</button>
        <p className="text-center text-[15px]">{t('আগেই অ্যাকাউন্ট আছে?', 'Already have an account?')} <Link href="/login" className="font-semibold text-deep underline">{t('লগইন', 'Log in')}</Link></p>
      </form>
    </Shell>
  )
}
