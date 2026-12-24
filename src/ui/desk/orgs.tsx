'use client'
import { useState } from 'react'
import type { Organization } from '@/core/types'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { useDesk } from './desk'

const KIND: Record<Organization['kind'], { bn: string; en: string }> = { government: { bn: 'সরকারি', en: 'Government' }, ngo: { bn: 'এনজিও', en: 'NGO' }, volunteer: { bn: 'স্বেচ্ছাসেবী', en: 'Volunteers' }, fire: { bn: 'ফায়ার সার্ভিস', en: 'Fire service' }, medical: { bn: 'চিকিৎসা', en: 'Medical' }, other: { bn: 'অন্য', en: 'Other' } }
/** Groups that send us reports or teams. Only an admin can say that one is checked. */
export function Orgs() {
  const { world, act, busy, who } = useDesk(), { t, n, say } = useLang(), [open, setOpen] = useState(false), list = world.organizations ?? [], admin = who.role === 'admin'
  return (
    <section><h2 className="text-[22px] font-bold text-deep">{t('সংগঠন', 'Organisations')}</h2><p className="mb-2 text-[15px] text-soft">{t('যাচাই করা সংগঠনের রিপোর্ট বেশি নির্ভরযোগ্য ধরা হয়।', 'A report from a checked organisation counts as more reliable.')}</p>
      {!list.length && <p className="text-soft">{t('এখনো কোনো সংগঠন নেই।', 'No organisation yet.')}</p>}
      <ul>{list.map((o) => <li key={o.id} className="flex items-center gap-3 border-t border-line py-2.5"><Icon name={o.verified ? 'shield' : 'people'} size={24} className={o.verified ? 'text-leafdark' : 'text-soft'} /><div className="min-w-0 flex-1 leading-snug"><p className="font-bold break-words">{o.name}</p><p className="text-[15px] text-soft">{say(KIND[o.kind])} · {o.verified ? <b className="text-leafdark">{t('যাচাই করা', 'Checked')}</b> : t('যাচাই হয়নি', 'Not checked')} · {t(`দল ${n(world.teams.filter((x) => x.org_id === o.id).length)}, রিপোর্ট ${n(world.reports.filter((r) => r.org_id === o.id).length)}`, `${world.teams.filter((x) => x.org_id === o.id).length} teams, ${world.reports.filter((r) => r.org_id === o.id).length} reports`)}</p></div>
        {admin && <button className="btn btn-small" disabled={busy} onClick={() => act({ type: 'org', row: { id: o.id, verified: !o.verified } })}>{o.verified ? t('যাচাই তুলে নিন', 'Not checked') : t('যাচাই করেছি', 'Mark as checked')}</button>}</li>)}</ul>
      {admin ? <div className="mt-3"><button className="btn btn-small" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="plus" size={18} />{t('সংগঠন যোগ করুন', 'Add an organisation')}</button></div> : <p className="mt-2 text-[14.5px] text-soft">{t('শুধু অ্যাডমিন যোগ বা যাচাই করতে পারেন।', 'Only an admin can add or check one.')}</p>}
      {open && <form className="mt-3 space-y-3 bg-mist p-3" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await act({ type: 'org', row: { name: String(f.get('name')), kind: f.get('kind') as Organization['kind'], phone: String(f.get('phone') ?? '') || null } })) setOpen(false) }}>
        <label className="block"><span className="label">{t('নাম', 'Name')}</span><input name="name" className="field" required maxLength={120} /></label>
        <div className="grid grid-cols-2 gap-3"><label><span className="label">{t('ধরন', 'Kind')}</span><select name="kind" className="field">{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{say(v)}</option>)}</select></label><label><span className="label">{t('ফোন', 'Phone')}</span><input name="phone" className="field tnum" inputMode="tel" maxLength={20} /></label></div>
        <button className="btn btn-main btn-small" disabled={busy}>{t('যোগ করুন', 'Add')}</button></form>}
    </section>
  )
}
