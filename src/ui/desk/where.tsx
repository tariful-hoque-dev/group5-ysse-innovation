'use client'
import { useState } from 'react'
import { PART_NAMES } from '@/core/address'
import { useAddress } from '@/lib/address'
import { wayTo } from '@/lib/here'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'

/** Where a case is: the address that came with it, and the exact point. The road is looked up only when somebody opens the details. */
export function Where({ i, open = false }: { i: { lat: number | null; lng: number | null; place_text: string | null; loc_source: string }; open?: boolean }) {
  const { t } = useLang()
  if (i.lat == null || i.lng == null) return i.place_text ? <p className="text-[15px]">{t('ঠিকানা', 'Address')}: <b>{i.place_text}</b></p> : null
  const p = { lat: i.lat, lng: i.lng }, exact = i.loc_source !== 'union'
  return (
    <div className="rounded border border-line px-3 py-2 text-[15px]">
      {i.place_text && <p className="flex gap-2"><Icon name="pin" size={19} className="mt-0.5 text-deep" /><span className="min-w-0 flex-1 break-words"><span className="text-soft">{t('ঠিকানা', 'Address')}: </span><b>{i.place_text}</b></span></p>}
      <p className="flex flex-wrap items-center gap-x-3"><span className="tnum select-all">{p.lat.toFixed(5)}, {p.lng.toFixed(5)}</span><a className="inline-flex min-h-11 items-center font-semibold text-deep underline" href={wayTo(p)} target="_blank" rel="noreferrer">Google Maps</a></p>
      {exact && <Parts p={p} open={open} />}
    </div>
  )
}
function Parts({ p, open }: { p: { lat: number; lng: number }; open: boolean }) {
  const { t } = useLang(), [seen, setSeen] = useState(open)
  return <details className="border-t border-line" open={open} onToggle={(e) => { if (e.currentTarget.open) setSeen(true) }}><summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t('পুরো ঠিকানা', 'Full address')}</summary>{seen && <Rows p={p} />}</details>
}
function Rows({ p }: { p: { lat: number; lng: number } }) {
  const { t, n } = useLang(), { parts, state, again } = useAddress(p)
  if (!parts) return null
  return <><dl className="grid grid-cols-2 gap-x-4 pb-1">{PART_NAMES.map(([k, bn, en]) => <div key={k} className="min-w-0 py-1"><dt className="text-[14px] text-soft">{t(bn, en)}</dt><dd className={parts[k] ? 'font-semibold break-words' : 'text-soft'}>{parts[k] ? n(parts[k]!) : state === 'busy' ? '…' : t('ম্যাপে নেই', 'Not on the map')}</dd></div>)}</dl>
    <p className="pb-1 text-[14px] text-soft">{state === 'none' ? <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={again}>{t('রাস্তার নাম আসেনি। আবার চেষ্টা করুন', 'No road name came. Try again')}</button> : t('রাস্তা ও বাড়ি © OpenStreetMap', 'Road and house © OpenStreetMap')}</p></>
}
