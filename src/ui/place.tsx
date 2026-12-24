'use client'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { oneLine, PART_NAMES, type Parts } from '@/core/address'
import { distanceM, inBangladesh, PLACES, unionAt, unionById, UNIONS, WIDE } from '@/core/geo'
import type { LatLng } from '@/core/types'
import { useAddress } from '@/lib/address'
import { useArea } from '@/lib/area'
import { useLang } from '@/lib/lang'
import { useMode } from '@/lib/usemode'
import { askGps } from '@/lib/gps'
import { Icon } from './icons'
import { Note } from './kit'
import type { Pin } from './map'
import { OpenOutside } from './outside'
import { pickPin } from './pins'

const FeniMap = dynamic(() => import('./map'), { ssr: false, loading: () => <div className="h-full bg-[#dfe5ec]" /> })

export { askGps }
/** `by` says that the person has marked it on the map, so it is not called GPS. */
export type Spot = { lat: number; lng: number; radius_m: number; by?: 'map' }
/** How exact a mark on the map is taken to be. */
export const MARKED_M = 50
/** For people who try the Drill from outside Feni. */
const TRY_AT: Spot = { lat: 23.128, lng: 91.437, radius_m: 20 }
/** Why there is no place: refused, switched off, too slow, the question was left open, or so rough that it is no help. */
export type NoGps = 'denied' | 'off' | 'slow' | 'open' | 'rough'
export const whyNot = (e: unknown): NoGps => (e as { why?: NoGps } | null)?.why ?? 'off'
/** Above this many metres a place is shown as rough, and a union chosen by hand counts for more. */
export const ROUGH_M = 1000
/** The reason in plain words, with what to do about it. */
export function useGpsWords() {
  const { t } = useLang()
  return (w: NoGps) => ({
    denied: t('লোকেশনের অনুমতি নেই। ফোনের Location চালু করুন, আর ব্রাউজারে ঠিকানার পাশের চিহ্নে চাপ দিয়ে Location-এ Allow দিন।', 'Location is not allowed. Turn on Location on the phone, then tap the sign beside the web address and allow Location.'),
    off: t('GPS পাওয়া যায়নি। ফোনের Location চালু আছে কি না দেখুন।', 'GPS did not work. Check that Location is on.'),
    slow: t('GPS সময়মতো সাড়া দেয়নি। ফোনের Location আর Wi-Fi চালু করে, জানালার পাশে বা খোলা জায়গায় আবার চাপুন।', 'GPS did not answer in time. Turn on Location and Wi-Fi, then press again near a window or outside.'),
    open: t('লোকেশনের প্রশ্নের উত্তর পাওয়া যায়নি। আবার চেপে Allow দিন।', 'The location question was not answered. Press again and choose Allow.'),
    rough: t('GPS শুধু আনুমানিক এলাকা জানাতে পারছে, সঠিক জায়গা নয়। Location-এ Precise চালু করুন।', 'GPS can only tell the rough area, not the exact place. Turn on Precise location.'),
  })[w]
}
const DIVISIONS: [string, string, string][] = [['20', 'চট্টগ্রাম', 'Chattogram'], ['30', 'ঢাকা', 'Dhaka'], ['60', 'সিলেট', 'Sylhet'], ['45', 'ময়মনসিংহ', 'Mymensingh'], ['55', 'রংপুর', 'Rangpur'], ['50', 'রাজশাহী', 'Rajshahi'], ['40', 'খুলনা', 'Khulna'], ['10', 'বরিশাল', 'Barishal']]
/** Outside Feni an SOS is taken, but nobody there is connected to us yet. That has to be said before anyone waits for a boat. */
export function AwayNote({ name }: { name?: string }) {
  const { t } = useLang()
  return <Note tone="bad"><b>{t('আগে ৯৯৯ নম্বরে ফোন করুন।', 'Call 999 first.')}</b> {name ? t(`${name}য় ResQNet-এর কোনো উদ্ধারকারী দল এখনো নেই।`, `ResQNet has no rescue team in ${name} yet.`) : t('ফেনীর বাইরে ResQNet-এর কোনো উদ্ধারকারী দল এখনো নেই।', 'ResQNet has no rescue team outside Feni yet.')} {t('SOS কন্ট্রোল রুমে যাবে, কিন্তু দল আসবে এমন নিশ্চয়তা নেই।', 'The SOS goes to the control room, but there is no promise that a team will come.')} <a className="inline-flex min-h-11 items-center font-bold underline" href="tel:999">{t('৯৯৯-এ ফোন', 'Call 999')}</a></Note>
}
/** Unions of Feni first, then the other 63 districts by division. */
export function UnionSelect({ value, onChange, id = 'union' }: { value: string; onChange: (id: string) => void; id?: string }) {
  const { lang, t } = useLang()
  return (
    <select id={id} aria-label={t('ইউনিয়ন বা জেলা', 'Union or district')} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{t('ইউনিয়ন বা জেলা বেছে নিন', 'Choose your union or district')}</option>
      {[...new Set(UNIONS.map((u) => u.upazila))].map((z) => (
        <optgroup key={z} label={lang === 'bn' ? `ফেনী জেলা: ${UNIONS.find((u) => u.upazila === z)!.upazila_bn}` : `Feni district: ${z}`}>
          {UNIONS.filter((u) => u.upazila === z).map((u) => <option key={u.id} value={u.id}>{lang === 'bn' ? u.bn : u.en}</option>)}
        </optgroup>
      ))}
      {DIVISIONS.map(([id, bn, en]) => (
        <optgroup key={id} label={lang === 'bn' ? `${bn} বিভাগ` : `${en} division`}>
          {WIDE.filter((u) => u.wide === id).map((u) => <option key={u.id} value={u.id}>{lang === 'bn' ? u.bn : u.en}</option>)}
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
  if (u.wide) return null
  const rows: [string, string][] = [[t('জেলা', 'District'), t('ফেনী', 'Feni')], [t('উপজেলা', 'Upazila'), lang === 'bn' ? u.upazila_bn : u.upazila], [/municipality/.test(u.id) ? t('পৌরসভা', 'Municipality') : t('ইউনিয়ন', 'Union'), lang === 'bn' ? u.bn : u.en]]
  const name = near && (lang === 'bn' ? near.p.bn || near.p.en : near.p.en || near.p.bn), far = near && Math.max(50, Math.round(near.m / 50) * 50)
  return (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-2 text-[15px]">
      {rows.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[14px] text-soft">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}
      {near && <div className="col-span-3 border-t border-line pt-2"><dt className="text-[14px] text-soft">{t('সবচেয়ে কাছের চেনা জায়গা', 'Nearest known place')}</dt><dd>{name}{KIND[near.p.kind] && ` (${say(KIND[near.p.kind])})`}, <span className="tnum">{t(`প্রায় ${n(far!)} মিটার দূরে`, `about ${far} m away`)}</span></dd></div>}
    </dl>
  )
}
/** The whole address of a point. The road and the house come from OpenStreetMap, the rest from our own map. What nobody knows is said, never guessed. */
function AddressCard({ spot, parts, state, again }: { spot: LatLng; parts: Parts; state: string; again: () => void }) {
  const { t, n } = useLang(), near = nearbyPlace(spot), { lang, say } = useLang(), name = near && (lang === 'bn' ? near.p.bn || near.p.en : near.p.en || near.p.bn), far = near && Math.max(50, Math.round(near.m / 50) * 50)
  return (
    <div className="rounded border border-line" aria-live="polite">
      <p className="flex min-h-11 items-center gap-2 border-b border-line px-3 text-[15px]"><b className="flex-1">{t('জায়গার ঠিকানা', 'Address of this place')}</b>{state === 'busy' ? <span className="text-soft">{t('রাস্তা খোঁজা হচ্ছে…', 'Finding the road…')}</span> : state === 'none' ? <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={again}>{t('আবার চেষ্টা', 'Try again')}</button> : null}</p>
      <dl className="grid grid-cols-2 gap-x-4 px-3 py-1 text-[15px] sm:grid-cols-3">
        {PART_NAMES.map(([k, bn, en]) => <div key={k} className="min-w-0 py-1.5"><dt className="text-[14px] text-soft">{t(bn, en)}</dt><dd className={parts[k] ? 'font-semibold break-words' : 'text-soft'}>{parts[k] ? n(parts[k]!) : state === 'busy' ? '…' : t('ম্যাপে নেই', 'Not on the map')}</dd></div>)}
        <div className="min-w-0 py-1.5"><dt className="text-[14px] text-soft">{t('অক্ষাংশ', 'Latitude')}</dt><dd className="tnum font-semibold select-all">{spot.lat.toFixed(5)}</dd></div>
        <div className="min-w-0 py-1.5"><dt className="text-[14px] text-soft">{t('দ্রাঘিমাংশ', 'Longitude')}</dt><dd className="tnum font-semibold select-all">{spot.lng.toFixed(5)}</dd></div>
        {near && <div className="col-span-full border-t border-line py-2"><dt className="text-[14px] text-soft">{t('সবচেয়ে কাছের চেনা জায়গা', 'Nearest known place')}</dt><dd>{name}{KIND[near.p.kind] && ` (${say(KIND[near.p.kind])})`}, <span className="tnum">{t(`প্রায় ${n(far!)} মিটার দূরে`, `about ${far} m away`)}</span></dd></div>}
      </dl>
      <p className="border-t border-line px-3 py-2 text-[14px] text-soft">{state === 'none' ? t('রাস্তার নাম এখন আনা যায়নি। জায়গা ঠিক আছে, এভাবেই পাঠানো যাবে।', 'The road name could not be fetched now. The place itself is fine and can be sent.') : t('রাস্তা ও বাড়ির তথ্য © OpenStreetMap থেকে।', 'Road and house details © OpenStreetMap.')}</p>
    </div>
  )
}
/** Below this zoom a finger covers hundreds of metres, so a tap there brings the map closer and does not count as the place yet. */
const CLOSE = 15
/** The map from above, to put the mark on the right place: tap, or drag it. It counts only after "this is the place". */
function PickMap({ from, zoom, onDone, onClose }: { from: LatLng | null; zoom: number; onDone: (p: LatLng) => void; onClose: () => void }) {
  const { t } = useLang(), [p, setP] = useState<LatLng | null>(from), [street, setStreet] = useState(true), [focus, setFocus] = useState<{ at: LatLng; zoom: number } | null>(from && { at: from, zoom }), where = useArea(p), [fine, setFine] = useState(!!from && zoom >= CLOSE)
  const put = useCallback((q: LatLng, z: number) => { setP(q); setFine(z >= CLOSE); if (z < CLOSE && inBangladesh(q)) setFocus({ at: q, zoom: z < 9 ? 12 : 16 }) }, [])
  const inside = !!p && !where.out, pins = useMemo<Pin[]>(() => (p ? [{ id: 'pick', kind: 'me', lat: p.lat, lng: p.lng, html: pickPin(true), label: t('আপনার বাছাই করা জায়গা', 'The place you chose'), selected: true, onDrag: put }] : []), [p, t, put])
  return (
    <div className="space-y-2.5">
      <p className="text-[15px] text-soft">{t('ম্যাপ বড় করে নিজের জায়গায় চাপ দিন। চিহ্নটি আঙুল দিয়ে সরানো যায়।', 'Zoom in and tap your place. The mark can be dragged.')}</p>
      <div className="relative h-[min(56vh,380px)] overflow-hidden rounded border border-deep">
        <FeniMap pins={pins} focus={focus?.at} near={focus?.zoom} country={!from} free street={street} onPick={put} className="h-full" />
        <div className="absolute top-2.5 right-2.5 z-[500]"><button type="button" className="btn btn-small shadow-1" aria-pressed={street} onClick={() => setStreet(!street)}><Icon name="layers" size={18} />{street ? t('সহজ ম্যাপ', 'Simple map') : t('রাস্তার ম্যাপ', 'Street map')}</button></div>
      </div>
      {p && !inside && <Note tone="bad">{t('এই জায়গা বাংলাদেশের বাইরে। বাংলাদেশের ভেতরে চাপ দিন।', 'This place is outside Bangladesh. Tap inside Bangladesh.')}</Note>}
      {inside && !fine && <Note>{t('ম্যাপ কাছে আনা হয়েছে। এখন রাস্তা দেখে ঠিক জায়গায় আবার চাপ দিন।', 'The map has moved closer. Now look at the roads and tap the exact place again.')}</Note>}
      <div className="flex gap-2.5"><button type="button" className="btn btn-main flex-1" disabled={!inside || !fine} onClick={() => p && onDone(p)}><Icon name="check" size={20} />{t('এই জায়গা ঠিক আছে', 'This is the place')}</button><button type="button" className="btn" onClick={onClose}>{t('থাক', 'Cancel')}</button></div>
    </div>
  )
}
/**
 * Where a person is: GPS with one press, a point on the map, or a union or district from the list. Everywhere in Bangladesh. None of them blocks the others.
 * After that the place is shown on a map with its address, and both can be corrected.
 */
export function PlaceInput({ spot, setSpot, union, setUnion, address, setAddress }: { spot: Spot | null; setSpot: (s: Spot | null) => void; union: string; setUnion: (u: string) => void; address: string; setAddress: (a: string) => void }) {
  const { t, n, lang } = useLang(), [state, set] = useState<'' | 'busy' | 'outside' | NoGps>(''), words = useGpsWords(), [mode] = useMode(), [open, setOpen] = useState(false), id = useId(), where = useArea(spot)
  const u = spot && unionAt(spot), rough = !!spot && spot.radius_m > ROUGH_M, exact = rough ? null : spot, found = useAddress(exact), chosen = unionById(union)
  // Outside Feni the name of the district comes from our own borders when OpenStreetMap does not answer.
  const look = { ...found, parts: found.parts && { ...found.parts, district: found.parts.district ?? (where.area?.wide ? (lang === 'bn' ? where.area.upazila_bn : where.area.upazila) : null) } }
  // The line for the control room follows the point. What somebody has typed over it stays, until the point itself changes.
  const auto = useRef(''), line = exact && look.parts && look.state !== 'busy' ? oneLine(look.parts, lang) : ''
  useEffect(() => { if (line && (!address || address === auto.current)) { auto.current = line; setAddress(line) } }, [line]) // eslint-disable-line react-hooks/exhaustive-deps
  const take = (s: Spot | null) => { auto.current = ''; setAddress(''); setSpot(s); setOpen(false); set('') }
  const shown = exact, pins = useMemo<Pin[]>(() => (shown ? [{ id: 'me', kind: 'me', lat: shown.lat, lng: shown.lng, html: pickPin(false), label: t('আপনার জায়গা', 'Your place'), radius: shown.radius_m, tone: '#1f6fd1', selected: true }] : []), [shown?.lat, shown?.lng, shown?.radius_m, t]) // eslint-disable-line react-hooks/exhaustive-deps
  const focus = useMemo(() => (shown ? { lat: shown.lat, lng: shown.lng } : null), [shown?.lat, shown?.lng]) // eslint-disable-line react-hooks/exhaustive-deps
  const preview = shown && look.parts && <>
    <div className="h-[240px] overflow-hidden rounded border border-line"><FeniMap pins={pins} focus={focus} near={16} street calm free onPick={() => setOpen(true)} className="h-full" /></div>
    <AddressCard spot={shown} parts={look.parts} state={look.state} again={look.again} />
  </>
  if (open) return <PickMap from={exact ?? (chosen ? { lat: chosen.lat, lng: chosen.lng } : null)} zoom={exact ? 16 : chosen?.wide ? 10 : chosen ? 13 : 9} onClose={() => setOpen(false)} onDone={(p) => { take({ ...p, radius_m: MARKED_M, by: 'map' }); setUnion('') }} />
  return (
    <div className="space-y-3">
      {spot ? (<>
        <div className="flex items-center gap-3 rounded border-[1.5px] border-leaf bg-pale px-3 py-2">
          <Icon name="pin" className="text-leafdark" />
          <p className="flex-1 font-semibold">{rough && u ? (lang === 'bn' ? u.bn : u.en) : spot.by === 'map' ? t('ম্যাপে বাছাই করা জায়গা', 'The place you chose on the map') : t('আপনার জায়গা পাওয়া গেছে', 'Your location is found')}<span className="tnum block text-[15px] font-normal text-soft">{t(`প্রায় ${n(spot.radius_m)} মিটারের মধ্যে`, `Within about ${spot.radius_m} m`)}</span></p>
          <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => take(null)}>{t('বদলান', 'Change')}</button>
        </div>
        {where.out ? <Note tone="bad">{t('এই জায়গা বাংলাদেশের বাইরে মনে হচ্ছে। ভুল হলে ম্যাপে ঠিক জায়গা দেখান।', 'This place seems to be outside Bangladesh. If that is wrong, show the right place on the map.')}</Note> : where.away && <AwayNote name={where.area ? (lang === 'bn' ? where.area.bn : where.area.en) : undefined} />}
        {mode === 'drill' && where.away && <button type="button" className="btn btn-tonal w-full" onClick={() => take(TRY_AT)}>{t('পুরো উদ্ধার দেখতে ফুলগাজীর একটি জায়গা ধরুন', 'To see a whole rescue, use a place in Fulgazi')}</button>}
        {!rough && <>{preview}
          <button type="button" className="btn w-full" onClick={() => setOpen(true)}><Icon name="edit" size={20} />{t('জায়গা ঠিক নেই, ম্যাপে সরান', 'Not right? Move it on the map')}</button>
          <div><label className="label" htmlFor={id}>{t('ঠিকানা (ভুল হলে ঠিক করে লিখুন)', 'Address (correct it if it is wrong)')}</label><textarea id={id} className="field" rows={2} maxLength={160} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('যেমন: স্কুল রোড, মসজিদের পাশে', 'For example: School Road, beside the mosque')} /></div>
        </>}
        {rough && <><Note>{t('এটি আনুমানিক জায়গা। Location-এ Precise চালু করুন, ম্যাপে জায়গা দেখান, অথবা ইউনিয়ন বেছে নিন।', 'This is a rough place. Turn on Precise location, mark the place on the map, or choose your union.')}</Note><button type="button" className="btn w-full" onClick={() => { if (u) setUnion(u.id); setOpen(true) }}><Icon name="map" />{t('ম্যাপে দেখান', 'Show it on the map')}</button><UnionSelect value={union} onChange={(x) => { setUnion(x); if (x) take(null) }} /></>}
      </>
      ) : (
        <>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button type="button" className="btn w-full" disabled={state === 'busy'} onClick={async () => {
              set('busy')
              try { const s = await askGps(); if (!inBangladesh(s)) set('outside'); else take(s) } catch (e) { set(whyNot(e)) }
            }}><Icon name="gps" />{state === 'busy' ? t('জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('আমি যেখানে আছি', 'Use where I am now')}</button>
            <button type="button" className="btn w-full" onClick={() => setOpen(true)}><Icon name="map" />{t('ম্যাপে জায়গা বাছুন', 'Choose on the map')}</button>
          </div>
          {state && state !== 'busy' && state !== 'outside' && <Note>{words(state)} {t('অথবা ম্যাপে বা নিচের তালিকায় জায়গা বেছে নিন।', 'Or choose the place on the map or in the list below.')}</Note>}
          {state && state !== 'busy' && state !== 'outside' && <OpenOutside />}
          {state === 'outside' && <Note>{t('GPS বলছে আপনি বাংলাদেশের বাইরে। ResQNet শুধু বাংলাদেশের জন্য। ভুল হলে ম্যাপে বা তালিকায় জায়গা বেছে নিন।', 'GPS says you are outside Bangladesh. ResQNet is only for Bangladesh. If that is wrong, choose the place on the map or in the list.')}</Note>}
          {mode === 'drill' && state && state !== 'busy' && <button type="button" className="btn btn-tonal w-full" onClick={() => take(TRY_AT)}>{t('মহড়ার জন্য ফুলগাজীর একটি জায়গা ধরুন', 'For the Drill, use a place in Fulgazi')}</button>}
          <UnionSelect value={union} onChange={setUnion} />
          {chosen?.wide ? <>
            <AwayNote name={lang === 'bn' ? chosen.bn : chosen.en} />
            <div><label className="label" htmlFor={id}>{t('গ্রাম, থানা আর চেনা জায়গার নাম লিখুন', 'Write your village, thana and a known place')}</label><textarea id={id} className="field" rows={2} maxLength={160} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={t('যেমন: তাহিরপুর থানা, বড়দল গ্রাম, স্কুলের পাশে', 'For example: Tahirpur thana, Bordol village, beside the school')} /><p className="mt-1 text-[14.5px] text-soft">{t('শুধু জেলার নামে কাউকে খুঁজে পাওয়া যায় না।', 'Nobody can be found with only the name of a district.')}</p></div>
          </> : union && <div className="px-1"><Address union={union} /></div>}
        </>
      )}
    </div>
  )
}
