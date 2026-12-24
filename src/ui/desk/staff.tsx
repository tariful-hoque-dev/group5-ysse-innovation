'use client'
import { useCallback, useEffect, useState } from 'react'
import type { Role } from '@/core/actions'
import { supa } from '@/lib/auth'
import { useLang } from '@/lib/lang'
import { post } from '@/lib/usestaff'
import { useDesk } from './desk'

type P = { user_id: string; name: string; role: Role; team_id: string | null; active: boolean }
const ROLE: Record<Role, { bn: string; en: string }> = { admin: { bn: 'অ্যাডমিন', en: 'Admin' }, operator: { bn: 'অপারেটর', en: 'Operator' }, responder: { bn: 'উদ্ধারকারী', en: 'Responder' }, volunteer: { bn: 'স্বেচ্ছাসেবী', en: 'Volunteer' } }
export function Staff() {
  const { t, say } = useLang(), { world, mode } = useDesk(), [list, setList] = useState<P[]>([]), [err, setErr] = useState(''), [made, setMade] = useState<{ email: string; password: string } | null>(null), [busy, setBusy] = useState(false), [role, setRole] = useState<Role>('responder')
  const load = useCallback(async () => { const { data } = await supa()!.from('profiles').select('user_id, name, role, team_id, active').order('name'); setList((data ?? []) as P[]) }, [])
  useEffect(() => { void load() }, [load])
  const save = async (b: Record<string, unknown>) => { setBusy(true); setErr(''); const r = await post('/api/staff', b); setBusy(false); if (!r.ok) setErr(t(r.bn, r.en)); else { await load(); return r.data } return null }
  const teams = (v: string | null, on: (id: string | null) => void, id: string) => <select aria-label={t('দল', 'Team')} id={id} className="field !min-h-10 !py-1" value={v ?? ''} onChange={(e) => on(e.target.value || null)}><option value="">{t('দল নেই', 'No team')}</option>{v && !world.teams.some((x) => x.id === v) && <option value={v}>{mode === 'live' ? t('মহড়ার একটি দল', 'A Drill team') : t('আসল একটি দল', 'A Live team')}</option>}{world.teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
  return (
    <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 py-4">
      <section><h2 className="text-[22px] font-bold text-deep">{t('স্বেচ্ছাসেবী ও দায়িত্ব', 'Volunteers and roles')}</h2><p className="mb-2 text-[15px] text-soft">{mode === 'live' ? t('এখানে আসল দল দেখা যাচ্ছে। মহড়ার দল দিতে উপরে “মহড়া” বাছুন।', 'Live teams are listed here. Choose Drill above to give someone a practice team.') : t('এখানে মহড়ার দল দেখা যাচ্ছে।', 'Practice teams are listed here.')}</p>
        <ul>{list.map((p) => <li key={p.user_id} className={`border-t border-line py-3 ${p.active ? '' : 'opacity-60'}`}><p className="flex items-baseline gap-2"><b className="flex-1">{p.name}</b><span className="text-[15px]">{say(ROLE[p.role])}</span></p>
          <div className="mt-1.5 flex gap-2">{p.role === 'responder' && teams(p.team_id, (team_id) => save({ user_id: p.user_id, team_id }), `t-${p.user_id}`)}{p.role !== 'admin' && <button className="btn btn-small" disabled={busy} onClick={() => save({ user_id: p.user_id, active: !p.active })}>{p.active ? t('বন্ধ করুন', 'Turn off') : t('চালু করুন', 'Turn on')}</button>}</div></li>)}</ul>
      </section>
      <section><h2 className="mb-2 text-[22px] font-bold text-deep">{t('নতুন স্বেচ্ছাসেবী', 'New volunteer')}</h2>
        {made && <div className="mb-3 rounded border border-deep bg-pale p-3"><p className="font-bold">{t('একাউন্ট তৈরি হয়েছে। এই পাসওয়ার্ড আর দেখানো হবে না, এখনই দিয়ে দিন।', 'The account is ready. This password is shown only once, so hand it over now.')}</p><p className="mt-2 break-all">{made.email}<br /><code className="text-[19px] font-bold">{made.password}</code></p><button className="mt-1 min-h-9 font-semibold underline" onClick={() => setMade(null)}>{t('দেওয়া হয়েছে', 'Done')}</button></div>}
        <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); const el = e.currentTarget, f = new FormData(el), email = String(f.get('email')), r = await save({ name: f.get('name'), email, role, team_id: null }); if (r?.password) { setMade({ email, password: String(r.password) }); el.reset() } }}>
          <label className="block"><span className="label">{t('নাম', 'Name')}</span><input name="name" className="field" required maxLength={80} /></label>
          <label className="block"><span className="label">{t('ইমেইল', 'E-mail')}</span><input name="email" type="email" className="field" required maxLength={120} /></label>
          <label className="block"><span className="label">{t('দায়িত্ব', 'Role')}</span><select className="field" value={role} onChange={(e) => setRole(e.target.value as Role)}>{Object.entries(ROLE).map(([k, v]) => <option key={k} value={k}>{say(v)}</option>)}</select></label>
          {err && <p role="alert" className="font-semibold text-sosdark">{err}</p>}
          <button className="btn btn-main" disabled={busy}>{t('একাউন্ট তৈরি করুন', 'Create the account')}</button>
        </form></section>
    </div>
  )
}
