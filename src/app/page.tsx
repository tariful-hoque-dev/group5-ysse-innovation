'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { inServiceArea, unionById } from '@/core/geo'
import { DANGER_LABEL } from '@/core/score'
import { writeSms } from '@/core/text'
import type { Danger, Mode, Water } from '@/core/types'
import { useLang } from '@/lib/lang'
import { mark, myHome, sendNow, writeReport, type MyHome } from '@/lib/store'
import { Icon } from '@/ui/icons'
import { Note, Shell, Stepper, WaterGauge, useOnline } from '@/ui/kit'
import { askGps, PlaceInput, type Spot } from '@/ui/place'

const NUMBER = process.env.NEXT_PUBLIC_SOS_NUMBER ?? ''
const DANGERS: { d: Danger; icon: string }[] = [{ d: 'trapped', icon: 'people' }, { d: 'medical', icon: 'sick' }, { d: 'drowning', icon: 'drop' }, { d: 'building', icon: 'home' }, { d: 'food', icon: 'kit' }]

export default function Home() {
  const { t, say } = useLang(), go = useRouter(), online = useOnline()
  const [water, setWater] = useState<Water>(null), [danger, setDanger] = useState<Danger>('trapped')
  const [people, setPeople] = useState(0), [children, setChildren] = useState(0), [elderly, setElderly] = useState(0), [sick, setSick] = useState(0)
  const [spot, setSpot] = useState<Spot | null>(null), [union, setUnion] = useState(''), [text, setText] = useState(''), [phone, setPhone] = useState('')
  const [home, setHome] = useState<MyHome | null>(null), [mode, setMode] = useState<Mode>('live'), [busy, setBusy] = useState(false), [need, setNeed] = useState(false)
  useEffect(() => {
    const m: Mode = new URLSearchParams(location.search).get('mode') === 'drill' ? 'drill' : 'live'
    setMode(m)
    void myHome(m).then((h) => { if (h) { setHome(h); setPeople((p) => p || h.people) } })
    try { setPhone(localStorage.getItem('rq-phone') ?? '') } catch { /* private mode */ }
  }, [])
  const sms = useMemo(() => writeSms({ code: home?.code, people, children, elderly, sick, water, danger, gps: spot, union: unionById(union)?.en, drill: mode === 'drill' }), [home, people, children, elderly, sick, water, danger, spot, union, mode])
  const placed = !!(home || spot || union)
  const build = (s: Spot | null) => ({
    water_level: water, danger: sick && danger === 'trapped' ? ('medical' as const) : danger, people: people || null, children: children || null, elderly: elderly || null, sick: sick || null,
    household_code: home?.code ?? null, phone: phone || null, raw_text: text, union_id: s ? null : union || null, ...(s ? { ...s, loc_source: 'gps' as const } : {}),
  })
  async function sos() {
    setBusy(true); setNeed(false)
    try {
      let s = spot
      if (!s) { try { const g = await askGps(placed ? 4000 : 9000); if (inServiceArea(g)) { s = g; setSpot(g) } } catch { /* the union or the ID is used instead */ } }
      if (!s && !placed) { setNeed(true); document.getElementById('where')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
      try { if (phone) localStorage.setItem('rq-phone', phone) } catch { /* private mode */ }
      const o = await writeReport(build(s), mode)
      if (navigator.onLine) await Promise.race([sendNow(), new Promise((ok) => setTimeout(ok, 6000))])
      go.push(`/my?new=${o.id}`)
    } finally { setBusy(false) }
  }
  async function bySms() {
    if (!placed) { setNeed(true); document.getElementById('where')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    const o = await writeReport(build(spot), mode)
    await mark(o.id, { sms_opened_at: new Date().toISOString() })
    location.href = `sms:${NUMBER}${/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(sms)}`
    setTimeout(() => go.push(`/my?new=${o.id}`), 900)
  }
  return (
    <Shell wide>
      {mode === 'drill' && <div className="mb-4"><div className="tape" /><p className="bg-pale px-3 py-2 font-bold">{t('এটি মহড়া। এখানে পাঠানো SOS আসল নয়।', 'This is a Drill. An SOS sent here is not real.')}</p></div>}
      <div className="grid gap-x-14 gap-y-8 md:grid-cols-[1.05fr_1fr]">
        <section aria-labelledby="q">
          <h1 id="q" className="mt-1 text-[38px] font-extrabold text-deep sm:text-[52px]">{t('পানি কোথায় উঠেছে?', 'Where is the water?')}</h1>
          <p className="mt-1 mb-4 text-[18px] text-soft">{t('শরীরের যেখানে পানি, সেখানে চাপ দিন।', 'Tap the part of the body the water reaches.')}</p>
          <WaterGauge value={water} onChange={setWater} />
          <div className="sticky bottom-[62px] z-20 -mx-4 mt-4 border-t border-line bg-white px-4 pt-3 pb-4 md:static md:mx-0 md:border-0 md:px-0">
            <button className="btn btn-sos min-h-[72px] w-full text-[26px] font-extrabold" onClick={sos} disabled={busy}><Icon name="alert" size={30} />{busy ? t('পাঠানো হচ্ছে…', 'Sending…') : t('SOS পাঠান', 'Send SOS')}</button>
            {NUMBER
              ? <button className="btn mt-3 w-full" onClick={bySms}><Icon name="sms" />{t('ইন্টারনেট নেই? SMS দিয়ে পাঠান', 'No internet? Send by SMS')}</button>
              : <a className="btn mt-3 w-full" href="tel:999"><Icon name="phone" />{t('৯৯৯ নম্বরে ফোন করুন', 'Call 999')}</a>}
          </div>
          {!online && <Note>{NUMBER ? t('এখন ইন্টারনেট নেই। SMS সবচেয়ে দ্রুত। সিগন্যালও না থাকলে QR দিয়ে নৌকার ফোনে দিন।', 'There is no internet now. SMS is fastest. With no signal at all, hand it to a boat by QR.') : t('এখন ইন্টারনেট নেই। SOS এই ফোনে জমা থাকবে, ইন্টারনেট এলে নিজে যাবে। নৌকা এলে QR দেখান।', 'There is no internet now. Your SOS stays on this phone and goes when internet is back. Show the QR if a boat comes.')}</Note>}
        </section>
        <section className="space-y-7">
          <div>
            <h2 className="mb-2 text-[24px] font-bold">{t('কী বিপদ?', 'What is wrong?')}</h2>
            <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {DANGERS.map(({ d, icon }) => (
                <button key={d} role="radio" aria-checked={danger === d} onClick={() => setDanger(d)} className={`flex min-h-[74px] flex-col justify-between rounded border-[1.5px] px-3 py-2 text-left leading-tight font-semibold ${danger === d ? 'border-deep bg-deep text-white' : 'border-line hover:border-deep'}`}>
                  <Icon name={icon} />{say(DANGER_LABEL[d])}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h2 className="text-[24px] font-bold">{t('কতজন আছেন?', 'How many people?')}</h2>
            <Stepper label={t('মোট মানুষ', 'People in total')} icon="people" value={people} onChange={setPeople} />
            <Stepper label={t('শিশু', 'Children')} icon="child" value={children} onChange={(v) => { setChildren(v); setPeople(Math.max(people, v)) }} />
            <Stepper label={t('বয়স্ক', 'Elderly')} icon="elder" value={elderly} onChange={(v) => { setElderly(v); setPeople(Math.max(people, v)) }} />
            <Stepper label={t('অসুস্থ বা আহত', 'Sick or injured')} icon="sick" value={sick} onChange={(v) => { setSick(v); setPeople(Math.max(people, v)) }} />
          </div>
          <div id="where">
            <h2 className="mb-2 text-[24px] font-bold">{t('আপনি কোথায়?', 'Where are you?')}</h2>
            {need && <div className="mb-3"><Note tone="bad">{t('জায়গা না জানলে নৌকা পাঠানো যায় না। ইউনিয়ন বেছে নিন।', 'A boat cannot be sent without a place. Choose your union.')}</Note></div>}
            {home && <p className="mb-3 flex items-center gap-2 rounded bg-pale px-3 py-2.5"><Icon name="home" className="text-leafdark" /><span>{t('নিবন্ধিত বাড়ি', 'Registered home')} <b className="tnum">{home.code}</b></span></p>}
            <PlaceInput spot={spot} setSpot={setSpot} union={union} setUnion={setUnion} />
          </div>
          <div className="space-y-3">
            <div><label className="label" htmlFor="phone">{t('আপনার ফোন নম্বর', 'Your phone number')} <span className="font-normal text-soft">{t('(দিলে আমরা ফোন করতে পারব)', '(so we can call you)')}</span></label><input id="phone" className="field tnum" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} /></div>
            <div><label className="label" htmlFor="more">{t('আর কিছু বলার আছে?', 'Anything else?')}</label><textarea id="more" className="field" rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('যেমন: মসজিদের পাশে টিনের ঘর', 'For example: tin house beside the mosque')} /></div>
          </div>
          <div className="border-t-2 border-deep pt-4">
            <h2 className="text-[20px] font-bold">{t('নিজে হাতে SMS লিখতে চাইলে', 'To type the SMS yourself')}</h2>
            <p className="tnum mt-2 rounded bg-mist px-3 py-2 text-[19px] font-bold break-words">{sms}</p>
            <p className="mt-2 text-soft">{NUMBER
              ? <>{t('পাঠান এই নম্বরে: ', 'Send it to: ')}<b className="tnum text-ink">{NUMBER}</b></>
              : t('কন্ট্রোল রুমের SMS নম্বর এখনো চালু হয়নি।', 'The control room SMS number is not active yet.')}</p>
            <p className="mt-2 text-[15px] text-soft">{t('টাওয়ার না থাকলেও Banglalink সিমের কিছু 4G ফোন স্যাটেলাইট দিয়ে SMS পাঠাতে পারে। আমরা এটি নিজেরা পরীক্ষা করিনি।', 'With no tower, some 4G phones with a Banglalink SIM can send an SMS by satellite. We have not tested this ourselves.')}</p>
          </div>
          {!home && <Link href={mode === 'drill' ? '/register?mode=drill' : '/register'} className="flex items-center gap-3 border-y border-line py-4 font-semibold hover:bg-mist"><Icon name="home" size={28} className="text-leafdark" /><span className="flex-1">{t('বিপদের আগে পরিবার নিবন্ধন করুন। তখন শুধু একটি আইডি পাঠালেই হবে।', 'Register your home before the flood. Then one short ID is enough.')}</span><Icon name="arrow" /></Link>}
        </section>
      </div>
    </Shell>
  )
}
