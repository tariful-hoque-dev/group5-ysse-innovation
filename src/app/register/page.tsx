'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useLang } from '@/lib/lang'
import { token } from '@/lib/auth'
import { kvDel, kvSet, myHome, type MyHome } from '@/lib/store'
import { turnOnPush } from '@/lib/push'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { Note, Shell, Stepper } from '@/ui/kit'
import { PlaceInput, type Spot } from '@/ui/place'

export default function Register() {
  const { t, n } = useLang(), [mode, ready] = useMode()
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
      const h: MyHome = { code: j.code, token: j.token, mode, people, name: f.head_name, union_id: j.union_id, lat: spot?.lat ?? null, lng: spot?.lng ?? null }
      await kvSet(`home:${mode}`, h); setHome(h); scrollTo({ top: 0 })
    } catch { setErr(t('ইন্টারনেট পাওয়া যায়নি। নিবন্ধনের জন্য ইন্টারনেট লাগে।', 'No internet. Registration needs a connection.')) } finally { setBusy(false) }
  }
  if (home && !more) return (
    <Shell>
      <h1 className="mt-2 text-[34px] font-extrabold text-deep">{t('আপনার পরিবারের আইডি', 'Your household ID')}</h1>
      <div className="mt-4 border-y-[3px] border-deep py-6 text-center"><p className="tnum text-[64px] leading-none font-extrabold tracking-wide text-deep">{home.code}</p><p className="mt-3 text-[18px]">{home.name} · {t(`${n(home.people)} জন`, `${home.people} people`)}</p></div>
      <p className="mt-5 text-[19px]">{t('এই নম্বরটি দেয়ালে বা কাগজে লিখে রাখুন। বিপদে যেকোনো ফোন থেকে শুধু লিখুন:', 'Write this number on a wall or on paper. In danger, type only this from any phone:')}</p>
      <p className="tnum mt-3 rounded bg-mist px-4 py-3 text-[24px] font-bold">{mode === 'drill' ? 'DRILL ' : ''}SOS {home.code}</p>
      <div className="mt-6 border-t border-line pt-5">
        <h2 className="text-[22px] font-bold">{t('পানি বাড়লে আমরা জিজ্ঞেস করব', 'We will ask when the water rises')}</h2>
        <p className="mt-1 mb-3 text-soft">{t('নোটিফিকেশন চালু রাখলে “আপনি কি নিরাপদ?” এক চাপে উত্তর দেওয়া যায়। iPhone-এ আগে অ্যাপটি হোম স্ক্রিনে যোগ করতে হয়।', 'With notifications on, you can answer “Are you safe?” with one tap. On an iPhone, add the app to the home screen first.')}</p>
        {push === 'on' ? <Note tone="good">{t('নোটিফিকেশন চালু হয়েছে।', 'Notifications are on.')}</Note> : <button className="btn btn-main" onClick={async () => setPush((await turnOnPush(home)) ? 'on' : 'no')}><Icon name="check" />{t('নোটিফিকেশন চালু করুন', 'Turn on notifications')}</button>}
        {push === 'no' && <div className="mt-3"><Note tone="bad">{t('চালু করা যায়নি। ব্রাউজারের অনুমতি দেখুন।', 'It could not be turned on. Check the browser permission.')}</Note></div>}
      </div>
      <div className="mt-7 flex flex-wrap gap-3"><Link className="btn" href={`/check${mode === 'drill' ? '?mode=drill' : ''}`}>{t('“আমি ঠিক আছি” জানান', 'Say “I am safe”')}</Link><button className="btn" onClick={() => setMore(true)}>{t('আরেকটি পরিবার নিবন্ধন', 'Register another home')}</button>
        <button className="min-h-11 px-2 font-semibold text-soft underline" onClick={async () => { await kvDel(`home:${mode}`); setHome(null) }}>{t('এই ফোন থেকে সরান', 'Remove from this phone')}</button></div>
    </Shell>
  )
  return (
    <Shell>
      {mode === 'drill' && <div className="mb-3"><div className="tape" /><p className="bg-pale px-3 py-2 font-bold">{t('মহড়ার নিবন্ধন। আসল তথ্য দেবেন না।', 'Drill registration. Do not enter real details.')}</p></div>}
      <h1 className="mt-2 text-[34px] font-extrabold text-deep">{t('বিপদের আগেই নিবন্ধন করুন', 'Register before the flood')}</h1>
      <p className="mt-1 text-[18px] text-soft">{t('একবার তথ্য দিন। তারপর বিপদে শুধু ছোট একটি আইডি পাঠালেই হবে।', 'Give the details once. In danger, one short ID is enough.')}</p>
      <form onSubmit={save} className="mt-6 space-y-7" noValidate>
        <fieldset className="space-y-4"><legend className="mb-2 text-[22px] font-bold">{t('পরিবার', 'Household')}</legend>
          {input('head_name', t('পরিবারের প্রধানের নাম', 'Name of the head of the household'), { autoComplete: 'name', required: true })}
          {input('phone', t('ফোন নম্বর', 'Phone number'), { inputMode: 'tel', autoComplete: 'tel', required: true })}
          <div><Stepper label={t('মোট মানুষ', 'People in total')} icon="people" value={people} onChange={setPeople} /><Stepper label={t('শিশু', 'Children')} icon="child" value={children} onChange={setChildren} /><Stepper label={t('বয়স্ক', 'Elderly')} icon="elder" value={elderly} onChange={setElderly} /><Stepper label={t('অসুস্থ বা গর্ভবতী', 'Sick or pregnant')} icon="sick" value={sick} onChange={setSick} /></div>
        </fieldset>
        <fieldset className="space-y-3"><legend className="mb-1 text-[22px] font-bold">{t('বাড়ি কোথায়?', 'Where is the home?')}</legend><p className="text-soft">{t('সম্ভব হলে বাড়িতে দাঁড়িয়ে GPS চাপুন।', 'If you can, press GPS while standing at home.')}</p><PlaceInput spot={spot} setSpot={setSpot} union={union} setUnion={setUnion} />{input('address', t('চেনার উপায়', 'How to find it'), {}, t('যেমন: স্কুলের পেছনে', 'e.g. behind the school'))}</fieldset>
        <fieldset className="space-y-4"><legend className="mb-1 text-[22px] font-bold">{t('জরুরি যোগাযোগ', 'Emergency contact')}</legend><p className="text-soft">{t('বন্যা এলাকার বাইরের কেউ হলে ভালো।', 'Best if this person lives outside the flood area.')}</p>{input('contact_name', t('নাম', 'Name'))}{input('contact_phone', t('ফোন', 'Phone'), { inputMode: 'tel' })}{input('email', t('ইমেইল', 'E-mail'), { type: 'email', autoComplete: 'email' }, t('না দিলেও চলবে', 'optional'))}</fieldset>
        <label className="flex items-start gap-3 bg-mist p-3"><input type="checkbox" className="mt-1 size-6 accent-[#027a3e]" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>{t('আমি রাজি: এই তথ্য শুধু কন্ট্রোল রুম আর আমাকে উদ্ধার করতে আসা দল দেখতে পারবে।', 'I agree: only the control room and the team sent to rescue me may see these details.')}</span></label>
        {err && <Note tone="bad">{err}</Note>}
        <button className="btn btn-main min-h-[60px] w-full text-[20px]" disabled={busy}>{busy ? t('নিবন্ধন হচ্ছে…', 'Registering…') : t('নিবন্ধন করুন', 'Register')}</button>
      </form>
    </Shell>
  )
}
