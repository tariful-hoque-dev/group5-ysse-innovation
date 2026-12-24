'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { leastPeople } from '@/core/people'
import { useLang } from '@/lib/lang'
import { token } from '@/lib/auth'
import { kvSet, myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { DrillBar, Note, PeopleCount, Shell } from '@/ui/kit'
import { NoNet } from '@/ui/nonet'
import { PlaceInput, type Spot } from '@/ui/place'
import { PushSwitch } from '@/ui/push'

export default function Register() {
  const { t, n } = useLang(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : ''
  const [home, setHome] = useState<MyHome | null>(null), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [f, setF] = useState({ head_name: '', phone: '', contact_name: '', contact_phone: '', email: '', address: '' }), [spot, setSpot] = useState<Spot | null>(null), [union, setUnion] = useState(''), [address, setAddress] = useState('')
  const [people, setPeople] = useState(0), [children, setChildren] = useState(0), [elderly, setElderly] = useState(0), [sick, setSick] = useState(0), [consent, setConsent] = useState(false), total = Math.max(people, leastPeople({ children, elderly, sick }))
  useEffect(() => { if (ready) void myHome(mode).then((h) => h && setHome(h)) }, [mode, ready])
  const input = (k: keyof typeof f, label: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}, hint = '') => (
    <div><label className="label" htmlFor={k}>{label} {hint && <span className="font-normal text-soft">({hint})</span>}</label><input id={k} className="field" maxLength={120} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...x} /></div>
  )
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const auth = await token(), where = [f.address.trim(), spot ? address.trim() : ''].filter(Boolean).join(' · ').slice(0, 200)
      const res = await fetch('/api/household', { method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify({ ...f, address: where, ...(spot ?? {}), union_id: union, people: total, children, elderly, sick, consent, mode }) })
      const j = await res.json()
      if (!j.ok) { setErr(t(j.error.bn, j.error.en)); return }
      const h: MyHome = { code: j.code, token: j.token, mode, people: total, name: f.head_name, union_id: j.union_id, lat: spot?.lat ?? null, lng: spot?.lng ?? null, phone: f.phone, address: where, children, elderly, sick, contact_name: f.contact_name, contact_phone: f.contact_phone }
      // The home is registered already: a phone that cannot save must still show its ID.
      await kvSet(`home:${mode}`, h).catch(() => {}); setHome(h); scrollTo({ top: 0 })
    } catch { setErr(t('ইন্টারনেট পাওয়া যায়নি। নিবন্ধনের জন্য ইন্টারনেট লাগে।', 'No internet. Registration needs a connection.')) } finally { setBusy(false) }
  }
  if (home && !more) return (
    <Shell title={t('নিবন্ধন হয়েছে', 'Registered')} back={`/family${q}`}>
      <section className="card p-5 text-center"><span className="mx-auto grid size-14 place-items-center rounded-full bg-pale text-leafdark"><Icon name="check" size={30} /></span>
        <p className="mt-3 text-soft">{t('আপনার পরিবারের আইডি', 'Your household ID')}</p><p className="tnum text-[44px] leading-tight font-bold tracking-wide text-deep select-all">{home.code}</p><p>{home.name} · {t(`${n(home.people)} জন`, `${home.people} people`)}</p>
        <p className="mt-3 text-[15px] text-soft">{t('আইডিটি লিখে রাখুন। এই ফোন থেকে SOS দিলে আপনার বাড়ি আর মানুষের তথ্য নিজেই সাথে যাবে।', 'Write the ID down. An SOS from this phone takes your home and family details with it.')}</p>
      </section>
      <section className="card mt-4 p-4">
        <h2 className="text-[17px] font-bold">{t('পানি বাড়লে আমরা জিজ্ঞেস করব', 'We will ask when the water rises')}</h2>
        <p className="mt-1 mb-3 text-[15px] text-soft">{t('নোটিফিকেশন চালু রাখলে “আপনি কি নিরাপদ?” এক চাপে উত্তর দেওয়া যায়।', 'With notifications on, you can answer “Are you safe?” with one tap.')}</p>
        <PushSwitch home={home} />
      </section>
      <section className="card mt-4"><h2 className="border-b border-line px-4 py-3.5 text-[17px] font-bold">{t('ইন্টারনেট না থাকলে কী করবেন', 'What to do with no internet')}</h2><NoNet home={home} /></section>
      <div className="mt-4 grid gap-3 sm:grid-cols-2"><Link className="btn" href={`/family${q}`}><Icon name="family" />{t('পরিবার পাতায় যান', 'Go to Family')}</Link><button className="btn" onClick={() => { setMore(true); scrollTo({ top: 0 }) }}>{t('আরেকটি পরিবার নিবন্ধন', 'Register another home')}</button></div>
    </Shell>
  )
  return (
    <Shell title={t('পরিবার নিবন্ধন', 'Register your family')} back={`/family${q}`}>
      {mode === 'drill' && <DrillBar text={t('মহড়ার নিবন্ধন। আসল তথ্য দেবেন না।', 'Drill registration. Do not enter real details.')} />}
      <p className="text-soft">{t('একবার তথ্য দিন। তারপর SOS দিলে বাড়ি আর মানুষের তথ্য নিজেই সাথে যাবে।', 'Give the details once. After that, an SOS takes your home and family details with it.')}</p>
      <form onSubmit={save} className="mt-4 space-y-4" noValidate>
        <fieldset className="card space-y-4 p-4"><legend className="float-left mb-3 w-full text-[17px] font-bold [&+*]:clear-both">{t('পরিবার', 'Household')}</legend>
          {input('head_name', t('পরিবারের প্রধানের নাম', 'Name of the head of the household'), { autoComplete: 'name', required: true })}
          {input('phone', t('ফোন নম্বর', 'Phone number'), { inputMode: 'tel', autoComplete: 'tel', required: true, placeholder: '01XXX-XXXXXX' })}
          <div><PeopleCount people={people} children={children} elderly={elderly} sick={sick} sickLabel={t('অসুস্থ বা গর্ভবতী', 'Sick or pregnant')} set={(k, x) => ({ people: setPeople, children: setChildren, elderly: setElderly, sick: setSick })[k](x)} /></div>
        </fieldset>
        <fieldset className="card space-y-3 p-4"><legend className="float-left mb-1 w-full text-[17px] font-bold [&+*]:clear-both">{t('বাড়ি কোথায়?', 'Where is the home?')}</legend><p className="text-soft">{t('সম্ভব হলে বাড়িতে দাঁড়িয়ে GPS চাপুন, অথবা ম্যাপে বাড়ি দেখান।', 'If you can, press GPS while standing at home, or mark the home on the map.')}</p><PlaceInput spot={spot} setSpot={setSpot} union={union} setUnion={setUnion} address={address} setAddress={setAddress} />{input('address', t('চেনার উপায়', 'How to find it'), {}, t('যেমন: স্কুলের পেছনে', 'e.g. behind the school'))}</fieldset>
        <fieldset className="card space-y-4 p-4"><legend className="float-left mb-1 w-full text-[17px] font-bold [&+*]:clear-both">{t('জরুরি যোগাযোগ', 'Emergency contact')}</legend><p className="text-soft">{t('বন্যা এলাকার বাইরের কেউ হলে ভালো।', 'Best if this person lives outside the flood area.')}</p>{input('contact_name', t('নাম', 'Name'))}{input('contact_phone', t('ফোন', 'Phone'), { inputMode: 'tel', placeholder: '01XXX-XXXXXX' })}{input('email', t('ইমেইল', 'E-mail'), { type: 'email', autoComplete: 'email' }, t('না দিলেও চলবে', 'optional'))}</fieldset>
        <label className="flex items-start gap-3 px-1 py-2"><input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-[#014c2b]" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t('আমি রাজি: এই তথ্য শুধু কন্ট্রোল রুম আর আমাকে উদ্ধার করতে আসা দল দেখতে পারবে।', 'I agree: only the control room and the team sent to rescue me may see these details.')}</span></label>
        {err && <Note tone="bad">{err}</Note>}
        <button className="btn btn-main min-h-[54px] w-full text-[17px]" disabled={!ready || busy}>{busy ? t('নিবন্ধন হচ্ছে…', 'Registering…') : t('নিবন্ধন করুন', 'Register')}</button>
      </form>
    </Shell>
  )
}
