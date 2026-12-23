'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { Water } from '@/core/types'
import { useLang } from '@/lib/lang'
import { mark, myHome, writeReport, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { Note, Shell, WaterGauge } from '@/ui/kit'

export default function Check() {
  const { t, n } = useLang(), [mode, ready] = useMode(), [home, setHome] = useState<MyHome | null | undefined>(), [water, setWater] = useState<Water>(null), [step, setStep] = useState<'' | 'water'>(''), [done, setDone] = useState<'' | 'safe' | 'help' | 'water' | 'later'>(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  async function say(answer: 'safe' | 'help' | 'water') {
    if (!home) return
    setBusy(true); setErr('')
    try {
      const res = await fetch('/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ code: home.code, token: home.token, answer, water_level: water }) })
      const j = await res.json()
      if (j.ok) setDone(answer); else setErr(t(j.error.bn, j.error.en))
    } catch {
      if (answer === 'help') { const o = await writeReport({ household_code: home.code, people: home.people, water_level: water, danger: 'trapped' }, mode); await mark(o.id, {}); setDone('later') }
      else setErr(t('ইন্টারনেট নেই। সংযোগ এলে আবার চাপুন।', 'No internet. Press again when you are connected.'))
    } finally { setBusy(false) }
  }
  return (
    <Shell>
      {mode === 'drill' && <><div className="tape" /><p className="bg-pale px-3 py-2 font-bold">{t('মহড়া', 'Drill')}</p></>}
      <h1 className="mt-2 text-[40px] font-extrabold text-deep">{t('আপনি কি নিরাপদ?', 'Are you safe?')}</h1>
      {home === null && <div className="mt-5 border-y border-line py-6"><p className="text-[18px]">{t('এই ফোনে কোনো পরিবারের আইডি নেই।', 'There is no household ID on this phone.')}</p><Link href={`/register${mode === 'drill' ? '?mode=drill' : ''}`} className="btn btn-main mt-4">{t('পরিবার নিবন্ধন করুন', 'Register your home')}</Link></div>}
      {home && done && (
        <div className="rise mt-5 space-y-5">
          <Note tone="good">{done === 'safe' ? t('ধন্যবাদ। কন্ট্রোল রুম জানে আপনারা নিরাপদ।', 'Thank you. The control room knows you are safe.') : done === 'water' ? t('ধন্যবাদ। পানির খবর পৌঁছেছে।', 'Thank you. The water level was received.') : done === 'help' ? t('আপনার SOS কন্ট্রোল রুম পেয়েছে।', 'The control room has received your SOS.') : t('ইন্টারনেট নেই। SOS এই ফোনে জমা আছে। এখনই SMS পাঠান।', 'No internet. The SOS is saved on this phone. Send the SMS now.')}</Note>
          {done === 'later' && <Link className="btn btn-sos w-full" href="/">{t('SMS দিয়ে পাঠান', 'Send by SMS')}</Link>}
          <button className="btn" onClick={() => { setDone(''); setStep('') }}>{t('অবস্থা বদলেছে', 'Things have changed')}</button>
        </div>
      )}
      {home && !done && (
        <div className="mt-2">
          <p className="mb-5 text-[18px] text-soft">{home.name} · <span className="tnum">{home.code}</span> · {t(`${n(home.people)} জন`, `${home.people} people`)}</p>
          {step === '' ? (
            <div className="grid gap-4">
              <button className="btn btn-main min-h-[96px] text-[26px] font-extrabold" disabled={busy} onClick={() => say('safe')}><Icon name="check" size={34} />{t('হ্যাঁ, আমরা নিরাপদ', 'Yes, we are safe')}</button>
              <button className="btn min-h-[76px] text-[20px]" onClick={() => setStep('water')}><Icon name="drop" size={28} />{t('পানি বাড়ছে, কতটা বলি', 'Water is rising, let me show')}</button>
              <button className="btn btn-sos min-h-[96px] text-[26px] font-extrabold" disabled={busy} onClick={() => say('help')}><Icon name="alert" size={34} />{t('না, সাহায্য লাগবে', 'No, we need help')}</button>
            </div>
          ) : (
            <><WaterGauge value={water} onChange={setWater} /><div className="mt-5 grid gap-3 sm:grid-cols-2"><button className="btn btn-main" disabled={busy || water == null} onClick={() => say('water')}>{t('শুধু পানির খবর দিন', 'Report the water only')}</button><button className="btn btn-sos" disabled={busy} onClick={() => say('help')}>{t('সাহায্যও লাগবে', 'We also need help')}</button></div></>
          )}
          {err && <div className="mt-4"><Note tone="bad">{err}</Note></div>}
        </div>
      )}
    </Shell>
  )
}
