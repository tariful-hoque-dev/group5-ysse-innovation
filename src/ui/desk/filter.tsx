'use client'
import { useState } from 'react'
import { UNIONS, unionById } from '@/core/geo'
import { needsCall } from '@/core/pipeline'
import { band, BAND_LABEL, DANGER_LABEL, type Band } from '@/core/score'
import type { Incident } from '@/core/types'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'

export type MapFilter = { bands: Band[]; danger: string; upazila: string; check: '' | 'verified' | 'open'; layers: { team: boolean; shelter: boolean; river: boolean; block: boolean } }
export const NO_FILTER: MapFilter = { bands: [], danger: '', upazila: '', check: '', layers: { team: true, shelter: true, river: true, block: true } }
export const passes = (f: MapFilter, i: Incident) =>
  (!f.bands.length || f.bands.includes(band(i))) && (!f.danger || i.danger === f.danger) && (!f.upazila || unionById(i.union_id)?.upazila === f.upazila)
  && (!f.check || (f.check === 'verified' ? i.verify === 'confirmed' : i.verify === 'disputed' || needsCall(i)))

export function MapFilters({ value: f, set, shown, total }: { value: MapFilter; set: (f: MapFilter) => void; shown: number; total: number }) {
  const { t, n, say, lang } = useLang(), [open, setOpen] = useState(false), ups = [...new Map(UNIONS.map((u) => [u.upazila, u.upazila_bn]))], on = shown < total || Object.values(f.layers).some((x) => !x)
  return (
    <div className="absolute top-3 left-3 z-[500] max-w-[min(330px,calc(100%-9.5rem))]">
      <button className="btn btn-small shadow-1" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="list" size={18} />{t('বাছাই', 'Filter')}{on && <span className="tnum font-normal">{n(shown)}/{n(total)}</span>}</button>
      {open && <div className="mt-2 max-h-[60vh] space-y-3 overflow-y-auto rounded bg-white p-3 shadow-2">
        <div><p className="label">{t('কত জরুরি', 'How urgent')}</p><div className="flex flex-wrap gap-1.5">{(['critical', 'high', 'medium', 'low'] as Band[]).map((b) => { const sel = f.bands.includes(b); return <button key={b} className={`chip ${sel ? '!border-deep !bg-deep !text-white' : ''}`} aria-pressed={sel} onClick={() => set({ ...f, bands: sel ? f.bands.filter((x) => x !== b) : [...f.bands, b] })}>{say(BAND_LABEL[b])}</button> })}</div></div>
        <label className="block"><span className="label">{t('বিপদ', 'Danger')}</span><select className="field !min-h-10 !py-1" value={f.danger} onChange={(e) => set({ ...f, danger: e.target.value })}><option value="">{t('সব', 'All')}</option>{Object.entries(DANGER_LABEL).map(([k, v]) => <option key={k} value={k}>{say(v)}</option>)}</select></label>
        <label className="block"><span className="label">{t('উপজেলা', 'Upazila')}</span><select className="field !min-h-10 !py-1" value={f.upazila} onChange={(e) => set({ ...f, upazila: e.target.value })}><option value="">{t('পুরো ফেনী', 'All of Feni')}</option>{ups.map(([en, bn]) => <option key={en} value={en}>{lang === 'bn' ? bn : en}</option>)}</select></label>
        <label className="block"><span className="label">{t('যাচাই', 'Verification')}</span><select className="field !min-h-10 !py-1" value={f.check} onChange={(e) => set({ ...f, check: e.target.value as MapFilter['check'] })}><option value="">{t('সব', 'All')}</option><option value="verified">{t('যাচাই করা', 'Verified')}</option><option value="open">{t('যাচাই বাকি বা গরমিল', 'To be checked or disputed')}</option></select></label>
        <div><p className="label">{t('আর কী দেখাবে', 'Also show')}</p>{([['team', t('দল', 'Teams')], ['shelter', t('আশ্রয়কেন্দ্র', 'Shelters')], ['river', t('নদীর পানি', 'River levels')], ['block', t('বন্ধ রাস্তা', 'Blocked roads')]] as const).map(([k, l]) => <label key={k} className="flex min-h-9 items-center gap-2"><input type="checkbox" className="size-5 accent-[#014c2b]" checked={f.layers[k]} onChange={(e) => set({ ...f, layers: { ...f.layers, [k]: e.target.checked } })} />{l}</label>)}</div>
        <button className="btn btn-small w-full" onClick={() => set(NO_FILTER)}>{t('সব দেখান', 'Show everything')}</button>
      </div>}
    </div>
  )
}
