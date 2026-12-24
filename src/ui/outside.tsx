'use client'
import { useState } from 'react'
import { chromeLink, useInApp } from '@/lib/inapp'
import { useLang } from '@/lib/lang'
import type { MyHome } from '@/lib/store'
import { Icon } from './icons'

/** The way out of the small browser inside Messenger or Facebook. Shows nothing in a real browser. */
export function OpenOutside({ home, className = '' }: { home?: MyHome | null; className?: string }) {
  const { t } = useLang(), app = useInApp(), [stuck, setStuck] = useState(false), [copied, setCopied] = useState(false)
  if (!app) return null
  const help = !app.android || stuck
  return (
    <div className={className}>
      {app.android && <button type="button" className="btn btn-main w-full" onClick={() => { setTimeout(() => { if (!document.hidden) setStuck(true) }, 1800); location.href = chromeLink(location, home) }}><Icon name="link" size={20} />{t('Chrome-এ খুলুন', 'Open in Chrome')}</button>}
      {help && <p className="mt-2 text-[15px]" role="status">{app.android ? t('না খুললে: উপরে ডানে ⋯ চেপে “Open in Chrome” বা “Open in browser” বেছে নিন।', 'If it does not open: press ⋯ at the top right and choose “Open in Chrome” or “Open in browser”.') : t('উপরে বা নিচে ⋯ চেপে “Open in browser” বা “Open in Safari” বেছে নিন।', 'Press ⋯ and choose “Open in browser” or “Open in Safari”.')} <button type="button" className="min-h-11 font-semibold text-deep underline" onClick={() => void navigator.clipboard?.writeText(location.origin + location.pathname + location.search).then(() => setCopied(true)).catch(() => {})}>{copied ? t('লিংক কপি হয়েছে', 'Link copied') : t('লিংক কপি করুন', 'Copy the link')}</button></p>}
    </div>
  )
}
/** One line at the top of every page, so people leave Messenger before they register or send an SOS. */
export function OutsideBar() {
  const { t } = useLang(), app = useInApp(), [open, setOpen] = useState(false)
  if (!app) return null
  const name = app.name || t('অন্য অ্যাপ', 'another app')
  return (
    <div className="border-t border-line bg-sand px-4 py-1 text-[14.5px]" role="status">
      <div className={`mx-auto max-w-[704px] ${open ? 'pb-3' : ''}`}>
        <button type="button" className="flex min-h-11 w-full items-center gap-2 text-left" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="info" size={18} className="shrink-0" /><span className="flex-1">{t(`${name}-এর ভেতরে খোলা। GPS আর নোটিফিকেশন ঠিকমতো চলে না।`, `Open inside ${name}. GPS and notifications do not work well here.`)}</span><b className="shrink-0 text-deep underline">{open ? t('লুকান', 'Hide') : t('ঠিক করুন', 'Fix it')}</b></button>
        {open && <OpenOutside />}
      </div>
    </div>
  )
}
