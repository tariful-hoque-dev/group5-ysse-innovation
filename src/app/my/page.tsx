'use client'
import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import { useArea } from '@/lib/area'
import { AwayNote } from '@/ui/place'
import { PHASES, showPhone, sosPhase, sosState, type Phase } from '@/core/citizen'
import { unionById } from '@/core/geo'
import { sosId } from '@/core/id'
import { DANGER_LABEL, WATER_LABEL } from '@/core/score'
import { useMine } from '@/lib/citizen'
import { useAgo, useClock, useLang } from '@/lib/lang'
import { cancelSos, dropOut, sendNow, type Outgoing } from '@/lib/store'
import { DANGER_ICON, Icon } from '@/ui/icons'
import { Bones, Call, Empty, Note, Shell, Tag, Track, useOnline, type Stop, type Tone } from '@/ui/kit'
import { Ask } from '@/ui/sheet'

const TONE: Record<Phase, Tone> = { created: 'amber', waiting: 'amber', submitted: 'grey', received: 'grey', assigned: 'green', accepted: 'green', rescue: 'green', resolved: 'solid', cancelled: 'red' }
/** The place in words. Outside Feni the phone finds the district from its own borders. */
function Where({ o }: { o: Outgoing }) {
  const { t, lang } = useLang(), r = o.report, spot = r.lat != null ? { lat: r.lat, lng: r.lng! } : null, found = useArea(spot).area, u = found ?? unionById(r.union_id)
  return <>{[r.household_code, u && (lang === 'bn' ? u.bn : u.en)].filter(Boolean).join(' · ') || (spot ? `${spot.lat.toFixed(5)}, ${spot.lng.toFixed(5)}` : t('জায়গা জানা নেই', 'Place not known'))}</>
}
/** Outside Feni nobody of ours is near. The person must know that while waiting. */
function Away({ o }: { o: Outgoing }) {
  const { lang } = useLang(), r = o.report, w = useArea(r.lat != null ? { lat: r.lat, lng: r.lng! } : null), wide = r.lat == null ? unionById(r.union_id) : null, u = w.area ?? wide
  return w.away || wide?.wide ? <div className="my-4 text-left"><AwayNote name={u ? (lang === 'bn' ? u.bn : u.en) : undefined} /></div> : null
}
export default function MySos() {
  const { t, n, say, lang } = useLang(), ago = useAgo(), online = useOnline(), { list, seen } = useMine()
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [fresh, setFresh] = useState<string | null>(null), [open, setOpen] = useState<string | null>(null), [drop, setDrop] = useState<string | null>(null)
  useEffect(() => { setFresh(location.hash.slice(1) || null) }, [])
  const clock = useClock()
  const send = async () => { setBusy(true); const k = await sendNow(); setBusy(false); setMsg(k ? '' : t('এখনো পাঠানো যায়নি। এটি এই ফোনে জমা আছে, আবার চেষ্টা হবে।', 'Not sent yet. It is saved on this phone and will be tried again.')) }

  const [end, setEnd] = useState<Outgoing | null>(null), [told, setTold] = useState<{ id: string; bad: boolean; text: string } | null>(null)
  const phase = (o: Outgoing) => sosPhase({ received: !!o.received_at, cancelled: !!o.cancelled_at, online }, seen[o.id])
  const cancel = async (o: Outgoing) => {
    setBusy(true); const r = await cancelSos(o); setBusy(false); setFresh(null)
    setTold({ id: o.id, bad: !r.ok || r.result === 'kept', text: !r.ok ? t(r.bn, r.en) : r.result === 'closed' ? (o.received_at ? t('SOS বাতিল হয়েছে, কন্ট্রোল রুম জানে।', 'The SOS is cancelled, and the control room knows.') : t('SOS বাতিল হয়েছে। এটি আর পাঠানো হবে না।', 'The SOS is cancelled. It will not be sent.')) : r.result === 'over' ? t('এই SOS আগেই শেষ হয়ে গেছে।', 'This SOS was already over.') : t('আপনার কথা কন্ট্রোল রুম পেয়েছে। দল পৌঁছে গেছে বা অন্য কেউও এখান থেকে সাহায্য চেয়েছেন, তাই তারা নিশ্চিত হয়ে তবে বন্ধ করবে।', 'The control room has your message. A team is already there, or somebody else asked for help here too, so they make sure first before closing it.') })
  }

  const stops = (o: Outgoing): Stop[] => {
    const s = seen[o.id], j = s?.job && (s.job.status !== 'done' || s.incident === 'rescued') ? s.job : null, got = !!o.received_at, out: Stop[] = [{ label: o.loose ? t('এই পাতায় লেখা আছে', 'Written on this page') : t('এই ফোনে জমা আছে', 'Saved on this phone'), note: ago(o.saved_at), state: 'done' }]
    if (o.cancelled_at) return [...out, ...(got ? [{ label: t('কন্ট্রোল রুম পেয়েছিল', 'The control room had received it'), note: ago(o.received_at!), state: 'done' as const }] : []), { label: t('আপনি বাতিল করেছেন', 'You cancelled it'), note: `${ago(o.cancelled_at)}. ${t('আবার বিপদ হলে নতুন SOS পাঠান।', 'Send a new SOS if there is danger again.')}`, state: 'bad' }]
    if (o.sms_opened_at && !got) out.push({ label: t('SMS অ্যাপ খোলা হয়েছে', 'SMS app was opened'), note: t('SMS সত্যিই গেছে কি না, এই পাতা জানতে পারে না। আপনার SMS অ্যাপে দেখুন।', 'This page cannot know if the SMS was really sent. Check your SMS app.'), state: 'now' })
    if (o.handed_at && !got) out.push({ label: t('একটি নৌকার ফোনে দেওয়া হয়েছে', 'Handed to a boat’s phone'), note: t('নেটওয়ার্ক পেলে ওই ফোন এটি পাঠিয়ে দেবে।', 'That phone will send it when it finds a network.'), state: 'now' })
    out.push({ label: t('কন্ট্রোল রুম পেয়েছে', 'Received by the control room'), note: got ? `${ago(o.received_at!)}${s?.code ? ` · ${t('নম্বর', 'Number')} ${n(s.code)}` : ''}` : online ? t('পাঠানোর চেষ্টা চলছে', 'Still trying to send') : t('ইন্টারনেট এলে নিজে থেকেই যাবে', 'Goes by itself when internet returns'), state: got ? 'done' : 'next' })
    if (s?.incident === 'false') return [...out, { label: t('কন্ট্রোল রুম এটি বন্ধ করেছে', 'Closed by the control room'), note: t('এখনো বিপদে থাকলে আবার SOS পাঠান বা 999 নম্বরে ফোন করুন।', 'If you are still in danger, send a new SOS or call 999.'), state: 'bad' }]
    const go = !!j, done = s?.incident === 'rescued', here = j?.status === 'arrived'
    out.push({ label: go ? t(`${j!.team?.name ?? 'দল'} পাঠানো হয়েছে`, `${j!.team?.name ?? 'A team'} is assigned`) : t('দল ঠিক করা হচ্ছে', 'Finding a team'), note: go && !done && !here ? t(`প্রায় ${n(j!.minutes)} মিনিটের পথ`, `The way takes about ${j!.minutes} minutes`) : undefined, state: go ? 'done' : got ? 'now' : 'next' })
    out.push({ label: j && (j.accepted || j.status !== 'approved') ? t(`${j.team?.person ? 'স্বেচ্ছাসেবী' : 'দল'} কাজটি নিয়েছেন`, `The ${j.team?.person ? 'volunteer' : 'team'} accepted`) : t('উদ্ধারকারীর সম্মতি', 'The rescuer accepts'), note: go && j!.status === 'approved' && !j!.accepted ? t('উত্তরের অপেক্ষা। দেরি হলে কন্ট্রোল রুম অন্য দল ঠিক করে।', 'Waiting for the answer. If it takes long, the control room finds another team.') : undefined, state: j && (j.accepted || j.status !== 'approved') ? 'done' : go ? 'now' : 'next' })
    const yes = !!j && (!!j.accepted || j.status !== 'approved')
    out.push({ label: here || (done && go) ? t('দল পৌঁছে গেছে', 'The team has arrived') : t('দল পৌঁছাবে', 'The team arrives'), state: done || here ? 'done' : yes ? 'now' : 'next' })
    out.push({ label: t('নিরাপদ জায়গায়', 'In a safe place'), note: j?.shelter?.name, state: done ? 'done' : 'next' })
    return out
  }
  const photoLine = (o: Outgoing) => o.photo_at ? t('পৌঁছেছে', 'Received') : o.photo_no ? t('পাঠানো যায়নি', 'Could not be sent') : o.photo ? t('SOS-এর পরে যাবে', 'Goes after the SOS') : ''
  // What the server answered, when it was reached but did not take the SOS.
  const refusal = (o: Outgoing) => { try { const e = JSON.parse(o.error ?? 'null') as { bn: string; en: string } | null; return e ? t(e.bn, e.en) : '' } catch { return '' } }
  const waiting = (o: Outgoing) => <div className="mt-4 space-y-3 text-left">{o.loose && <Note tone="bad">{t('এই ফোনে জমা রাখা যাচ্ছে না। পাঠানো না হওয়া পর্যন্ত এই পাতা বন্ধ করবেন না।', 'This phone cannot save it. Do not close this page until it is sent.')}</Note>}{(refusal(o) || msg) && <Note tone="bad">{refusal(o) || msg}</Note>}<div className="grid gap-3 sm:grid-cols-2"><button className="btn btn-main" disabled={busy || !online} onClick={send}><Icon name="wifi" />{busy ? t('পাঠানো হচ্ছে…', 'Sending…') : online ? t('আবার পাঠান', 'Try again now') : t('ইন্টারনেটের অপেক্ষায়', 'Waiting for internet')}</button><Link className="btn" href="/carry"><Icon name="qr" />{t('QR দিয়ে নৌকায় দিন', 'Hand to a boat by QR')}</Link></div></div>
  const ending = <Ask open={!!end} onClose={() => setEnd(null)} title={t('SOS বাতিল করবেন?', 'Cancel the SOS?')} text={end?.received_at ? t('শুধু নিরাপদে থাকলেই বাতিল করুন। দল রওনা হয়ে থাকলে তাদেরও জানানো হবে।', 'Cancel only if you are safe. If a team is already on the way, it is told too.') : t('এটি এখনো পাঠানো হয়নি। বাতিল করলে আর যাবে না।', 'It has not been sent yet. If you cancel, it never goes.')} yes={t('হ্যাঁ, বাতিল', 'Yes, cancel')} onYes={() => end && void cancel(end)} />
  // The "it is with the control room" page is right only while nothing has happened yet. After that, the steps with the name of the team.
  const now = list?.find((o) => o.id === fresh && !o.cancelled_at && ['saved', 'sent', 'review'].includes(sosState(!!o.received_at, seen[o.id])))
  if (now) {
    const got = !!now.received_at
    const facts: [string, ReactNode][] = [[t('জায়গা', 'Place'), <Where key="w" o={now} />], ...(now.report.place_text ? [[t('ঠিকানা', 'Address'), now.report.place_text] as [string, ReactNode]] : []), [t('সময়', 'Time'), clock(now.saved_at)], [t('অবস্থা', 'Status'), say(PHASES[phase(now)])], ...(photoLine(now) ? [[t('ছবি', 'Photo'), photoLine(now)] as [string, ReactNode]] : [])]
    return (
      <Shell title={t('SOS এর অবস্থা', 'SOS status')}>
        {now.report.mode === 'drill' && <p className="mb-3"><Tag tone="solid">{t('মহড়া', 'Drill')}</Tag></p>}
        <section className="card p-5 text-center" aria-live="polite">
          <span className={`mx-auto grid size-14 place-items-center rounded-full ${got ? 'bg-pale text-leafdark' : 'bg-sand text-warndark'}`}><Icon name={got ? 'check' : 'clock'} size={30} /></span>
          <h2 className="mt-3 text-[21px] font-bold">{got ? t('কন্ট্রোল রুম আপনার SOS পেয়েছে', 'The control room has your SOS') : online || now.loose ? t('SOS এখনো পাঠানো যায়নি', 'The SOS is not sent yet') : t('SOS এই ফোনে জমা আছে', 'The SOS is saved on this phone')}</h2>
          <p className="mx-auto mt-1 max-w-[40ch] text-soft">{got ? t('এখনো কোনো দল ঠিক হয়েছে ধরে নেবেন না। দল ঠিক হলে এখানেই নাম আসবে।', 'Do not assume a team is on the way yet. When one is assigned, its name appears here.') : t('কন্ট্রোল রুম এখনো জানে না। সংযোগ পেলে নিজে থেকেই যাবে। দেরি হলে ৯৯৯ এ ফোন করুন।', 'The control room does not know yet. It goes by itself when there is a connection. If it takes long, call 999.')}</p>
          <p className="mt-4 text-[14.5px] text-soft">{t('আপনার SOS নম্বর', 'Your SOS number')}</p><p className="tnum text-[30px] leading-tight font-bold tracking-wide text-deep select-all">{sosId(now.id)}</p>
          <dl className="rows mt-4 border-t border-line text-left">{facts.map(([k, v]) => <div key={k} className="flex gap-4 py-2.5"><dt className="w-20 shrink-0 text-soft">{k}</dt><dd className="tnum flex-1 text-right font-medium">{v}</dd></div>)}</dl>
          <Away o={now} />
          {!got && waiting(now)}
          <button type="button" className="press mt-3 min-h-11 rounded-sm px-2 text-[15px] font-medium text-soft underline" onClick={() => setEnd(now)}>{t('আর সাহায্য লাগবে না, বাতিল করুন', 'No help needed any more, cancel')}</button>
        </section>
        <section className="card mt-4 p-4"><h2 className="mb-3 text-[17px] font-bold">{t('এখন কী করবেন', 'What to do now')}</h2>
          <ul className="space-y-2.5">{[t('যত উঁচুতে পারেন উঠুন, সবাই এক জায়গায় থাকুন।', 'Go as high as you can and stay together.'), t('ফোনের চার্জ বাঁচান, কিন্তু ফোন বন্ধ করবেন না।', 'Save the battery, but keep the phone on.'), t('নৌকা দেখলে আলো বা কাপড় নেড়ে ডাকুন।', 'When you see a boat, signal with a light or a cloth.'), t('অবস্থা খারাপ হলে ৯৯৯ এ ফোন করুন।', 'If it gets worse, call 999.')].map((x) => <li key={x} className="flex gap-3"><Icon name="check" size={20} className="mt-0.5 text-leaf" />{x}</li>)}</ul>
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><a className="btn" href="tel:999"><Icon name="phone" />{t('৯৯৯ এ ফোন', 'Call 999')}</a><button className="btn btn-main" onClick={() => { setFresh(null); setOpen(now.id); history.replaceState(null, '', '/my') }}>{t('পুরো অগ্রগতি দেখুন', 'See all the steps')}</button></div>
        </section>
        {ending}
      </Shell>
    )
  }
  return (
    <Shell title={t('আমার SOS', 'My SOS requests')}>
      {!list && <Bones />}
      {list && !list.length && <Empty icon="list" title={t('এই ফোন থেকে কোনো SOS পাঠানো হয়নি', 'No SOS was sent from this phone')} text={t('পাঠালে তার নম্বর আর প্রতিটি ধাপ এখানে দেখবেন।', 'When you send one, its number and every step appear here.')}><Link href="/sos" className="btn btn-sos w-full"><Icon name="alert" />{t('সাহায্য চাই', 'Get help')}</Link></Empty>}
      <div className="space-y-4">{list?.map((o, k) => {
        const r = o.report, state = o.cancelled_at ? 'closed' : sosState(!!o.received_at, seen[o.id]), step = phase(o), show = open ? open === o.id : fresh && list.some((x) => x.id === fresh) ? o.id === fresh : k === 0, job = seen[o.id]?.job, team = job && (job.status !== 'done' || state === 'done') ? job.team?.name : undefined
        return (
          <article key={o.id} className="card">
            <button className="press block w-full rounded p-4 text-left" aria-expanded={show} onClick={() => setOpen(show ? 'none' : o.id)}>
              <span className="flex items-center gap-3"><Icon name={DANGER_ICON[r.danger ?? 'other']} size={25} className="text-deep" /><span className="min-w-0 flex-1"><b className="block text-[16.5px] leading-snug">{r.danger && say(DANGER_LABEL[r.danger])}{r.people ? ` · ${t(`${n(r.people)} জন`, `${r.people} people`)}` : ''}{r.mode === 'drill' && ` (${t('মহড়া', 'Drill')})`}</b><span className="tnum block text-[14.5px] text-soft">{sosId(o.id)}</span><span className="tnum block text-[14.5px] text-soft">{clock(o.saved_at)}</span></span><Tag tone={TONE[step]}>{say(PHASES[step])}</Tag></span>
            </button>
            {show && <div className="px-4 pb-4">
              <dl className="rows mb-5 rounded-sm bg-mist px-3 text-[15px]">
                {([[t('জায়গা', 'Place'), <Where key="w" o={o} />], ...(r.water_level != null ? [[t('পানি', 'Water'), say(WATER_LABEL[r.water_level])]] : []), ...(photoLine(o) ? [[t('ছবি', 'Photo'), photoLine(o)]] : []), [t('দল', 'Team'), team ?? t('এখনো ঠিক হয়নি', 'Not assigned yet')], ...(r.mode === 'drill' ? [[t('ধরন', 'Kind'), t('মহড়া, আসল নয়', 'Drill, not real')]] : [])] as [string, ReactNode][]).map(([a, b]) => <div key={a} className="flex gap-4 py-2"><dt className="w-20 shrink-0 text-soft">{a}</dt><dd className="flex-1 text-right font-medium">{b}</dd></div>)}
              </dl>
              {!['done', 'closed'].includes(state) && <Away o={o} />}
              <Track stops={stops(o)} />
              {told?.id === o.id && <div className="mt-4"><Note tone={told.bad ? 'info' : 'good'}>{told.text}</Note></div>}
              {job?.team?.phone && !['done', 'closed'].includes(state) && <div className="mt-4"><Call to={job.team.phone} mode={r.mode} label={`${t('ফোন করুন', 'Call')}: ${job.team.name}, ${n(showPhone(job.team.phone))}`} className="btn w-full" /></div>}
              {!['done', 'closed'].includes(state) && <button type="button" className="btn btn-red mt-4 w-full" disabled={busy} onClick={() => setEnd(o)}>{t('আর সাহায্য লাগবে না, বাতিল করুন', 'No help needed any more, cancel')}</button>}
              {!o.received_at && !o.cancelled_at ? waiting(o) : <button className="press -ml-2 mt-4 min-h-11 rounded-sm px-2 text-[15px] font-medium text-soft" onClick={() => setDrop(o.id)}>{t('এই ফোন থেকে মুছুন', 'Remove from this phone')}</button>}
            </div>}
          </article>
        )
      })}</div>
      {ending}
      <Ask open={!!drop} onClose={() => setDrop(null)} title={t('এই ফোন থেকে মুছবেন?', 'Remove from this phone?')} text={t('কন্ট্রোল রুমে SOS থেকে যাবে, কিন্তু আপনি আর এর অবস্থা দেখতে পাবেন না।', 'The control room keeps the SOS, but you will no longer see its status.')} yes={t('মুছুন', 'Remove')} onYes={() => drop && void dropOut(drop)} />
    </Shell>
  )
}
