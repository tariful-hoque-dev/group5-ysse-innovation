'use client'
import { useState } from 'react'
import type { Role } from '@/core/actions'
import { ROLE_LABEL } from '@/core/account'
import { useLang } from '@/lib/lang'
import { post } from '@/lib/post'
import { Note } from '../kit'

/** People of the control room and crews of an organisation. Nobody can sign up for these: only an admin makes them. */
export function NewStaff({ onMade }: { onMade: () => void }) {
  const { t, say } = useLang(), [err, setErr] = useState(''), [made, setMade] = useState<{ email: string; password: string } | null>(null), [busy, setBusy] = useState(false), [role, setRole] = useState<Role>('operator')
  const DO: Record<string, string> = { operator: t('ঘটনা দেখেন, দল পাঠান', 'Sees the cases and sends teams'), responder: t('সংগঠনের একটি দলের ফোন। পরে তালিকা থেকে দল বেছে দিন।', 'The phone of a crew. Choose the team in the list afterwards.'), volunteer: t('রিপোর্ট লেখেন, পরিবার নিবন্ধন করেন', 'Writes reports and registers families'), admin: t('সব পারেন, অ্যাকাউন্টও', 'May do everything, also accounts') }
  return (
    <div className="space-y-4">
      {made && <Note tone="good"><b className="block">{t('অ্যাকাউন্ট তৈরি হয়েছে। এই পাসওয়ার্ড আর দেখানো হবে না, এখনই দিয়ে দিন।', 'The account is ready. This password is shown only once, so hand it over now.')}</b><span className="mt-1 block break-all select-all">{made.email}<br /><b>{made.password}</b></span></Note>}
      <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el), email = String(f.get('email')); setBusy(true); setErr(''); const r = await post('/api/staff', { name: f.get('name'), email, role, team_id: null }); setBusy(false); if (!r.ok) return setErr(t(r.bn, r.en)); setMade({ email, password: String(r.data.password) }); el.reset(); onMade() }}>
        <label className="block"><span className="label">{t('নাম', 'Name')}</span><input name="name" className="field" required maxLength={80} /></label>
        <label className="block"><span className="label">{t('ইমেইল', 'E-mail')}</span><input name="email" type="email" className="field" required maxLength={120} /></label>
        <label className="block"><span className="label">{t('দায়িত্ব', 'Role')}</span><select className="field" value={role} onChange={(e) => setRole(e.target.value as Role)}>{(['operator', 'responder', 'volunteer', 'admin'] as const).map((k) => <option key={k} value={k}>{say(ROLE_LABEL[k])}</option>)}</select><span className="mt-1 block text-[14.5px] text-soft">{DO[role]}</span></label>
        {err && <Note tone="bad">{err}</Note>}
        <button className="btn btn-main w-full" disabled={busy}>{busy ? t('তৈরি হচ্ছে…', 'Creating…') : t('অ্যাকাউন্ট তৈরি করুন', 'Create the account')}</button>
      </form>
    </div>
  )
}
