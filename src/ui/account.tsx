'use client'
import { useState, type ReactNode } from 'react'
import { KIND_LABEL, SKILLS, type Skill } from '@/core/account'
import { DISTRICTS, districtAt } from '@/core/districts'
import type { LatLng, TeamKind } from '@/core/types'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'
import { askGps, useGpsWords, whyNot, type NoGps } from './place'

/** A field with its name, its help and what is wrong with it. A screen reader hears all three together. */
export function Field({ id, label, help, bad, children }: { id: string; label: string; help?: ReactNode; bad?: string; children: (x: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode }) {
  return <div><label className="label" htmlFor={id}>{label}</label>{children({ id, ...(help || bad ? { 'aria-describedby': `${id}-x` } : {}), ...(bad ? { 'aria-invalid': true } : {}) })}{(help || bad) && <p id={`${id}-x`} role={bad ? 'alert' : undefined} className={`mt-1 text-[14.5px] ${bad ? 'text-sosdark' : 'text-soft'}`}>{bad || help}</p>}</div>
}
export function Password({ value, set, fresh = false, ...x }: { value: string; set: (s: string) => void; fresh?: boolean; id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) {
  const { t } = useLang(), [show, setShow] = useState(false)
  return <div className="relative"><input {...x} className="field !pr-14" type={show ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} maxLength={72} required value={value} onChange={(e) => set(e.target.value)} /><button type="button" className="btn-icon press absolute top-0.5 right-0.5 text-soft" aria-pressed={show} aria-label={show ? t('পাসওয়ার্ড লুকান', 'Hide the password') : t('পাসওয়ার্ড দেখুন', 'Show the password')} onClick={() => setShow(!show)}><Icon name="eye" size={21} className={show ? 'text-deep' : ''} /></button></div>
}
export function DistrictSelect({ value, onChange, any, ...x }: { value: string; onChange: (id: string) => void; any?: string; id: string; 'aria-describedby'?: string; required?: boolean }) {
  const { t, lang } = useLang()
  return <select aria-label={any ? t('জেলা', 'District') : undefined} {...x} className="field" value={value} onChange={(e) => onChange(e.target.value)}><option value="">{any ?? t('জেলা বেছে নিন', 'Choose a district')}</option>{[...DISTRICTS].sort((a, b) => (lang === 'bn' ? a.bn.localeCompare(b.bn, 'bn') : a.en.localeCompare(b.en))).map((d) => <option key={d.id} value={d.id}>{lang === 'bn' ? d.bn : d.en}</option>)}</select>
}
export type SavedPlace = { place: string; district: string; at: LatLng | null }
/** The usual place of a person. The phone is asked for it only after a press, with the reason beside the button, and typing it works just as well. */
export function PlaceForm({ value, set, need, why }: { value: SavedPlace; set: (p: SavedPlace) => void; need?: boolean; why: string }) {
  const { t } = useLang(), words = useGpsWords(), [state, setState] = useState<'' | 'busy' | NoGps>('')
  const find = async () => { setState('busy'); try { const p = await askGps(), d = districtAt(p); set({ ...value, at: { lat: p.lat, lng: p.lng }, district: d?.id ?? value.district }); setState('') } catch (e) { setState(whyNot(e)) } }
  return (
    <fieldset className="space-y-3"><legend className="mb-2 text-[17px] font-bold">{need ? t('কাজের এলাকা', 'Area of work') : t('আপনার সাধারণ জায়গা (না দিলেও চলবে)', 'Your usual place (optional)')}</legend>
      <p className="text-[14.5px] text-soft">{why}</p>
      <button type="button" className="btn w-full" disabled={state === 'busy'} onClick={() => void find()}><Icon name="gps" size={20} />{state === 'busy' ? t('জায়গা খোঁজা হচ্ছে…', 'Finding you…') : value.at ? t('আবার জায়গা নিন', 'Take my location again') : t('এখনকার জায়গা নিন', 'Use my location now')}</button>
      {value.at && state !== 'busy' && <p role="status" className="flex items-center gap-2 text-[15px] font-medium text-leafdark"><Icon name="check" size={19} /><span className="tnum flex-1">{t('জায়গা নেওয়া হয়েছে', 'Location taken')}: {value.at.lat.toFixed(4)}, {value.at.lng.toFixed(4)}</span><button type="button" className="min-h-11 px-1 text-soft underline" onClick={() => set({ ...value, at: null })}>{t('মুছুন', 'Remove')}</button></p>}
      {state && state !== 'busy' && <p role="alert" className="text-[15px] text-warndark">{words(state)} {t('নিচে জেলা বেছে নিলেও হবে।', 'Choosing the district below works too.')}</p>}
      <Field id="district" label={need ? t('জেলা', 'District') : t('জেলা', 'District')}>{(x) => <DistrictSelect {...x} required={need} value={value.district} onChange={(district) => set({ ...value, district })} />}</Field>
      <Field id="place" label={t('গ্রাম, ইউনিয়ন বা ঠিকানা', 'Village, union or address')}>{(x) => <input {...x} className="field" maxLength={160} value={value.place} onChange={(e) => set({ ...value, place: e.target.value })} />}</Field>
    </fieldset>
  )
}
export type Work = { kind: TeamKind | ''; skills: Skill[]; about: string }
export function WorkForm({ value, set }: { value: Work; set: (w: Work) => void }) {
  const { t, say } = useLang()
  return <>
    <fieldset><legend className="label">{t('উদ্ধারে কীভাবে যাবেন?', 'How do you move in a rescue?')}</legend><div className="grid grid-cols-2 gap-2">{(Object.keys(KIND_LABEL) as TeamKind[]).map((k) => <button type="button" key={k} className="chip !min-h-12 justify-start !px-3 text-left leading-tight !whitespace-normal" aria-pressed={value.kind === k} onClick={() => set({ ...value, kind: k })}><Icon name={k} size={20} />{say(KIND_LABEL[k])}</button>)}</div></fieldset>
    <fieldset><legend className="label">{t('আপনি কী পারেন? (যতগুলো ইচ্ছা)', 'What can you do? (as many as you like)')}</legend><div className="flex flex-wrap gap-2">{(Object.keys(SKILLS) as Skill[]).map((k) => { const on = value.skills.includes(k); return <button type="button" key={k} className="chip !min-h-11" aria-pressed={on} onClick={() => set({ ...value, skills: on ? value.skills.filter((x) => x !== k) : [...value.skills, k] })}>{on && <Icon name="check" size={16} />}{say(SKILLS[k])}</button> })}</div></fieldset>
    <Field id="about" label={t('আর কিছু জানাতে চান? (না দিলেও চলবে)', 'Anything else? (optional)')} help={t('যেমন: কোন সংগঠনে আছেন, আগে কোথায় কাজ করেছেন', 'For example: your organisation, or where you have worked before')}>{(x) => <textarea {...x} className="field" rows={2} maxLength={300} value={value.about} onChange={(e) => set({ ...value, about: e.target.value })} />}</Field>
  </>
}
