'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { isEmail, landing, mobile, phoneAddress } from '@/core/account'
import { signIn, useAccount } from '@/lib/account'
import { useLang } from '@/lib/lang'
import { Field, Password } from '@/ui/account'
import { Icon } from '@/ui/icons'
import { Note, Shell } from '@/ui/kit'
import { useReady } from '@/lib/ready'

type As = 'user' | 'volunteer' | 'control'
export default function Login() {
  const { t } = useLang(), up = useReady(), go = useRouter(), me = useAccount(), [as, setAs] = useState<As>('user'), [id, setId] = useState(''), [pass, setPass] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [fresh, setFresh] = useState('')
  useEffect(() => { if (me && !busy) go.replace(landing(me.role)) }, [me, go]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const q = new URLSearchParams(location.search); setFresh(q.has('made') ? 'made' : q.has('new') ? 'new' : ''); const a = q.get('as'); if (a === 'volunteer' || a === 'control') setAs(a) }, [])
  const submit = async () => {
    const who = id.trim(), phone = mobile(who), address = isEmail(who) ? who : phone ? phoneAddress(phone) : null
    if (!address) return setErr(as === 'control' ? t('সঠিক ইমেইল লিখুন।', 'Enter a correct e-mail address.') : t('১১ সংখ্যার মোবাইল নম্বর লিখুন।', 'Enter a mobile number with 11 digits.'))
    if (!pass) return setErr(t('পাসওয়ার্ড লিখুন।', 'Enter your password.'))
    setBusy(true); setErr('')
    const r = await signIn(address, pass)
    // The page is loaded fresh, so nothing of the person before stays in memory.
    if (r.ok) return location.assign(r.to)
    setBusy(false)
    setErr(r.why === 'net' ? t('ইন্টারনেট পাওয়া যায়নি। আবার চেষ্টা করুন।', 'There is no internet connection. Try again.') : r.why === 'wrong' ? t('নম্বর, ইমেইল বা পাসওয়ার্ড ঠিক নেই।', 'The number, the e-mail or the password is wrong.') : r.why === 'off' ? t('এই অ্যাকাউন্ট বন্ধ আছে। অ্যাডমিনকে বলুন।', 'This account is turned off. Ask the admin.') : t('এখন লগইন করা যাচ্ছে না। একটু পরে চেষ্টা করুন।', 'Could not log in now. Try again shortly.'))
  }
  return (
    <Shell title={t('লগইন', 'Log in')} back="/" intro={t('আপনার অ্যাকাউন্টে প্রবেশ করুন', 'Log in to your account')}>
      <div className="mx-auto w-full max-w-[460px]">
        {fresh && <div className="mb-4"><Note tone="good">{fresh === 'made' ? t('অ্যাকাউন্ট খোলা হয়েছে। এখন লগইন করুন।', 'Your account is ready. Now log in.') : t('পাসওয়ার্ড তৈরি হয়েছে। এখন লগইন করুন।', 'Your password is ready. Now log in.')}</Note></div>}
        <form className="card space-y-4 p-5" noValidate onSubmit={(e) => { e.preventDefault(); void submit() }}>
          <div className="seg" role="group" aria-label={t('আপনি কে?', 'Who are you?')}>{([['user', t('ব্যবহারকারী', 'User')], ['volunteer', t('স্বেচ্ছাসেবী', 'Volunteer')], ['control', t('অ্যাডমিন', 'Admin')]] as [As, string][]).map(([k, l]) => <button type="button" key={k} className="!px-1 text-[15px]" aria-pressed={as === k} onClick={() => { setAs(k); setErr('') }}>{l}</button>)}</div>
          <Field id="who" label={as === 'control' ? t('ইমেইল', 'E-mail') : t('মোবাইল নম্বর', 'Mobile number')} help={as === 'volunteer' ? t('কন্ট্রোল রুম ইমেইল দিয়ে অ্যাকাউন্ট খুলে দিলে সেই ইমেইল লিখুন।', 'If the control room made your account with an e-mail, write that e-mail.') : undefined}>{(x) => <input {...x} className="field" type={as === 'control' ? 'email' : 'text'} inputMode={as === 'user' ? 'tel' : undefined} autoComplete="username" autoCapitalize="none" maxLength={120} required placeholder={as === 'control' ? '' : '01XXXXXXXXX'} value={id} onChange={(e) => setId(e.target.value)} />}</Field>
          <Field id="pass" label={t('পাসওয়ার্ড', 'Password')}>{(x) => <Password {...x} value={pass} set={setPass} />}</Field>
          {err && <Note tone="bad">{err}</Note>}
          <button className="btn btn-main w-full" disabled={!up || busy}>{busy ? t('দেখা হচ্ছে…', 'Checking…') : t('লগইন', 'Log in')}</button>
          <Link href={as === 'control' ? '/reset?as=control' : '/reset'} className="press mx-auto flex min-h-11 w-fit items-center rounded-sm px-2 font-semibold text-deep underline">{t('পাসওয়ার্ড ভুলে গেছেন?', 'Forgot your password?')}</Link>
        </form>
        {as === 'control' ? <p className="mt-4 text-center text-[15px] text-soft">{t('অ্যাডমিনের অ্যাকাউন্ট শুধু আরেকজন অ্যাডমিন খুলতে পারেন।', 'Only another admin can make an admin account.')}</p>
          : <Link href={as === 'volunteer' ? '/signup?as=volunteer' : '/signup'} className="btn mt-4 w-full">{as === 'volunteer' ? t('স্বেচ্ছাসেবী হিসেবে সাইন আপ', 'Sign up as a volunteer') : t('নতুন অ্যাকাউন্ট খুলুন', 'Make a new account')}</Link>}
        <p className="mt-5 flex items-center justify-center gap-2 text-[15px]"><Icon name="alert" size={19} className="text-sos" /><Link href="/sos" className="min-h-11 content-center font-semibold text-sosdark underline">{t('বিপদে পড়লে লগইন ছাড়াই SOS পাঠান', 'In danger, send an SOS without logging in')}</Link></p>
      </div>
    </Shell>
  )
}
