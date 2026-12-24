'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import type { Water } from '@/core/types'
import { useLang } from '@/lib/lang'
import { addNotice } from '@/lib/citizen'
import { kvSet, myHome, sendNow, writeReport, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import { Icon } from '@/ui/icons'
import { Bones, DrillBar, Empty, Note, Shell, WaterGauge } from '@/ui/kit'

export default function Check() {
  const { t, n } = useLang(), go = useRouter(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : '', [home, setHome] = useState<MyHome | null | undefined>(), [water, setWater] = useState<Water>(null), [step, setStep] = useState<'' | 'water'>(''), [done, setDone] = useState<'' | 'safe' | 'water'>(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { go.prefetch('/my') }, [go])
  useEffect(() => { if (ready) void myHome(mode).then((h) => setHome(h ?? null)) }, [mode, ready])
  async function say(answer: 'safe' | 'help' | 'water') {
    if (!home) return
    if (busy) return
    setBusy(true); setErr('')
    // A call for help is an ordinary SOS: it is kept on this phone, goes with or without internet, and has its own status page.
    if (answer === 'help') {
      const at = new Date().toISOString(), o = await writeReport({ household_code: home.code, people: home.people, phone: home.phone ?? null, water_level: water, danger: 'trapped' }, mode)
      void sendNow(); void kvSet(`last:${mode}`, { answer, at }).catch(() => {})
      void fetch('/api/checkin', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: home.code, token: home.token, answer, water_level: water, report_id: o.id }) }).catch(() => {})
      go.push(`/my#${o.id}`)
      return
    }
    try {
      const res = await fetch('/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000), body: JSON.stringify({ code: home.code, token: home.token, answer, water_level: water }) })
      const j = await res.json()
      if (j.ok) { setDone(answer); const at = new Date().toISOString(); await kvSet(`last:${mode}`, { answer, at }).catch(() => {}); void addNotice({ id: `said:${at}`, kind: 'family', at, href: '/family', mode, bn: answer === 'safe' ? 'আপনি জানিয়েছেন: পরিবার নিরাপদ' : 'আপনি পানির খবর দিয়েছেন', en: answer === 'safe' ? 'You reported: the family is safe' : 'You reported the water level', subBn: home.code, subEn: home.code }) } else setErr(t(j.error.bn, j.error.en))
    } catch {
      setErr(t('ইন্টারনেট নেই। সংযোগ এলে আবার চাপুন।', 'No internet. Press again when you are connected.'))
    } finally { setBusy(false) }
  }
  return (
    <Shell title={t('আপনি কি নিরাপদ?', 'Are you safe?')} back={`/family${q}`}>
      {mode === 'drill' && <DrillBar text={t('মহড়া', 'Drill')} />}
      {home === undefined && <Bones rows={2} />}
      {home === null && <Empty icon="family" title={t('এই ফোনে কোনো পরিবারের আইডি নেই', 'There is no household ID on this phone')} text={t('আগে নিবন্ধন করুন। এখন বিপদে থাকলে SOS পাঠান, তাতে আইডি লাগে না।', 'Register first. If you are in danger now, send an SOS; no ID is needed.')}><Link href={`/register${q}`} className="btn btn-main w-full">{t('পরিবার নিবন্ধন করুন', 'Register your home')}</Link><Link href={`/sos${q}`} className="btn btn-red mt-3 w-full">{t('SOS পাঠান', 'Send an SOS')}</Link></Empty>}
      {home && done && (
        <div className="rise space-y-4">
          <Note tone="good">{done === 'safe' ? t('ধন্যবাদ। কন্ট্রোল রুম জানে আপনারা নিরাপদ।', 'Thank you. The control room knows you are safe.') : t('ধন্যবাদ। পানির খবর পৌঁছেছে।', 'Thank you. The water level was received.')}</Note>
          <button className="btn" onClick={() => { setDone(''); setStep('') }}>{t('অবস্থা বদলেছে', 'Things have changed')}</button>
        </div>
      )}
      {home && !done && (
        <div>
          <p className="mb-4 text-soft">{home.name} · <span className="tnum">{home.code}</span> · {t(`${n(home.people)} জন`, `${home.people} people`)}</p>
          {step === '' ? (
            <div className="grid gap-3">
              <button className="btn btn-main min-h-[84px] text-[20px] font-bold" disabled={busy} onClick={() => say('safe')}><Icon name="check" size={28} />{t('হ্যাঁ, আমরা নিরাপদ', 'Yes, we are safe')}</button>
              <button className="btn min-h-[72px] text-[17px]" onClick={() => setStep('water')}><Icon name="drop" size={28} />{t('পানি বাড়ছে, কতটা বলি', 'Water is rising, let me show')}</button>
              <button className="btn btn-sos min-h-[84px] text-[20px] font-bold" disabled={busy} onClick={() => say('help')}><Icon name="alert" size={28} />{t('না, সাহায্য লাগবে', 'No, we need help')}</button>
            </div>
          ) : (
            <><div className="card p-4"><WaterGauge value={water} onChange={setWater} /></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><button className="btn btn-main" disabled={busy || water == null} onClick={() => say('water')}>{t('শুধু পানির খবর দিন', 'Report the water only')}</button><button className="btn btn-sos" disabled={busy} onClick={() => say('help')}>{t('সাহায্যও লাগবে', 'We also need help')}</button></div></>
          )}
          {err && <div className="mt-4"><Note tone="bad">{err}</Note></div>}
        </div>
      )}
    </Shell>
  )
}
