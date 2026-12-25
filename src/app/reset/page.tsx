'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { isEmail, landing, mobile, phoneAddress, weakPassword } from '@/core/account'
import { signIn } from '@/lib/account'
import { supa } from '@/lib/auth'
import { useLang } from '@/lib/lang'
import { post } from '@/lib/post'
import { Field, Password } from '@/ui/account'
import { Note, Shell } from '@/ui/kit'
import { useReady } from '@/lib/ready'

/** A forgotten password. By phone: a code that comes by e-mail or from an admin who calls. For the control room: a link by e-mail. */
export default function Reset() {
  const { t, say } = useLang(), up = useReady(), [step, setStep] = useState<'ask' | 'code' | 'mail' | 'sent' | 'fresh'>('ask'), [phone, setPhone] = useState(''), [mail, setMail] = useState(''), [code, setCode] = useState(''), [pass, setPass] = useState(''), [again, setAgain] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (new URLSearchParams(location.search).get('as') === 'control') setStep('mail')
    // Whoever comes from the link in the e-mail is signed in for this one thing.
    if (/type=recovery/.test(location.hash)) setStep('fresh')
    if (/error_code|error=/.test(location.hash)) { setStep('mail'); setErr(t('লিংকটি পুরনো বা ব্যবহার হয়ে গেছে। আবার চান।', 'The link is too old or already used. Ask for a new one.')) }
    const s = supa()?.auth.onAuthStateChange((e) => { if (e === 'PASSWORD_RECOVERY') setStep('fresh') })
    return () => s?.data.subscription.unsubscribe()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const no = mobile(phone), run = async (f: () => Promise<void>) => { setBusy(true); setErr(''); try { await f() } catch { setErr(t('ইন্টারনেট পাওয়া যায়নি। আবার চেষ্টা করুন।', 'There is no internet connection. Try again.')) } setBusy(false) }
  const good = () => { const w = weakPassword(pass, no); if (w) { setErr(say(w)); return false } if (pass !== again) { setErr(t('দুটি পাসওয়ার্ড এক নয়', 'The two passwords are not the same')); return false } return true }
  const ask = () => run(async () => { if (!no) return setErr(t('১১ সংখ্যার মোবাইল নম্বর লিখুন', 'Enter a mobile number with 11 digits')); const r = await post('/api/account/forgot', { phone: no }); if (r.ok) setStep('code'); else setErr(t(r.bn, r.en)) })
  const change = () => run(async () => {
    if (!good()) return
    const r = await post('/api/account/reset', { phone: no, code, password: pass }); if (!r.ok) return setErr(t(r.bn, r.en))
    const s = await signIn(phoneAddress(no!), pass)
    // Whoever still used the old password on another phone is signed out there.
    if (s.ok) await supa()?.auth.signOut({ scope: 'others' }).catch(() => {})
    location.assign(s.ok ? s.to : '/login?new=1')
  })
  const link = () => run(async () => { if (!isEmail(mail.trim())) return setErr(t('সঠিক ইমেইল লিখুন', 'Enter a correct e-mail address')); const r = await supa()?.auth.resetPasswordForEmail(mail.trim(), { redirectTo: `${location.origin}/reset` }); if (r?.error && r.error.status === 429) return setErr(t('অনেকবার চাওয়া হয়েছে। কিছুক্ষণ পরে আবার করুন।', 'Asked too often. Try again a little later.')); if (!r || (r.error && !r.error.status)) throw 0; setStep('sent') })
  const fresh = () => run(async () => {
    if (!good()) return
    const s = supa()!, r = await s.auth.updateUser({ password: pass }); if (r.error) return setErr(t('পাসওয়ার্ড বদলানো যায়নি। লিংকটি আবার চান।', 'The password could not be changed. Ask for a new link.'))
    await s.auth.signOut({ scope: 'others' }).catch(() => {})
    const p = await s.from('profiles').select('role').eq('user_id', r.data.user.id).maybeSingle(); location.assign(p.data ? landing(p.data.role) : '/login?new=1')
  })
  const two = <><Field id="pass" label={t('নতুন পাসওয়ার্ড', 'New password')} help={t('অন্তত ৮ অক্ষর, অক্ষর আর সংখ্যা মিলিয়ে', 'At least 8 characters, with letters and numbers')}>{(x) => <Password {...x} fresh value={pass} set={setPass} />}</Field><Field id="again" label={t('আবার লিখুন', 'Once more')}>{(x) => <Password {...x} fresh value={again} set={setAgain} />}</Field></>
  const go = { ask, code: change, mail: link, fresh, sent: () => {} }[step], word = { ask: t('কোড চাই', 'Ask for a code'), code: t('পাসওয়ার্ড বদলান', 'Change the password'), mail: t('লিংক পাঠান', 'Send the link'), fresh: t('পাসওয়ার্ড রাখুন', 'Save the password'), sent: '' }[step]
  return (
    <Shell title={t('নতুন পাসওয়ার্ড', 'New password')} back="/login" intro={t('নম্বর যাচাই করে নতুন পাসওয়ার্ড দিন', 'Confirm your number, then choose a new password')}>
      <form className="card mx-auto w-full max-w-[460px] space-y-4 p-5" noValidate onSubmit={(e) => { e.preventDefault(); void go() }}>
        {step === 'ask' && <><p className="text-soft">{t('যে মোবাইল নম্বর দিয়ে অ্যাকাউন্ট খুলেছেন, সেটি লিখুন।', 'Enter the mobile number of your account.')}</p><Field id="phone" label={t('মোবাইল নম্বর', 'Mobile number')}>{(x) => <input {...x} className="field tnum" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="01XXXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />}</Field></>}
        {step === 'code' && <><Note>{t('এই নম্বরে অ্যাকাউন্ট থাকলে ৮ সংখ্যার কোড আসবে: ইমেইল দেওয়া থাকলে ইমেইলে, না হলে একজন অ্যাডমিন আপনার নম্বরে ফোন করে কোডটি বলবেন। ResQNet এখন SMS পাঠাতে পারে না।', 'If this number has an account, an 8-digit code will come: by e-mail if you gave one, otherwise an admin calls your number and reads it to you. ResQNet cannot send an SMS now.')}</Note><Field id="code" label={t('৮ সংখ্যার কোড', 'The 8-digit code')} help={t('কোড ৩০ মিনিট চলে। কাউকে বলবেন না।', 'The code works for 30 minutes. Tell it to nobody.')}>{(x) => <input {...x} className="field tnum !text-[21px] tracking-widest" inputMode="numeric" autoComplete="one-time-code" maxLength={11} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>{two}</>}
        {step === 'mail' && <><p className="text-soft">{t('কন্ট্রোল রুমের অ্যাকাউন্টের ইমেইল লিখুন। সেখানে একটি লিংক যাবে।', 'Enter the e-mail of your control room account. A link goes there.')}</p><Field id="mail" label={t('ইমেইল', 'E-mail')}>{(x) => <input {...x} className="field" type="email" autoComplete="email" maxLength={120} value={mail} onChange={(e) => setMail(e.target.value)} />}</Field></>}
        {step === 'sent' && <Note tone="good">{t('এই ইমেইলে অ্যাকাউন্ট থাকলে একটি লিংক যাবে। Spam ফোল্ডারও দেখুন। ১৫ মিনিটেও না এলে একজন অ্যাডমিনকে বলুন।', 'If this e-mail has an account, a link is sent. Look in the spam folder too. If nothing comes within 15 minutes, ask an admin.')}</Note>}
        {step === 'fresh' && <><p className="text-soft">{t('এখন নতুন পাসওয়ার্ড দিন।', 'Now choose a new password.')}</p>{two}</>}
        {err && <Note tone="bad">{err}</Note>}
        {word && <button className="btn btn-main w-full" disabled={!up || busy || (step === 'code' && !code.trim())}>{busy ? t('একটু অপেক্ষা করুন…', 'One moment…') : word}</button>}
        {step === 'ask' && <button type="button" className="press min-h-11 w-full rounded-sm font-semibold text-deep underline" onClick={() => { if (!no) return setErr(t('আগে মোবাইল নম্বর লিখুন', 'Enter the mobile number first')); setErr(''); setStep('code') }}>{t('আমার কাছে কোড আছে', 'I already have a code')}</button>}
        {step === 'code' && <button type="button" className="press min-h-11 w-full rounded-sm font-semibold text-deep underline" onClick={() => { setStep('ask'); setErr('') }}>{t('নম্বর বদলান', 'Change the number')}</button>}
        {step === 'ask' && <button type="button" className="press min-h-11 w-full rounded-sm text-[15px] text-soft underline" onClick={() => { setStep('mail'); setErr('') }}>{t('আমার অ্যাকাউন্ট ইমেইল দিয়ে খোলা', 'My account uses an e-mail')}</button>}
      </form>
      <p className="mt-4 text-center"><Link href="/login" className="inline-block min-h-11 content-center font-semibold text-deep underline">{t('লগইনে ফিরে যান', 'Back to the login')}</Link></p>
    </Shell>
  )
}
