'use client'
import { useState } from 'react'
import { UNIONS, unionById } from '@/core/geo'
import type { PublicAlert } from '@/core/types'
import { useAgo, useClock, useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { radioKeys } from '../kit'
import { useDesk } from './desk'

export const ALERT_LEVEL = { danger: { bn: 'বিপদ', en: 'Danger' }, watch: { bn: 'সতর্ক থাকুন', en: 'Be careful' }, info: { bn: 'জানার জন্য', en: 'Information' } }
/** Messages for everybody. They show on the home page and in the notifications of each phone that opens the app. */
export function Alerts() {
  const { world, act, busy, now, mode } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), clock = useClock()
  const [level, setLevel] = useState<PublicAlert['level']>('watch'), [where, setWhere] = useState(''), [sure, setSure] = useState(false)
  const list = [...(world.public_alerts ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), on = list.filter((a) => a.ends_at > now), upazilas = [...new Map(UNIONS.map((u) => [u.upazila, u.upazila_bn]))]
  const place = (a: PublicAlert) => { if (!a.union_ids.length) return t('পুরো ফেনী', 'All of Feni'); const ups = [...new Set(a.union_ids.map((u) => unionById(u)).map((u) => (lang === 'bn' ? u?.upazila_bn : u?.upazila)))]; return ups.join(', ') }
  return (
    <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 py-4">
      <section><h2 className="text-[22px] font-bold text-deep">{t('এখন যা দেখানো হচ্ছে', 'Showing now')}</h2>
        {!on.length && <p className="mt-1 text-soft">{t('এখন কোনো সতর্কতা চালু নেই।', 'No alert is on now.')}</p>}
        <ul>{on.map((a) => <li key={a.id} className="border-t border-line py-3"><p className="flex items-start gap-2"><Icon name={a.level === 'info' ? 'info' : 'alert'} size={20} className={`mt-0.5 ${a.level === 'danger' ? 'text-sos' : 'text-deep'}`} /><span className="min-w-0 flex-1 break-words"><b>{t(a.title_bn || a.bn, a.title_en ?? (a.title_bn || (a.en ?? a.bn)))}</b>{a.title_bn && <span className="block">{t(a.bn, a.en ?? a.bn)}</span>}</span></p><p className="mt-1 text-[14.5px] text-soft">{say(ALERT_LEVEL[a.level])} · {a.verified ? t('যাচাই করা', 'Verified') : t('যাচাই হয়নি', 'Not verified')} · {place(a)} · {a.created_by}, {ago(a.created_at, Date.parse(now))}{a.source && ` · ${t('সূত্র', 'Source')}: ${a.source}`}<br />{t('শেষ হবে', 'Ends')} {clock(a.ends_at)}</p>
          <button className="btn btn-small mt-1.5" disabled={busy} onClick={() => act({ type: 'end_alert', alert_id: a.id })}>{t('এখনই বন্ধ করুন', 'End it now')}</button></li>)}</ul>
      </section>
      <section><h2 className="text-[22px] font-bold text-deep">{t('নতুন সতর্কতা', 'New alert')}</h2><p className="mb-2 text-[15px] text-soft">{mode === 'live' ? t('অ্যাপ খুললে সবাই এটি দেখবে। নিশ্চিত খবর ছাড়া দেবেন না।', 'Everybody who opens the app will see it. Publish only what is confirmed.') : t('মহড়ার সতর্কতা শুধু মহড়ার পাতায় দেখা যায়।', 'A Drill alert is shown only on Drill pages.')}</p>
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault(); const el = e.currentTarget, f = new FormData(el), s = (k: string) => String(f.get(k) ?? '').trim()
          if (mode === 'live' && !confirm(t('এটি আসল সতর্কতা। সবাই দেখবে। প্রকাশ করবেন?', 'This is a real alert that everybody will see. Publish it?'))) return
          const url = s('url')
          if (await act({ type: 'alert', level, title_bn: s('title_bn') || null, title_en: s('title_en') || null, bn: s('bn'), en: s('en') || null, steps_bn: s('steps_bn') || null, steps_en: s('steps_en') || null, verified: sure, source: s('source') || null, source_url: /^https?:\/\//.test(url) ? url : null, hours: Number(s('hours')) || 12, union_ids: where ? UNIONS.filter((u) => u.upazila === where).map((u) => u.id) : [] })) { el.reset(); setSure(false) }
        }}>
          <div role="radiogroup" onKeyDown={radioKeys} aria-label={t('ধরন', 'Kind')} className="grid grid-cols-3 gap-2">{(['danger', 'watch', 'info'] as const).map((k) => <button type="button" key={k} role="radio" aria-checked={level === k} onClick={() => setLevel(k)} className={`btn btn-small ${level === k ? 'btn-main' : ''}`}>{say(ALERT_LEVEL[k])}</button>)}</div>
          <label className="block"><span className="label">{t('শিরোনাম (বাংলা)', 'Headline (Bangla)')}</span><input name="title_bn" className="field" maxLength={120} placeholder={t('যেমন: মুহুরী নদীর পানি বিপদসীমার উপরে', 'In Bangla')} /></label>
          <label className="block"><span className="label">{t('বার্তা (বাংলা)', 'Message (Bangla)')}</span><textarea name="bn" className="field" rows={3} required minLength={5} maxLength={300} placeholder={t('যেমন: পরশুরামে পানি বাড়ছে। নিচু ঘর থেকে সরে যান।', 'In Bangla, for the people of Feni')} /></label>
          <label className="block"><span className="label">{t('কী করবেন (না দিলেও চলবে)', 'What to do (optional)')}</span><textarea name="steps_bn" className="field" rows={2} maxLength={300} /></label>
          <details className="rounded bg-mist px-3"><summary className="min-h-11 cursor-pointer content-center font-medium">{t('ইংরেজিতেও দিন', 'Add English too')}</summary><div className="space-y-3 pb-3"><label className="block"><span className="label">{t('শিরোনাম', 'Headline')}</span><input name="title_en" className="field" maxLength={120} /></label><label className="block"><span className="label">{t('বার্তা', 'Message')}</span><textarea name="en" className="field" rows={2} maxLength={300} /></label><label className="block"><span className="label">{t('কী করবেন', 'What to do')}</span><textarea name="steps_en" className="field" rows={2} maxLength={300} /></label></div></details>
          <div className="grid grid-cols-2 gap-3"><label><span className="label">{t('কোথায়', 'Where')}</span><select className="field" value={where} onChange={(e) => setWhere(e.target.value)}><option value="">{t('পুরো ফেনী', 'All of Feni')}</option>{upazilas.map(([en, bn]) => <option key={en} value={en}>{lang === 'bn' ? bn : en}</option>)}</select></label>
            <label><span className="label">{t('কতক্ষণ', 'For how long')}</span><select name="hours" className="field" defaultValue="12">{[3, 6, 12, 24, 48].map((h) => <option key={h} value={h}>{t(`${n(h)} ঘণ্টা`, `${h} hours`)}</option>)}</select></label></div>
          <label className="block"><span className="label">{t('খবরের সূত্র', 'Source of the news')}</span><input name="source" className="field" maxLength={160} placeholder="FFWC" required={sure} /></label>
          <label className="block"><span className="label">{t('সূত্রের লিংক (থাকলে)', 'Link to the source (if any)')}</span><input name="url" type="url" className="field" maxLength={400} placeholder="https://" /></label>
          <label className="flex min-h-11 cursor-pointer items-start gap-3"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#014c2b]" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span className="leading-snug"><b className="font-semibold">{t('আমি সূত্রের সাথে মিলিয়ে দেখেছি', 'I have checked it against the source')}</b><span className="block text-[14.5px] text-soft">{t('টিক না দিলে “যাচাই হয়নি” লেখা থাকবে।', 'Without this it is shown as “Not verified”.')}</span></span></label>
          <button className="btn btn-main" disabled={busy}>{t('প্রকাশ করুন', 'Publish')}</button>
        </form></section>
    </div>
  )
}
