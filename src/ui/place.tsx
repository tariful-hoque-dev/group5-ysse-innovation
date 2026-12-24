'use client'
import { useState } from 'react'
import { distanceM, inServiceArea, PLACES, unionAt, unionById, UNIONS } from '@/core/geo'
import type { LatLng } from '@/core/types'
import { useLang } from '@/lib/lang'
import { useMode } from '@/lib/usemode'
import { Icon } from './icons'
import { Note } from './kit'

export type Spot = { lat: number; lng: number; radius_m: number }
/** For people who try the Drill from outside Feni. */
const TRY_AT: Spot = { lat: 23.128, lng: 91.437, radius_m: 20 }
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
const KIND: Record<string, { bn: string; en: string }> = { mosque: { bn: 'মসজিদ', en: 'Mosque' }, school: { bn: 'স্কুল', en: 'School' }, college: { bn: 'কলেজ', en: 'College' }, hospital: { bn: 'হাসপাতাল', en: 'Hospital' }, clinic: { bn: 'ক্লিনিক', en: 'Clinic' }, temple: { bn: 'মন্দির', en: 'Temple' }, police: { bn: 'থানা', en: 'Police' }, fire_station: { bn: 'ফায়ার স্টেশন', en: 'Fire station' } }
/** The nearest place with a name, so people can see that the phone found the right spot. */
export function nearbyPlace(p: LatLng, within = 3000) {
  let best: { p: (typeof PLACES)[number]; m: number } | null = null
  for (const x of PLACES) { if (x.kind === 'place' || !(x.bn || x.en)) continue; const m = distanceM(p, x); if (m <= within && (!best || m < best.m)) best = { p: x, m } }
  return best
}
/** District, upazila and union of a point, read from our own map, so it works with no internet. */
export function Address({ at, union }: { at?: LatLng | null; union?: string }) {
  const { t, n, lang, say } = useLang(), u = (at && unionAt(at)) || unionById(union), near = at ? nearbyPlace(at) : null
  if (!u) return null
  const rows: [string, string][] = [[t('জেলা', 'District'), t('ফেনী', 'Feni')], [t('উপজেলা', 'Upazila'), lang === 'bn' ? u.upazila_bn : u.upazila], [/municipality/.test(u.id) ? t('পৌরসভা', 'Municipality') : t('ইউনিয়ন', 'Union'), lang === 'bn' ? u.bn : u.en]]
  const name = near && (lang === 'bn' ? near.p.bn || near.p.en : near.p.en || near.p.bn), far = near && Math.max(50, Math.round(near.m / 50) * 50)
  return (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-[15px]">
      {rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[14px] text-soft">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}
      {near && <div className="col-span-3 border-t border-line pt-2"><dt className="text-[14px] text-soft">{t('সবচেয়ে কাছের চেনা জায়গা', 'Nearest known place')}</dt><dd>{name}{KIND[near.p.kind] && ` (${say(KIND[near.p.kind])})`}, <span className="tnum">{t(`প্রায় ${n(far!)} মিটার দূরে`, `about ${far} m away`)}</span></dd></div>}
    </dl>
  )
}
/** GPS with one press, or a union from the list when GPS fails. */
export function PlaceInput({ spot, setSpot, union, setUnion }: { spot: Spot | null; setSpot: (s: Spot | null) => void; union: string; setUnion: (u: string) => void }) {
  const { t, n, lang } = useLang(), [state, set] = useState<'' | 'busy' | 'outside' | NoGps>(''), words = useGpsWords(), [mode] = useMode()
  const u = spot && unionAt(spot), rough = !!spot && spot.radius_m > ROUGH_M
  return (
    <div className="space-y-3">
      {spot ? (<>
        <div className="flex items-center gap-3 rounded border-[1.5px] border-leaf bg-pale px-3 py-2">
          <Icon name="pin" className="text-leafdark" />
          <p className="flex-1 font-semibold">{rough && u ? (lang === 'bn' ? u.bn : u.en) : t('আপনার জায়গা পাওয়া গেছে', 'Your location is found')}<span className="tnum block text-[15px] font-normal text-soft">{t(`প্রায় ${n(spot.radius_m)} মিটারের মধ্যে`, `Within about ${spot.radius_m} m`)}</span></p>
          <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => setSpot(null)}>{t('বদলান', 'Change')}</button>
        </div>
        {!rough && <div className="px-1"><Address at={spot} /></div>}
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
          {mode === 'drill' && state && state !== 'busy' && <button type="button" className="btn btn-tonal w-full" onClick={() => { setSpot(TRY_AT); set('') }}>{t('মহড়ার জন্য ফুলগাজীর একটি জায়গা ধরুন', 'For the Drill, use a place in Fulgazi')}</button>}
          <UnionSelect value={union} onChange={setUnion} />
          {union && <div className="px-1"><Address union={union} /></div>}
        </>
      )}
    </div>
  )
}
