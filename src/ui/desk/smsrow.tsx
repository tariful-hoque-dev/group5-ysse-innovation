'use client'
import { useState } from 'react'
import { smsReply, smsTrail, type SmsStep } from '@/core/smstrail'
import type { Sms } from '@/core/types'
import { useAgo, useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { useDesk } from './desk'

const STEPS: { key: SmsStep; bn: string; en: string }[] = [{ key: 'arrived', bn: 'এসেছে', en: 'Arrived' }, { key: 'read', bn: 'পড়া', en: 'Read' }, { key: 'map', bn: 'ম্যাপে', en: 'On map' }, { key: 'team', bn: 'দল', en: 'Team' }, { key: 'safe', bn: 'নিরাপদ', en: 'Safe' }]
/** One SMS, how far it got, and our answer to it. */
export function SmsRow({ s, place, onOpen }: { s: Sms; place: string; onOpen?: () => void }) {
  const { world, act, busy, now, mode } = useDesk(), { t, n, say } = useLang(), ago = useAgo(), [on, setOn] = useState(false), [copied, setCopied] = useState(false)
  const x = smsTrail(world, s), body = smsReply(world, s), tel = /^\+?[\d ()-]{6,}$/.test(s.sender) ? s.sender.replace(/[^\d+]/g, '') : null
  const mark = async (state: 'sent' | 'failed') => { if (await act({ type: 'sms_reply', sms_id: s.id, state })) setOn(false) }
  return (
    <li className="border-t border-line py-2.5">
      <p className="flex gap-2 text-[15px] text-soft"><span className="tnum flex-1">{n(s.sender)} · <span className="select-all">{x.id}</span></span>{ago(s.received_at, Date.parse(now))}</p>
      <p className="tnum font-semibold break-words">{s.body}</p>
      {s.status === 'other' ? <p className="text-[15px]">{t('SOS নয়', 'Not an SOS')}</p> : <>
        <ol className="mt-1.5 grid grid-cols-5 text-[14px] leading-tight" aria-label={t('এই SMS এখন কোথায়', 'Where this SMS is now')}>
          {STEPS.map((k) => { const ok = x.done[k.key], stuck = k.key === 'read' && x.needsPerson; return <li key={k.key} className={`relative ${ok && !stuck ? 'font-semibold' : stuck ? 'font-semibold text-sosdark' : 'text-soft'}`}><span aria-hidden className={`mb-1 block h-[5px] ${stuck ? 'bg-sos' : ok ? 'bg-leaf' : 'bg-line'}`} />{stuck ? t('মানুষ দেখবে', 'Needs a person') : say(k)}{!ok && !stuck && <span className="sr-only"> ({t('বাকি', 'not yet')})</span>}</li> })}
        </ol>
        <p className="mt-1 text-[14px] text-soft">{s.via === 'pasted' ? t('হাতে বসানো', 'Pasted by hand') : x.delay == null ? t('SMS ফোন থেকে', 'From the SMS phone') : t(`SMS ফোন থেকে ${n(x.delay)} সেকেন্ডে`, `From the SMS phone in ${x.delay} s`)}{x.closed && ` · ${t('ভুয়া বলে বন্ধ', 'closed as false')}`}
          {x.reply && <b className={x.reply.state === 'sent' ? 'text-leafdark' : 'text-sosdark'}> · {x.reply.state === 'sent' ? t(`উত্তর পাঠানো হয়েছে (${x.reply.by}), ${ago(x.reply.at, Date.parse(now))}`, `Reply sent by ${x.reply.by}, ${ago(x.reply.at, Date.parse(now))}`) : t('উত্তর যায়নি, আবার চেষ্টা করুন', 'The reply did not go. Try again.')}</b>}</p>
      </>}
      <div className="flex flex-wrap gap-x-4">
        {onOpen && <button className="min-h-9 text-[15px] font-semibold text-leafdark underline" onClick={onOpen}>{place}</button>}
        {tel && s.status !== 'other' && <button className="min-h-9 text-[15px] font-semibold underline" aria-expanded={on} onClick={() => setOn(!on)}>{t('SMS-এ উত্তর দিন', 'Reply by SMS')}</button>}
      </div>
      {on && <div className="mt-1 space-y-2 bg-mist p-3">
        <p className="text-[15px] break-words select-all">{body}</p>
        <div className="flex flex-wrap gap-2">
          {mode === 'live' && <a className="btn btn-main btn-small" href={`sms:${tel}?body=${encodeURIComponent(body)}`}><Icon name="sms" size={18} />{t('SMS অ্যাপ খুলুন', 'Open the SMS app')}</a>}
          <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(body).then(() => setCopied(true), () => {})}>{copied ? t('কপি হয়েছে', 'Copied') : t('লেখা কপি করুন', 'Copy the text')}</button>
        </div>
        <p className="text-[14px] text-soft">{mode === 'drill' ? t('মহড়ায় আসল SMS যায় না। নিচের বোতাম দিয়ে শুধু অনুশীলন করুন।', 'No real SMS leaves in a Drill. The buttons below are only for practice.') : t('এই পাতা জানতে পারে না SMS সত্যিই গেছে কি না। SMS অ্যাপে দেখে এখানে জানান।', 'This page cannot see if the SMS really left. Check the SMS app, then tell us here.')}</p>
        <div className="flex gap-2"><button className="btn btn-small" disabled={busy} onClick={() => mark('sent')}>{t('গেছে', 'It was sent')}</button><button className="btn btn-small" disabled={busy} onClick={() => mark('failed')}>{t('যায়নি', 'It failed')}</button></div>
      </div>}
    </li>
  )
}
