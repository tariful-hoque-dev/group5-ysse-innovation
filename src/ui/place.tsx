'use client'
import { useState } from 'react'
import { inServiceArea, UNIONS, unionAt } from '@/core/geo'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'
import { Note } from './kit'

export type Spot = { lat: number; lng: number; radius_m: number }
export const askGps = (ms = 12000) => new Promise<Spot>((ok, no) => {
  if (!navigator.geolocation) return no(new Error('none'))
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude, radius_m: Math.round(p.coords.accuracy) }), no, { enableHighAccuracy: true, timeout: ms, maximumAge: 60000 })
})
export function UnionSelect({ value, onChange, id = 'union' }: { value: string; onChange: (id: string) => void; id?: string }) {
  const { lang, t } = useLang()
  return (
    <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)}>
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
  const { t, n, lang } = useLang(), [state, set] = useState<'' | 'busy' | 'fail' | 'outside'>('')
  const u = spot && unionAt(spot)
  return (
    <div className="space-y-3">
      {spot ? (
        <div className="flex items-center gap-3 rounded border-[1.5px] border-leaf bg-pale px-3 py-2">
          <Icon name="pin" className="text-leafdark" />
          <p className="flex-1 font-semibold">{u ? (lang === 'bn' ? u.bn : u.en) : t('জায়গা পাওয়া গেছে', 'Location found')}<span className="tnum block text-[15px] font-normal text-soft">{t(`প্রায় ${n(spot.radius_m)} মিটারের মধ্যে`, `Within about ${spot.radius_m} m`)}</span></p>
          <button type="button" className="min-h-11 px-2 font-semibold underline" onClick={() => setSpot(null)}>{t('বদলান', 'Change')}</button>
        </div>
      ) : (
        <>
          <button type="button" className="btn w-full" disabled={state === 'busy'} onClick={async () => {
            set('busy')
            try { const s = await askGps(); if (!inServiceArea(s)) set('outside'); else { setSpot(s); set('') } } catch { set('fail') }
          }}><Icon name="pin" />{state === 'busy' ? t('জায়গা খোঁজা হচ্ছে…', 'Finding you…') : t('আমি যেখানে আছি', 'Use where I am now')}</button>
          {state === 'fail' && <Note>{t('GPS পাওয়া যায়নি। নিচে ইউনিয়ন বেছে নিন।', 'GPS did not work. Choose your union below.')}</Note>}
          {state === 'outside' && <Note>{t('আপনি ফেনীর বাইরে আছেন। ResQNet এখন শুধু ফেনীতে কাজ করে। বিপদে থাকলে 999 নম্বরে ফোন করুন।', 'You are outside Feni. ResQNet works only in Feni for now. If you are in danger, call 999.')}</Note>}
          <UnionSelect value={union} onChange={setUnion} />
        </>
      )}
    </div>
  )
}
