'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { supa } from '@/lib/auth'
import { useLang } from '@/lib/lang'
import { useStaff } from '@/lib/usestaff'
import { Note, Shell } from '@/ui/kit'

export default function Login() {
  const { t } = useLang(), go = useRouter(), me = useStaff(), [email, setEmail] = useState(''), [pass, setPass] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (me) go.replace(me.role === 'responder' ? '/team' : '/control') }, [me, go])
  return (
    <Shell title={t('স্বেচ্ছাসেবী সাইন ইন', 'Volunteer sign in')} back="/profile">
      <p className="mb-4 text-soft">{t('সাহায্য চাইতে সাইন ইন লাগে না। এটি শুধু কন্ট্রোল রুম, উদ্ধারকারী দল আর স্বেচ্ছাসেবীদের জন্য।', 'Nobody needs to sign in to ask for help. This is only for the control room, rescue teams and volunteers.')}</p>
      <form className="card space-y-4 p-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setErr('')
        const s = supa(), r = s ? await s.auth.signInWithPassword({ email: email.trim(), password: pass }).catch(() => null) : null
        if (!r) setErr(t('ইন্টারনেট পাওয়া যায়নি।', 'There is no internet connection.'))
        else if (r.error) setErr(!r.error.status ? t('ইন্টারনেট পাওয়া যায়নি।', 'There is no internet connection.') : r.error.status === 400 ? t('ইমেইল বা পাসওয়ার্ড ঠিক নেই।', 'The e-mail or the password is wrong.') : t('সাইন ইন করা যায়নি। একটু পরে চেষ্টা করুন।', 'Could not sign in. Try again shortly.'))
        else { const p = await s!.from('profiles').select('role, active').eq('user_id', r.data.user.id).maybeSingle(); if (p.error) { await s!.auth.signOut({ scope: 'local' }); setErr(t('সংযোগ কেটে গেছে। আবার সাইন ইন করুন।', 'The connection was lost. Please sign in again.')) } else if (!p.data?.active) { await s!.auth.signOut({ scope: 'local' }); setErr(t('এই একাউন্টে এখনো কোনো দায়িত্ব দেওয়া হয়নি। অ্যাডমিনকে বলুন।', 'This account has no role yet. Ask the admin.')) } else location.assign(p.data.role === 'responder' ? '/team' : '/control') }
        setBusy(false)
      }}>
        <div><label className="label" htmlFor="email">{t('ইমেইল', 'E-mail')}</label><input id="email" className="field" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label" htmlFor="pass">{t('পাসওয়ার্ড', 'Password')}</label><input id="pass" className="field" type="password" autoComplete="current-password" required value={pass} onChange={(e) => setPass(e.target.value)} /></div>
        {err && <Note tone="bad">{err}</Note>}
        <button className="btn btn-main w-full" disabled={busy}>{busy ? t('দেখা হচ্ছে…', 'Checking…') : t('সাইন ইন', 'Sign in')}</button>
      </form>
      <p className="mt-5">{t('একাউন্ট নেই? ', 'No account? ')}<a className="font-bold text-leafdark underline" href="/drill">{t('মহড়ায় কন্ট্রোল রুম চালিয়ে দেখুন', 'Try the control room in the Drill')}</a></p>
    </Shell>
  )
}
