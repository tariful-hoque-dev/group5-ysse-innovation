'use client'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { DANGER_LABEL, WATER_LABEL } from '@/core/score'
import { unionById } from '@/core/geo'
import { sosId } from '@/core/id'
import { useAgo, useLang } from '@/lib/lang'
import { dropOut, onOutbox, outbox, sendNow, type Outgoing } from '@/lib/store'
import { Icon } from '@/ui/icons'
import { Note, Shell, Track, useOnline, type Stop } from '@/ui/kit'

type Seen = { id: string; code: string | null; incident: string | null; seen: boolean; job: { status: string; minutes: number; team: { name: string } | null; shelter: { name: string } | null } | null }
export default function MySos() {
  const { t, n, say, lang } = useLang(), ago = useAgo(), online = useOnline()
  const [list, setList] = useState<Outgoing[] | null>(null), [seen, setSeen] = useState<Record<string, Seen>>({}), [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const load = useCallback(async () => {
    const mine = (await outbox().catch(() => [])).filter((o) => o.own)
    setList(mine)
    const ids = mine.filter((o) => o.received_at).slice(0, 20).map((o) => o.id)
    if (!ids.length || !navigator.onLine) return
    try {
      const j = await (await fetch(`/api/report?ids=${ids.join(',')}`)).json()
      if (j.ok) setSeen(Object.fromEntries(j.reports.map((r: Seen) => [r.id, r])))
    } catch { /* keep what we have */ }
  }, [])
  useEffect(() => { void load(); const off = onOutbox(load), k = setInterval(load, 12000); return () => { off(); clearInterval(k) } }, [load])

  const stops = (o: Outgoing): Stop[] => {
    const s = seen[o.id], j = s?.job, got = !!o.received_at, out: Stop[] = [{ label: t('এই ফোনে জমা আছে', 'Saved on this phone'), note: ago(o.saved_at), state: 'done' }]
    if (o.sms_opened_at && !got) out.push({ label: t('SMS অ্যাপ খোলা হয়েছে', 'SMS app was opened'), note: t('SMS সত্যিই গেছে কি না, এই পাতা জানতে পারে না। আপনার SMS অ্যাপে দেখুন।', 'This page cannot know if the SMS was really sent. Check your SMS app.'), state: 'now' })
    if (o.handed_at && !got) out.push({ label: t('একটি নৌকার ফোনে দেওয়া হয়েছে', 'Handed to a boat’s phone'), note: t('নেটওয়ার্ক পেলে ওই ফোন এটি পাঠিয়ে দেবে।', 'That phone will send it when it finds a network.'), state: 'now' })
    out.push({ label: t('কন্ট্রোল রুম পেয়েছে', 'Received by the control room'), note: got ? `${ago(o.received_at!)}${s?.code ? ` · ${t('নম্বর', 'Number')} ${n(s.code)}` : ''}` : online ? t('পাঠানোর চেষ্টা চলছে', 'Still trying to send') : t('ইন্টারনেট এলে নিজে থেকেই যাবে', 'Goes by itself when internet returns'), state: got ? 'done' : 'next' })
    if (s?.incident === 'false') return [...out, { label: t('কন্ট্রোল রুম এটি বন্ধ করেছে', 'Closed by the control room'), note: t('এখনো বিপদে থাকলে আবার SOS পাঠান বা 999 নম্বরে ফোন করুন।', 'If you are still in danger, send a new SOS or call 999.'), state: 'bad' }]
    const go = !!j, done = s?.incident === 'rescued' || j?.status === 'done', here = j?.status === 'arrived'
    out.push({ label: go ? t(`${j!.team?.name ?? 'দল'} পাঠানো হয়েছে`, `${j!.team?.name ?? 'A team'} is assigned`) : t('দল ঠিক করা হচ্ছে', 'Finding a team'), note: go && !done && !here ? t(`প্রায় ${n(j!.minutes)} মিনিটের পথ`, `About ${j!.minutes} minutes away when it left`) : undefined, state: go ? 'done' : got ? 'now' : 'next' })
    out.push({ label: here && !done ? t('দল পৌঁছে গেছে', 'The team has arrived') : t('দল পৌঁছাবে', 'The team arrives'), state: done || here ? 'done' : go ? 'now' : 'next' })
    out.push({ label: t('নিরাপদ জায়গায়', 'In a safe place'), note: j?.shelter?.name, state: done ? 'done' : 'next' })
    return out
  }
  return (
    <Shell>
      <h1 className="mt-2 text-[34px] font-extrabold text-deep">{t('আমার SOS', 'My SOS')}</h1>
      {msg && <div className="mt-3"><Note>{msg}</Note></div>}
      {list && !list.length && (
        <div className="mt-6 border-y border-line py-8">
          <p className="text-[19px]">{t('এই ফোন থেকে কোনো SOS পাঠানো হয়নি।', 'No SOS was sent from this phone.')}</p>
          <Link href="/" className="btn btn-sos mt-5 w-full sm:w-auto"><Icon name="alert" />{t('সাহায্য চাই', 'Get help')}</Link>
        </div>
      )}
      {list?.map((o) => {
        const r = o.report, u = unionById(r.union_id)
        return (
          <article key={o.id} className="rise mt-5 border-t-2 border-deep pt-4">
            <p className="flex flex-wrap items-baseline gap-x-2 text-[19px] font-bold">
              {r.mode === 'drill' && <span className="bg-pale px-2 text-[15px]">{t('মহড়া', 'Drill')}</span>}
              {r.danger && say(DANGER_LABEL[r.danger])}{r.people ? ` · ${t(`${n(r.people)} জন`, `${r.people} people`)}` : ''}{r.water_level != null ? ` · ${t('পানি', 'water')} ${say(WATER_LABEL[r.water_level]).toLowerCase()}` : ''}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2"><span className="text-soft">{t('SOS নম্বর', 'SOS number')}</span><b className="tnum text-[24px] tracking-wide text-deep select-all">{sosId(o.id)}</b><span className="text-[15px] text-soft">{t('ফোনে কথা বলার সময় এটি বলুন', 'Say this when you talk on the phone')}</span></p>
            <p className="mb-5 text-soft">{r.household_code ?? (u ? (lang === 'bn' ? u.bn : u.en) : '')}</p>
            <Track stops={stops(o)} />
            {!o.received_at && (
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button className="btn btn-main" disabled={busy} onClick={async () => { setBusy(true); const k = await sendNow(); setBusy(false); setMsg(k ? '' : t('এখনো পাঠানো যায়নি। এটি এই ফোনে জমা আছে, আবার চেষ্টা হবে।', 'Not sent yet. It is saved on this phone and will be tried again.')) }}><Icon name="wifi" />{busy ? t('পাঠানো হচ্ছে…', 'Sending…') : t('এখনই পাঠান', 'Send now')}</button>
                <Link className="btn" href="/carry"><Icon name="qr" />{t('QR দিয়ে নৌকায় দিন', 'Hand to a boat by QR')}</Link>
              </div>
            )}
            {o.received_at && <button className="mt-4 min-h-11 text-[15px] font-semibold text-soft underline" onClick={() => dropOut(o.id)}>{t('এই ফোন থেকে মুছুন', 'Remove from this phone')}</button>}
          </article>
        )
      })}
    </Shell>
  )
}
