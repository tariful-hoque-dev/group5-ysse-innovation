'use client'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { KIND_LABEL, SKILLS } from '@/core/account'
import { district } from '@/core/districts'
import { nearest, useHere } from '@/lib/here'
import { useAgo, useLang } from '@/lib/lang'
import { useNear } from '@/lib/near'
import { useFacts } from '@/lib/citizen'
import { myHome, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { Bones, DrillBar, Empty, Note, Shell, Tag } from '@/ui/kit'
import { mePin, roundPin } from '@/ui/pins'
import { useFar } from '@/lib/far'
import { LiteMap } from '@/ui/places'
import type { Mark } from '@/ui/places/lite'
import { useGpsWords } from '@/ui/place'

export default function Volunteers() {
  const { t, n, say, lang } = useLang(), ago = useAgo(), far = useFar(), [mode, ready] = useMode(), near = useNear(mode, ready), { data } = useFacts(mode, ready), words = useGpsWords()
  const [home, setHome] = useState<MyHome | null>(null), { here, state, why, ask } = useHere(home), [sel, setSel] = useState<number | null>(null)
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  const list = useMemo(() => nearest(near.list, here), [near.list, here]), pick = sel != null ? list[sel] : null
  const marks = useMemo<Mark[]>(() => [...list.map((p, k) => ({ id: `${k}`, lat: p.lat, lng: p.lng, label: p.name, html: roundPin(p.kind, p.status === 'free' ? '#25865a' : '#855200', sel === k), onClick: () => setSel(k), z: sel === k ? 900 : 0 })), ...(here ? [{ id: 'me', lat: here.lat, lng: here.lng, html: mePin(), label: t('আপনি এখানে', 'You are here'), z: 500 }] : [])], [list, here, sel, t])
  const fit = useMemo<[number, number][] | null>(() => { const p: [number, number][] = [...(here ? [[here.lat, here.lng] as [number, number]] : []), ...list.slice(0, 5).map((x): [number, number] => [x.lat, x.lng])]; return p.length > 1 ? p : null }, [list, here])
  return (
    <Shell title={t('কাছের স্বেচ্ছাসেবী', 'Nearby volunteers')} wide>
      {mode === 'drill' && <DrillBar text={t('মহড়া: এখানকার স্বেচ্ছাসেবীরা বানানো।', 'Drill: the volunteers here are made up.')} />}
      <p className="mb-4 max-w-[68ch] text-soft">{t('শুধু যাচাই করা স্বেচ্ছাসেবী, যাঁরা এখন কাজে আছেন আর নিজের জায়গা দেখাতে রাজি। জায়গা প্রায় ১ কিলোমিটার ধরে দেখানো হয়, আর ফোন নম্বর দেখানো হয় না।', 'Only checked volunteers who are on duty now and agreed to be seen. The place is shown to about 1 km, and phone numbers are not shown.')}</p>
      {near.state === 'login' ? <Empty icon="people" title={t('দেখতে লগইন করুন', 'Log in to see them')} text={data ? t(`এখন ${n(data.helpers ?? 0)} জন স্বেচ্ছাসেবী কাজে আছেন। তাঁদের নিরাপত্তার জন্য জায়গা শুধু অ্যাকাউন্টধারীরা দেখেন।`, `${data.helpers ?? 0} volunteers are on duty now. For their safety, only people with an account see where they are.`) : undefined}><Link href="/login" className="btn btn-main w-full">{t('লগইন', 'Log in')}</Link><Link href="/signup" className="btn mt-3 w-full">{t('সাইন আপ', 'Sign up')}</Link></Empty>
        : <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="space-y-3"><LiteMap page label={t('স্বেচ্ছাসেবীদের ম্যাপ', 'Map of volunteers')} className="h-[44dvh] min-h-[280px] rounded border border-line lg:h-[480px]" marks={marks} fit={fit} focus={fit ? null : here ? { ...here, zoom: 11 } : null} onPick={() => setSel(null)} />
            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-[14.5px]"><li className="flex items-center gap-1.5"><span aria-hidden className="size-4 rounded-full border-2 border-leaf bg-white" />{t('কাজে নামতে পারবেন', 'Available')}</li><li className="flex items-center gap-1.5"><span aria-hidden className="size-4 rounded-full border-2 border-warndark bg-white" />{t('একটি উদ্ধারে আছেন', 'On a rescue')}</li><li className="flex items-center gap-1.5"><span aria-hidden className="size-3.5 rounded-full bg-[#1f6fd1]" />{t('আপনি', 'You')}</li></ul></div>
          <div className="space-y-3">
            {!here && <button type="button" className="btn w-full" disabled={state === 'busy'} onClick={() => void ask()}><Icon name="gps" size={20} />{state === 'busy' ? t('আপনার জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('দূরত্ব দেখতে জায়গা দিন', 'Share your location to see distances')}</button>}
            {!here && <p className="text-[14.5px] text-soft">{t('দূরত্বের হিসাব আপনার ফোনেই হয়। আপনার জায়গা কোথাও পাঠানো হয় না।', 'The distance is worked out on your phone. Your location is not sent anywhere.')}</p>}
            {state === 'fail' && <Note tone="bad">{words(why)}</Note>}
            {near.state === 'busy' ? <Bones /> : near.state === 'away' ? <Note tone="bad">{t('তালিকা আনা যায়নি।', 'The list could not be fetched.')} <button type="button" className="min-h-11 font-bold underline" onClick={near.again}>{t('আবার চেষ্টা', 'Try again')}</button></Note>
              : !list.length ? <Empty icon="people" title={t('এখন কোনো স্বেচ্ছাসেবী জায়গা দেখাচ্ছেন না', 'No volunteer is showing a place now')} text={t('SOS পাঠালে কন্ট্রোল রুম আর কাজে থাকা দল তবু খবর পায়।', 'An SOS still reaches the control room and the teams on duty.')} />
              : <ul className="card rows">{list.map((p, k) => <li key={k}><button type="button" className={`press flex min-h-[64px] w-full items-start gap-3 px-4 py-3 text-left ${sel === k ? 'bg-pale' : ''}`} aria-expanded={sel === k} onClick={() => setSel(sel === k ? null : k)}><Icon name={p.kind} size={24} className={p.status === 'free' ? 'text-leaf' : 'text-warndark'} /><span className="min-w-0 flex-1 leading-snug"><span className="block font-semibold">{p.name}</span><span className="block text-[14.5px] text-soft">{say(KIND_LABEL[p.kind])}{p.m != null && ` · ${t('প্রায়', 'about')} ${far(Math.max(1000, p.m))}`}</span>
                  {pick === p && <span className="mt-1.5 block text-[14.5px]">{p.skills.length > 0 && <span className="block">{t('পারেন', 'Skills')}: {p.skills.map((s) => say(SKILLS[s])).join(', ')}</span>}{p.district && <span className="block">{t('কাজের জেলা', 'Works in')}: {lang === 'bn' ? district(p.district)?.bn : district(p.district)?.en}</span>}{p.no && <span className="tnum block">{t('স্বেচ্ছাসেবী নম্বর', 'Volunteer number')}: {p.no}</span>}<span className="block text-soft">{t('শেষ দেখা', 'Last seen')} {ago(p.seen_at)}</span></span>}</span><Tag tone={p.status === 'free' ? 'green' : 'amber'}>{p.status === 'free' ? t('খালি', 'Available') : t('কাজে', 'Busy')}</Tag></button></li>)}</ul>}
            <Link href={`/sos${mode === 'drill' ? '?mode=drill' : ''}`} className="btn btn-sos w-full"><Icon name="alert" size={21} />{t('বিপদে? SOS পাঠান', 'In danger? Send an SOS')}</Link>
            <p className="text-[14.5px] text-soft">{t('SOS দিলে ২৫ কিলোমিটারের মধ্যে থাকা খালি স্বেচ্ছাসেবীরা খবর পান। কেউ কাজটি নিলে তাঁর নাম আর নম্বর “আমার SOS” পাতায় আসে।', 'An SOS tells the free volunteers within 25 km. When one of them takes it, the name and number appear on “My SOS”.')}</p>
          </div>
        </div>}
    </Shell>
  )
}
