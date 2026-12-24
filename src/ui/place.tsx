'use client'
import { useState } from 'react'
import { inServiceArea, UNIONS, unionAt } from '@/core/geo'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'
import { Note } from './kit'

export type Spot = { lat: number; lng: number; radius_m: number }
/** Why there is no place: refused, switched off, too slow, the question was left open, or so rough that it is no help. */
export type NoGps = 'denied' | 'off' | 'slow' | 'open' | 'rough'
export const whyNot = (e: unknown): NoGps => (e as { why?: NoGps } | null)?.why ?? 'off'
/** Above this many metres a place is shown as rough, and a union chosen by hand counts for more. */
export const ROUGH_M = 1000
/** The browser's own clock starts only after the person has answered its question, so we keep a second one. */
export const askGps = (ms = 12000, wait = 20000) => new Promise<Spot>((ok, no) => {
  const fail = (why: NoGps) => { clearTimeout(clock); no(Object.assign(new Error(why), { why })) }
  const clock = setTimeout(() => fail('open'), ms + wait)
  if (!navigator.geolocation) return fail('off')
  navigator.geolocation.getCurrentPosition((p) => {
    if (p.coords.accuracy > 5000) return fail('rough')
    clearTimeout(clock); ok({ lat: p.coords.latitude, lng: p.coords.longitude, radius_m: Math.round(p.coords.accuracy) })
  }, (e) => fail(e.code === 1 ? 'denied' : e.code === 3 ? 'slow' : 'off'), { enableHighAccuracy: true, timeout: ms, maximumAge: 60000 })
})
/** The reason in plain words, with what to do about it. */
export function useGpsWords() {
  const { t } = useLang()
  return (w: NoGps) => ({
    denied: t('লোকেশনের অনুমতি নেই। ফোনের Location চালু করুন, আর ব্রাউজারে ঠিকানার পাশের চিহ্নে চাপ দিয়ে Location-এ Allow দিন।', 'Location is not allowed. Turn on Location on the phone, then tap the sign beside the web address and allow Location.'),
    off: t('GPS পাওয়া যায়নি। ফোনের Location চালু আছে কি না দেখুন।', 'GPS did not work. Check that Location is on.'),
    slow: t('GPS সময়মতো সাড়া দেয়নি। খোলা আকাশের নিচে আবার চাপুন।', 'GPS did not answer in time. Try again under the open sky.'),
    open: t('লোকেশনের প্রশ্নের উত্তর পাওয়া যায়নি। আবার চেপে Allow দিন।', 'The location question was not answered. Press again and choose Allow.'),
    rough: t('GPS শুধু আনুমানিক এলাকা জানাতে পারছে, সঠিক জায়গা নয়। Location-এ Precise চালু করুন।', 'GPS can only tell the rough area, not the exact place. Turn on Precise location.'),
  })[w]
}
export function UnionSelect({ value, onChange, id = 'union' }: { value: string; onChange: (id: string) => void; id?: string }) {
  const { lang, t } = useLang()
  return (
    <select id={id} aria-label={t('ইউনিয়ন', 'Union')} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t('ইউনিয়ন বেছে নিন', 'Choose your union')}</option>
      {[...new Set(UNIONS.map((u) => u.upazila))].map((z) => (
        <optgroup key={z} label={lang === 'bn' ? UNIONS.find((u) => u.upazila === z)!.upazila_bn : z}>
          {UNIONS.filter((u) => u.upazila === z).map((u) => <option key={u.id} value={u.id}>{lang === 'bn' ? u.bn : u.en}</option>)}
        </optgroup>
      ))}
    </select>
  )
}
/** GPS with one press, or a union from the list when GPS fails. */
export function PlaceInput({ spot, setSpot, union, setUnion }: { spot: Spot | null; setSpot: (s: Spot | null) => void; union: string; setUnion: (u: string) => void }) {
  const { t, n, lang } = useLang(), [state, set] = useState<'' | 'busy' | 'outside' | NoGps>(''), words = useGpsWords()
  const u = spot && unionAt(spot), rough = !!spot && spot.radius_m > ROUGH_M
  return (
    <div className="space-y-3">
      {spot ? (<>
        <div className="flex items-center gap-3 rounded border-[1.5px] border-leaf bg-pale px-3 py-2">
          <Icon name="pin" className="text-leafdark" />
          <p className="flex-1 font-semibold">{u ? (lang === 'bn' ? u.bn : u.en) : t('জায়গা পাওয়া গেছে', 'Location found')}<span className="tnum block text-[15px] font-normal text-soft">{t(`প্রায় ${n(spot.radius_m)} মিটারের মধ্যে`, `Within about ${spot.radius_m} m`)}</span></p>
          <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => setSpot(null)}>{t('বদলান', 'Change')}</button>
        </div>
        {rough && <><Note>{t('এটি আনুমানিক জায়গা। Location-এ Precise চালু করুন, অথবা নিজের ইউনিয়ন বেছে নিন।', 'This is a rough place. Turn on Precise location, or choose your own union.')}</Note><UnionSelect value={union} onChange={(x) => { setUnion(x); if (x) setSpot(null) }} /></>}
      </>
      ) : (
        <>
          <button type="button" className="btn w-full" disabled={state === 'busy'} onClick={async () => {
            set('busy')
            try { const s = await askGps(); if (!inServiceArea(s)) set('outside'); else { setSpot(s); set('') } } catch (e) { set(whyNot(e)) }
          }}><Icon name="pin" />{state === 'busy' ? t('জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('আমি যেখানে আছি', 'Use where I am now')}</button>
          {state && state !== 'busy' && state !== 'outside' && <Note>{words(state)} {t('অথবা নিচে ইউনিয়ন বেছে নিন।', 'Or choose your union below.')}</Note>}
          {state === 'outside' && <Note>{t('আপনি ফেনীর বাইরে আছেন। ResQNet এখন শুধু ফেনীতে কাজ করে। বিপদে থাকলে 999 নম্বরে ফোন করুন।', 'You are outside Feni. ResQNet works only in Feni for now. If you are in danger, call 999.')}</Note>}
          <UnionSelect value={union} onChange={setUnion} />
        </>
      )}
    </div>
  )
}
