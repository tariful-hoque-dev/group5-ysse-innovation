'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLang } from '@/lib/lang'
import { token } from '@/lib/auth'
import { kvSet, myHome, type MyHome } from '@/lib/store'
import { turnOnPush } from '@/lib/push'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { DrillBar, Note, Shell, Stepper } from '@/ui/kit'
import { PlaceInput, type Spot } from '@/ui/place'

export default function Register() {
  const { t, n } = useLang(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : ''
  const [home, setHome] = useState<MyHome | null>(null), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [push, setPush] = useState<'' | 'on' | 'no'>('')
  const [f, setF] = useState({ head_name: '', phone: '', contact_name: '', contact_phone: '', email: '', address: '' }), [spot, setSpot] = useState<Spot | null>(null), [union, setUnion] = useState('')
  const [people, setPeople] = useState(4), [children, setChildren] = useState(0), [elderly, setElderly] = useState(0), [sick, setSick] = useState(0), [consent, setConsent] = useState(false)
  useEffect(() => { if (ready) void myHome(mode).then((h) => h && setHome(h)) }, [mode, ready])
  const input = (k: keyof typeof f, label: string, x: React.InputHTMLAttributes<HTMLInputElement> = {}, hint = '') => (
    <div><label className="label" htmlFor={k}>{label} {hint && <span className="font-normal text-soft">({hint})</span>}</label><input id={k} className="field" maxLength={120} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...x} /></div>
  )
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const auth = await token()
      const res = await fetch('/api/household', { method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify({ ...f, ...(spot ?? {}), union_id: union, people, children, elderly, sick, consent, mode }) })
      const j = await res.json()
      if (!j.ok) { setErr(t(j.error.bn, j.error.en)); return }
      const h: MyHome = { code: j.code, token: j.token, mode, people, name: f.head_name, union_id: j.union_id, lat: spot?.lat ?? null, lng: spot?.lng ?? null, phone: f.phone, address: f.address, children, elderly, sick, contact_name: f.contact_name, contact_phone: f.contact_phone }
      // The home is registered already: a phone that cannot save must still show its ID.
      await kvSet(`home:${mode}`, h).catch(() => {}); setHome(h); scrollTo({ top: 0 })
    } catch { setErr(t('ইন্টারনেট পাওয়া যায়নি। নিবন্ধনের জন্য ইন্টারনেট লাগে।', 'No internet. Registration needs a connection.')) } finally { setBusy(false) }
  }
  if (home && !more) return (
    <Shell title={t('নিবন্ধন হয়েছে', 'Registered')} back={`/family${q}`}>
      <section className="card p-5 text-center"><span className="mx-auto grid size-14 place-items-center rounded-full bg-pale text-leafdark"><Icon name="check" size={30} /></span>
        <p className="mt-3 text-soft">{t('আপনার পরিবারের আইডি', 'Your household ID')}</p><p className="tnum text-[44px] leading-tight font-bold tracking-wide text-deep select-all">{home.code}</p><p>{home.name} · {t(`${n(home.people)} জন`, `${home.people} people`)}</p>
        <div className="mt-4 rounded-sm bg-mist px-4 py-3 text-left"><p className="text-[15px]">{t('এই নম্বরটি দেয়ালে বা কাগজে লিখে রাখুন। বিপদে যেকোনো ফোন থেকে শুধু লিখুন:', 'Write this number on a wall or on paper. In danger, type only this from any phone:')}</p><p className="tnum mt-1.5 text-[19px] font-bold">{mode === 'drill' ? 'DRILL ' : ''}SOS {home.code}</p></div>
      </section>
      <section className="card mt-4 p-4">
        <h2 className="text-[17px] font-bold">{t('পানি বাড়লে আমরা জিজ্ঞেস করব', 'We will ask when the water rises')}</h2>
        <p className="mt-1 mb-3 text-[15px] text-soft">{t('নোটিফিকেশন চালু রাখলে “আপনি কি নিরাপদ?” এক চাপে উত্তর দেওয়া যায়। iPhone-এ আগে অ্যাপটি হোম স্ক্রিনে যোগ করতে হয়।', 'With notifications on, you can answer “Are you safe?” with one tap. On an iPhone, add the app to the home screen first.')}</p>
        {push === 'on' ? <Note tone="good">{t('নোটিফিকেশন চালু হয়েছে।', 'Notifications are on.')}</Note> : <button className="btn btn-main w-full" onClick={async () => setPush((await turnOnPush(home)) ? 'on' : 'no')}><Icon name="bell" />{t('নোটিফিকেশন চালু করুন', 'Turn on notifications')}</button>}
        {push === 'no' && <div className="mt-3"><Note tone="bad">{t('চালু করা যায়নি। ব্রাউজারের অনুমতি দেখুন।', 'It could not be turned on. Check the browser permission.')}</Note></div>}
      </section>
      <div className="mt-4 grid gap-3 sm:grid-cols-2"><Link className="btn" href={`/family${q}`}><Icon name="family" />{t('পরিবার পাতায় যান', 'Go to Family')}</Link><button className="btn" onClick={() => { setMore(true); scrollTo({ top: 0 }) }}>{t('আরেকটি পরিবার নিবন্ধন', 'Register another home')}</button></div>
    </Shell>
  )
  return (
    <Shell title={t('পরিবার নিবন্ধন', 'Register your family')} back={`/family${q}`}>
      {mode === 'drill' && <DrillBar text={t('মহড়ার নিবন্ধন। আসল তথ্য দেবেন না।', 'Drill registration. Do not enter real details.')} />}
      <p className="text-soft">{t('একবার তথ্য দিন। তারপর বিপদে শুধু ছোট একটি আইডি পাঠালেই হবে।', 'Give the details once. In danger, one short ID is enough.')}</p>
      <form onSubmit={save} className="mt-4 space-y-4" noValidate>
        <fieldset className="card space-y-4 p-4"><legend className="float-left mb-3 w-full text-[17px] font-bold [&+*]:clear-both">{t('পরিবার', 'Household')}</legend>
          {input('head_name', t('পরিবারের প্রধানের নাম', 'Name of the head of the household'), { autoComplete: 'name', required: true })}
          {input('phone', t('ফোন নম্বর', 'Phone number'), { inputMode: 'tel', autoComplete: 'tel', required: true, placeholder: '01XXX-XXXXXX' })}
          <div><Stepper label={t('মোট মানুষ', 'People in total')} icon="people" value={people} onChange={setPeople} /><Stepper label={t('শিশু', 'Children')} icon="child" value={children} onChange={setChildren} /><Stepper label={t('বয়স্ক', 'Elderly')} icon="elder" value={elderly} onChange={setElderly} /><Stepper label={t('অসুস্থ বা গর্ভবতী', 'Sick or pregnant')} icon="sick" value={sick} onChange={setSick} /></div>
        </fieldset>
        <fieldset className="card space-y-3 p-4"><legend className="float-left mb-1 w-full text-[17px] font-bold [&+*]:clear-both">{t('বাড়ি কোথায়?', 'Where is the home?')}</legend><p className="text-soft">{t('সম্ভব হলে বাড়িতে দাঁড়িয়ে GPS চাপুন।', 'If you can, press GPS while standing at home.')}</p><PlaceInput spot={spot} setSpot={setSpot} union={union} setUnion={setUnion} />{input('address', t('চেনার উপায়', 'How to find it'), {}, t('যেমন: স্কুলের পেছনে', 'e.g. behind the school'))}</fieldset>
        <fieldset className="card space-y-4 p-4"><legend className="float-left mb-1 w-full text-[17px] font-bold [&+*]:clear-both">{t('জরুরি যোগাযোগ', 'Emergency contact')}</legend><p className="text-soft">{t('বন্যা এলাকার বাইরের কেউ হলে ভালো।', 'Best if this person lives outside the flood area.')}</p>{input('contact_name', t('নাম', 'Name'))}{input('contact_phone', t('ফোন', 'Phone'), { inputMode: 'tel', placeholder: '01XXX-XXXXXX' })}{input('email', t('ইমেইল', 'E-mail'), { type: 'email', autoComplete: 'email' }, t('না দিলেও চলবে', 'optional'))}</fieldset>
        <label className="flex items-start gap-3 px-1 py-2"><input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-[#014c2b]" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t('আমি রাজি: এই তথ্য শুধু কন্ট্রোল রুম আর আমাকে উদ্ধার করতে আসা দল দেখতে পারবে।', 'I agree: only the control room and the team sent to rescue me may see these details.')}</span></label>
        {err && <Note tone="bad">{err}</Note>}
        <button className="btn btn-main min-h-[54px] w-full text-[17px]" disabled={busy}>{busy ? t('নিবন্ধন হচ্ছে…', 'Registering…') : t('নিবন্ধন করুন', 'Register')}</button>
      </form>
    </Shell>
  )
}
