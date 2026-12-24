'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { leastPeople } from '@/core/people'
import { inBangladesh, unionById } from '@/core/geo'
import { DANGER_LABEL } from '@/core/score'
import { isMobile } from '@/core/citizen'
import { writeSms } from '@/core/text'
import type { Danger, Mode, Water } from '@/core/types'
import { useLang } from '@/lib/lang'
import { mark, myHome, sendNow, smallPhoto, writeReport, type MyHome, type Outgoing } from '@/lib/store'
import { Icon } from '@/ui/icons'
import { DrillBar, Note, PeopleCount, Row, Shell, WaterGauge, radioKeys, useOnline } from '@/ui/kit'
import { mePin } from '@/ui/pins'
import { askGps, PlaceInput, ROUGH_M, useGpsWords, whyNot, type NoGps, type Spot } from '@/ui/place'

const NUMBER = process.env.NEXT_PUBLIC_SOS_NUMBER ?? ''
const DANGERS: { d: Danger; icon: string }[] = [{ d: 'trapped', icon: 'people' }, { d: 'medical', icon: 'sick' }, { d: 'drowning', icon: 'drop' }, { d: 'building', icon: 'home' }, { d: 'food', icon: 'kit' }]

const Step = ({ k, title, note, id, children }: { k: string; title: string; note?: string; id?: string; children: ReactNode }) => (
  <section id={id} className="card scroll-mt-20 p-4"><div className="mb-3 flex items-start gap-3"><span aria-hidden className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-deep text-[14px] font-bold text-white">{k}</span><div><h2 className="text-[17px] font-bold">{title}</h2>{note && <p className="text-[14.5px] text-soft">{note}</p>}</div></div>{children}</section>
)
const FeniMap = dynamic(() => import('@/ui/map'), { ssr: false, loading: () => <div className="h-full bg-[#dfe5ec]" /> })
const PHONE = 'rq-phone'
/** What was typed so far. Android may close the page while the camera is open, and nobody in a flood should have to type it all again. */
type Draft = { at: number; water: Water; danger: Danger; people: number; children: number; elderly: number; sick: number; union: string; text: string; phone: string; spot: Spot | null; address?: string }
const DRAFT_KEPT = 2 * 3600e3, PLACE_KEPT = 10 * 60e3
const draftKey = (m: Mode) => `rq-draft:${m}`
function readDraft(m: Mode): Draft | null {
  try { const d = JSON.parse(localStorage.getItem(draftKey(m)) ?? 'null') as Draft | null, age = d ? Date.now() - d.at : -1; return d && age >= 0 && age < DRAFT_KEPT ? { ...d, spot: age < PLACE_KEPT ? d.spot : null, address: age < PLACE_KEPT ? d.address : '' } : null } catch { return null }
}
const dropDraft = (m: Mode) => { try { localStorage.removeItem(draftKey(m)) } catch { /* private mode */ } }
export default function Sos() {
  const { t, n, say } = useLang(), go = useRouter(), online = useOnline()
  const [water, setWater] = useState<Water>(null), [danger, setDanger] = useState<Danger>('trapped')
  const [people, setPeople] = useState(0), [children, setChildren] = useState(0), [elderly, setElderly] = useState(0), [sick, setSick] = useState(0)
  const [spot, setSpot] = useState<Spot | null>(null), [union, setUnion] = useState(''), [text, setText] = useState(''), [phone, setPhone] = useState(''), [address, setAddress] = useState('')
  // The total can never be smaller than its parts, whatever was typed first. A child or an elderly person may also be sick.
  const total = Math.max(people, leastPeople({ children, elderly, sick })), [who, setWho] = useState(false), [extra, setExtra] = useState(false)
  const [home, setHome] = useState<MyHome | null>(null), [mode, setMode] = useState<Mode>('live'), [busy, setBusy] = useState(false), [need, setNeed] = useState<'' | 'outside' | NoGps>('')
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null), [shot, setShot] = useState<'' | 'busy' | 'bad'>('')
  const take = async (f: File) => { setShot('busy'); try { const blob = await smallPhoto(f); setPhoto((old) => { if (old) URL.revokeObjectURL(old.url); return { blob, url: URL.createObjectURL(blob) } }); setShot('') } catch { setShot('bad') } }
  // One press is one SOS: the lock stays on until the next page is open. The button is grey until the page can really answer it.
  const [up, setUp] = useState(false), lock = useRef(false), late = useRef<ReturnType<typeof setTimeout>>(undefined), words = useGpsWords(), [back, setBack] = useState(false), [kept, setKept] = useState(false), sent = useRef(false)
  useEffect(() => {
    const m: Mode = new URLSearchParams(location.search).get('mode') === 'drill' ? 'drill' : 'live'
    setMode(m); setUp(true)
    const d = readDraft(m)
    if (d) { setWater(d.water); setDanger(d.danger); setPeople(d.people); setChildren(d.children); setElderly(d.elderly); setSick(d.sick); setUnion(d.union); setText(d.text); setSpot(d.spot); setAddress(d.address ?? ''); setBack(true); setWho(!!(d.children || d.elderly || d.sick)); setExtra(!!d.text) }
    void myHome(m).then((h) => { if (h) { setHome(h); setPeople((p) => p || h.people) } })
    try { setPhone(d?.phone || (localStorage.getItem(PHONE) ?? '')) } catch { /* private mode */ }
    // The status page must open even if the network goes away right now.
    go.prefetch('/my'); go.prefetch('/carry')
    return () => clearTimeout(late.current)
  }, [go])
  useEffect(() => {
    if (!up || sent.current) return
    const typed = water != null || children || elderly || sick || union || text || spot || danger !== 'trapped' || people !== (home?.people ?? 0)
    if (!typed) { if (!back) dropDraft(mode); return }
    try { localStorage.setItem(draftKey(mode), JSON.stringify({ at: Date.now(), water, danger, people, children, elderly, sick, union, text, phone, spot, address } satisfies Draft)) } catch { /* private mode or a full phone */ }
  }, [up, back, mode, home, water, danger, people, children, elderly, sick, union, text, phone, spot, address])
  const startEmpty = () => { dropDraft(mode); setBack(false); setWater(null); setDanger('trapped'); setPeople(home?.people ?? 0); setChildren(0); setElderly(0); setSick(0); setUnion(''); setText(''); setSpot(null); setAddress(''); setWho(false); setExtra(false) }
  const sms = useMemo(() => writeSms({ code: home?.code, people: total, children, elderly, sick, water, danger, gps: spot, union: unionById(union)?.en, drill: mode === 'drill' }), [home, total, children, elderly, sick, water, danger, spot, union, mode])
  const placed = !!(home || spot || union)
  const build = (s: Spot | null) => ({
    water_level: water, danger: sick && danger === 'trapped' ? ('medical' as const) : danger, people: total || null, children: children || null, elderly: elderly || null, sick: sick || null,
    household_code: home?.code ?? null, phone: phone || null, raw_text: text, union_id: s ? null : union || null, ...(!s && unionById(union)?.wide && address.trim() ? { place_text: address.trim() } : {}), ...(s ? { lat: s.lat, lng: s.lng, radius_m: s.radius_m, loc_source: s.by === 'map' ? ('landmark' as const) : ('gps' as const), place_text: s === spot ? address.trim() || null : null } : {}),
  })
  const open = async (o: Outgoing) => {
    const to = `/my#${o.id}`, saved = async () => { try { return !!(await caches.match('/my')) } catch { return false } }
    // A page that the phone does not have yet cannot be opened without a line. Then this page stays, says that the SOS is saved, and goes on trying.
    const hop = async () => { if (navigator.onLine || (await saved())) return location.assign(to); setKept(true); late.current = setTimeout(() => void hop(), 3000) }
    if (o.loose || navigator.onLine || (await saved())) { go.push(to); if (!o.loose) late.current = setTimeout(() => void hop(), 6000) } else void hop()
  }
  async function sos() {
    if (lock.current) return
    lock.current = true; setBusy(true); setNeed('')
    let gone = false
    try {
      let s = spot, why: 'outside' | NoGps = 'off'
      if (!s) {
        try {
          const g = await askGps(placed ? 4000 : 9000, placed ? 4000 : 16000)
          if (!inBangladesh(g)) why = 'outside'
          else if (!placed || g.radius_m <= ROUGH_M) { s = g; setSpot(g) }
        } catch (e) { why = whyNot(e) /* the union or the ID is used instead */ }
      }
      if (!s && !placed) { setNeed(why); document.getElementById('where')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
      try { if (phone) localStorage.setItem(PHONE, phone) } catch { /* private mode */ }
      const o = await writeReport(build(s), mode, photo?.blob)
      sent.current = true; dropDraft(mode)
      if (navigator.onLine) await Promise.race([sendNow(), new Promise((ok) => setTimeout(ok, 6000))])
      gone = true; void open(o)
    } finally { if (!gone) { lock.current = false; setBusy(false) } }
  }
  async function bySms() {
    if (lock.current) return
    if (!placed) { setNeed('off'); document.getElementById('where')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    lock.current = true
    const o = await writeReport(build(spot), mode, photo?.blob)
    sent.current = true; dropDraft(mode)
    await mark(o.id, { sms_opened_at: new Date().toISOString() })
    location.href = `sms:${NUMBER}${/iPhone|iPad/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(sms)}`
    setTimeout(() => void open(o), 900)
  }
  const at = spot ?? (home?.lat != null ? { lat: home.lat, lng: home.lng! } : unionById(union || home?.union_id) ?? null), oddPhone = phone.trim().length > 0 && !isMobile(phone)
  const pin = useMemo(() => (at ? [{ id: 'me', kind: 'me' as const, lat: at.lat, lng: at.lng, html: mePin(), label: t('আপনার জায়গা', 'Your place') }] : []), [at?.lat, at?.lng, t]) // eslint-disable-line react-hooks/exhaustive-deps
  const focus = useMemo(() => (at ? { lat: at.lat, lng: at.lng } : null), [at?.lat, at?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Shell title={t('SOS পাঠান', 'Send an SOS')}>
      {mode === 'drill' && <DrillBar text={t('এটি মহড়া। এখানে পাঠানো SOS আসল নয়।', 'This is a Drill. An SOS sent here is not real.')} />}
      <p className="mb-4 flex items-start gap-3 rounded bg-pale px-4 py-3 text-deep"><Icon name="info" size={22} className="mt-0.5" /><span><b>{t('তাড়া থাকলে এখনই নিচের লাল বোতাম চাপুন।', 'In a hurry? Press the red button below right now.')}</b> {t('শুধু জায়গা জানলেই SOS যাবে। বাকি ঘরগুলো না দিলেও চলবে।', 'A place is all that is needed. Everything else is optional.')}</span></p>
      {kept && <div className="mb-4"><Note tone="bad">{t('SOS এই ফোনে জমা আছে, এখনো পাঠানো যায়নি। এই পাতা খোলা রাখুন, ইন্টারনেট এলে নিজে থেকেই যাবে। দেরি হলে ৯৯৯ এ ফোন করুন।', 'The SOS is saved on this phone and is not sent yet. Keep this page open: it goes by itself when there is internet. If it takes long, call 999.')}</Note></div>}
      <div className="space-y-4">
        {!online && <Note>{NUMBER ? t('এখন ইন্টারনেট নেই। SMS সবচেয়ে দ্রুত। সিগন্যালও না থাকলে QR দিয়ে নৌকার ফোনে দিন।', 'There is no internet now. SMS is fastest. With no signal at all, hand it to a boat by QR.') : t('এখন ইন্টারনেট নেই। SOS এই ফোনে জমা থাকবে, ইন্টারনেট এলে নিজে যাবে। নৌকা এলে QR দেখান।', 'There is no internet now. Your SOS stays on this phone and goes when internet is back. Show the QR if a boat comes.')}</Note>}
        {back && <div className="card flex items-center gap-3 px-4 py-2" role="status"><Icon name="check" size={20} className="text-leaf" /><p className="flex-1 text-[15px]">{t('আগে যা লিখেছিলেন, ফিরিয়ে আনা হয়েছে। দেখে নিন।', 'What you typed before is back. Please check it.')}</p><button type="button" className="min-h-11 px-1 text-[15px] font-semibold text-deep underline" onClick={startEmpty}>{t('নতুন করে', 'Start empty')}</button></div>}
        <Step k={n(1)} title={t('কী বিপদ?', 'What is wrong?')}>
          <div role="radiogroup" onKeyDown={radioKeys} aria-label={t('কী বিপদ?', 'What is wrong?')} className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {DANGERS.map(({ d, icon }) => (
              <button key={d} role="radio" aria-checked={danger === d} onClick={() => setDanger(d)} className={`press flex min-h-[60px] items-center gap-2.5 rounded border px-3 py-2 text-left text-[15.5px] leading-tight last:odd:col-span-2 sm:last:odd:col-span-1 ${danger === d ? 'border-deep bg-pale font-bold text-deep shadow-[inset_0_0_0_1px_var(--color-deep)]' : 'border-[#c7d0da] font-medium'}`}><Icon name={icon} size={24} className="text-deep" />{say(DANGER_LABEL[d])}</button>
            ))}
          </div>
        </Step>
        <Step k={n(2)} title={t('পানি কোথায় উঠেছে?', 'Where is the water?')} note={t('শরীরের যেখানে পানি, সেখানে চাপ দিন', 'Tap the part of the body the water reaches')}><WaterGauge value={water} onChange={setWater} /></Step>
        <Step k={n(3)} title={t('কতজন আছেন?', 'How many people?')} note={t('সংখ্যা লিখুন, অথবা + ও − চাপুন', 'Type the number, or press + and −')}>
          <PeopleCount people={people} children={children} elderly={elderly} sick={sick} parts={who} set={(k, x) => ({ people: setPeople, children: setChildren, elderly: setElderly, sick: setSick })[k](x)}
            more={<button type="button" className="btn mt-2 w-full" onClick={() => setWho(true)}><Icon name="plus" size={20} />{t('শিশু, বয়স্ক বা অসুস্থ কেউ আছেন', 'There are children, elderly or sick people')}</button>} />
        </Step>
        <Step k={n(4)} id="where" title={t('আপনি কোথায়?', 'Where are you?')}>
          {need && <div className="mb-3"><Note tone="bad">{t('জায়গা না জানলে নৌকা পাঠানো যায় না। ইউনিয়ন বা জেলা বেছে নিন।', 'A boat cannot be sent without a place. Choose your union or district.')} {need === 'outside' ? t('GPS বলছে আপনি বাংলাদেশের বাইরে।', 'GPS says you are outside Bangladesh.') : words(need)}</Note></div>}
          {home && <p className="mb-3 flex items-center gap-2 rounded-sm bg-pale px-3 py-2.5"><Icon name="home" className="text-deep" /><span>{t('নিবন্ধিত বাড়ি', 'Registered home')} <b className="tnum">{home.code}</b></span></p>}
          <PlaceInput spot={spot} setSpot={setSpot} union={union} setUnion={setUnion} address={address} setAddress={setAddress} />
          {focus && !spot && <div className="mt-3 h-[170px] overflow-hidden rounded border border-line"><FeniMap still free near={unionById(union)?.wide && !home?.lat ? 9 : undefined} pins={pin} focus={focus} className="h-full" /></div>}
        </Step>
        <Step k={n(5)} title={t('যোগাযোগ', 'Contact')}>
          <div className="space-y-4">
            <div><label className="label" htmlFor="phone">{t('আপনার ফোন নম্বর', 'Your phone number')}</label><input id="phone" className="field tnum" inputMode="tel" autoComplete="tel" placeholder="01XXX-XXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} aria-describedby="phone-hint" /><p id="phone-hint" className={`mt-1 text-[14.5px] ${oddPhone ? 'text-warndark' : 'text-soft'}`}>{oddPhone ? t('নম্বরটি আরেকবার দেখুন। তবু SOS পাঠানো যাবে।', 'Check the number once more. The SOS can still be sent.') : t('দিলে আমরা ফোন করতে পারব', 'So we can call you')}</p></div>
            {!extra && <button type="button" className="btn w-full" onClick={() => setExtra(true)}><Icon name="plus" size={20} />{t('কিছু লিখতে বা ছবি দিতে চাই', 'Add a note or a photo')}</button>}
            {extra && <><div><label className="label" htmlFor="more">{t('আর কিছু বলার আছে?', 'Anything else?')}</label><textarea id="more" className="field" rows={2} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('যেমন: মসজিদের পাশে টিনের ঘর', 'For example: tin house beside the mosque')} /></div>
            <div><p className="label">{t('ছবি (না দিলেও চলবে)', 'Photo (optional)')}</p>
              {photo && <div className="mb-2 flex items-center gap-3">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={photo.url} alt={t('আপনার তোলা ছবি', 'Your photo')} className="h-24 w-32 rounded border border-line object-cover" /><button type="button" className="btn btn-small" onClick={() => { URL.revokeObjectURL(photo.url); setPhoto(null) }}><Icon name="cross" size={18} />{t('ছবি বাদ দিন', 'Remove the photo')}</button></div>}
              <label className="btn w-full"><Icon name="plus" />{shot === 'busy' ? t('ছবি তৈরি হচ্ছে…', 'Preparing the photo…') : photo ? t('অন্য ছবি দিন', 'Choose another photo') : t('ছবি তুলুন বা বাছুন', 'Take or choose a photo')}<input id="photo" type="file" accept="image/*" className="sr-only" disabled={shot === 'busy'} onChange={(e) => { const f = e.target.files?.[0]; if (f) void take(f); e.target.value = '' }} /></label>
              <p className={`mt-1 text-[14.5px] ${shot === 'bad' ? 'text-sosdark' : 'text-soft'}`} role={shot === 'bad' ? 'alert' : undefined}>{shot === 'bad' ? t('এই ছবি নেওয়া যায়নি। অন্য ছবি দিন, অথবা ছবি ছাড়াই SOS পাঠান।', 'This photo could not be used. Choose another, or send the SOS without one.') : t('SOS আগে যাবে, ছবি পরে। ছবি শুধু কন্ট্রোল রুম আর আপনার উদ্ধারকারী দল দেখবে।', 'The SOS goes first, the photo after it. Only the control room and your rescue team can see it.')}</p>
            </div></>}
          </div>
        </Step>
        <details className="card group">
          <summary className="press flex min-h-[56px] cursor-pointer list-none items-center gap-3 rounded px-4 [&::-webkit-details-marker]:hidden"><Icon name="sms" className="text-deep" /><span className="flex-1 font-medium">{t('নিজে হাতে SMS লিখতে চাইলে', 'To type the SMS yourself')}</span><Icon name="next" size={18} className="rotate-90 text-soft transition-transform group-open:-rotate-90" /></summary>
          <div className="px-4 pb-4">
            <p className="tnum rounded-sm bg-mist px-3 py-2.5 text-[17px] font-bold break-words select-all">{sms}</p>
            <p className="mt-2 text-soft">{NUMBER ? <>{t('পাঠান এই নম্বরে: ', 'Send it to: ')}<b className="tnum text-ink">{NUMBER}</b></> : t('কন্ট্রোল রুমের SMS নম্বর এখনো চালু হয়নি।', 'The control room SMS number is not active yet.')}</p>
            <p className="mt-2 text-[14.5px] text-soft">{t('টাওয়ার না থাকলেও Banglalink সিমের কিছু 4G ফোন স্যাটেলাইট দিয়ে SMS পাঠাতে পারে। আমরা এটি নিজেরা পরীক্ষা করিনি।', 'With no tower, some 4G phones with a Banglalink SIM can send an SMS by satellite. We have not tested this ourselves.')}</p>
          </div>
        </details>
        {!home && <div className="card"><Row icon="family" title={t('পরিবার আগে নিবন্ধন করুন', 'Register your family early')} text={t('তখন SOS দিলে বাড়ির তথ্য নিজেই সাথে যাবে', 'Then an SOS takes your home details with it')} href={mode === 'drill' ? '/register?mode=drill' : '/register'} /></div>}
      </div>
      <div className="sticky bottom-[var(--nav)] z-20 max-md:[@media(max-height:480px)]:static -mx-4 mt-4 border-t border-line bg-white px-4 py-3 md:bottom-0 md:mx-0 md:rounded md:border md:shadow-1">
        <div className="flex gap-2.5">
          <button className="btn btn-sos min-h-[56px] flex-1 text-[18px] font-bold" onClick={sos} disabled={busy || !up}><Icon name="alert" size={24} />{busy ? t('পাঠানো হচ্ছে…', 'Sending…') : t('SOS পাঠান', 'Send SOS request')}</button>
          {NUMBER ? <button className="btn min-h-[56px]" onClick={bySms}><Icon name="sms" />{t('SMS', 'SMS')}</button> : <a className="btn min-h-[56px]" href="tel:999"><Icon name="phone" />{t('৯৯৯', '999')}</a>}
        </div>
      </div>
    </Shell>
  )
}
