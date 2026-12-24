'use client'
import { useEffect, useState } from 'react'
import { FORECAST_AT, type Forecast } from '@/core/forecast'
import { useAgo, useLang } from '@/lib/lang'
import { kvGet, kvSet } from '@/lib/store'
import { Icon } from './icons'

const WORD = { none: { bn: 'বৃষ্টি নেই বললেই চলে', en: 'Almost no rain' }, some: { bn: 'হালকা থেকে মাঝারি বৃষ্টি', en: 'Light to moderate rain' }, heavy: { bn: 'ভারী বৃষ্টি হতে পারে', en: 'Heavy rain is possible' }, very_heavy: { bn: 'অতি ভারী বৃষ্টি হতে পারে', en: 'Very heavy rain is possible' } }
/** Rain and river flow from outside. A forecast by a computer model, and the card says so. */
export function ForecastCard({ className = 'card p-4' }: { className?: string }) {
  const { t, n, say, lang } = useLang(), ago = useAgo(), [f, set] = useState<Forecast | null | undefined>()
  useEffect(() => { void (async () => {
    const old = await kvGet<Forecast>('forecast')
    if (old && Date.now() - Date.parse(old.at) < 24 * 3600e3) set(old)
    try { const j = await (await fetch('/api/forecast', { signal: AbortSignal.timeout(20000) })).json(); if (!j.ok) throw 0; set(j.forecast); await kvSet('forecast', j.forecast).catch(() => {}) } catch { set((x) => x ?? null) }
  })() }, [])
  if (f === undefined) return null
  if (!f) return <div className={className}><p className="text-[15px] text-soft">{t('৫ দিনের পূর্বাভাস এখন আনা যাচ্ছে না।', 'The 5-day forecast cannot be fetched now.')}</p></div>
  return (
    <div className={className}>
      <p className="font-semibold">{t('আগামী ৫ দিনের পূর্বাভাস', 'Forecast for the next 5 days')}</p>
      <ul className="mt-2 space-y-2">{f.places.map((p) => { const at = FORECAST_AT.find((x) => x.id === p.id)!, bad = p.rain === 'heavy' || p.rain === 'very_heavy'; return (
        <li key={p.id} className="flex items-start gap-2.5"><Icon name="drop" size={20} className={`mt-0.5 ${bad ? 'text-sos' : 'text-tide'}`} /><span className="min-w-0 flex-1 text-[15px] leading-snug"><b>{lang === 'bn' ? at.bn : at.en}</b>: {say(WORD[p.rain])}{p.wettest != null && p.wettest >= 1 && <span className="tnum"> ({t(`দিনে সর্বোচ্চ ${n(Math.round(p.wettest))} মিমি`, `up to ${Math.round(p.wettest)} mm a day`)})</span>}{p.rising && <b className="block text-sosdark">{t('নদীর প্রবাহ বাড়তে পারে', 'The river flow may rise')}</b>}</span></li>) })}</ul>
      <p className="mt-2.5 text-[13.5px] text-soft">{t('কম্পিউটার মডেলের অনুমান, মাপা তথ্য নয়।', 'An estimate by a computer model, not a measurement.')} <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0) · {ago(f.at)}</p>
    </div>
  )
}
