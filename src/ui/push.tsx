'use client'
import { useEffect, useState } from 'react'
import { useLang } from '@/lib/lang'
import { pushStop, turnOnAccountPush, turnOnPush, type NoPush } from '@/lib/push'
import type { MyHome } from '@/lib/store'
import { Icon } from './icons'
import { Note } from './kit'
import { OpenOutside } from './outside'

/** One place for turning notifications on, with the real reason and the way out when it does not work. */
export function PushSwitch({ home, small, onOn }: { /** Without a family the notifications belong to the account. */ home?: MyHome; small?: boolean; onOn?: () => void }) {
  const { t } = useLang(), [state, set] = useState<'' | 'on' | 'busy' | NoPush>('')
  useEffect(() => { const s = pushStop(); if (s === 'inapp' || s === 'iphone') set(s) }, [])
  const on = state === 'on', never = state === 'inapp' || state === 'iphone'
  const why: Record<NoPush, string> = {
    inapp: t('এই ছোট ব্রাউজারে নোটিফিকেশন চলে না। Chrome-এ খুললে চলবে, আপনার পরিবারের আইডিও সাথে যাবে।', 'Notifications do not work in this small browser. They work in Chrome, and your family ID goes along.'),
    iphone: t('iPhone-এ আগে Safari-তে Share চেপে “Add to Home Screen” দিন। তারপর সেখান থেকে খুলে চালু করুন।', 'On an iPhone, first press Share in Safari and choose “Add to Home Screen”. Open it from there and turn this on.'),
    none: t('এই ব্রাউজারে নোটিফিকেশন চালু করা যায় না। Chrome দিয়ে খুলে দেখুন।', 'This browser cannot turn on notifications. Try with Chrome.'),
    blocked: t('নোটিফিকেশন বন্ধ করা আছে। ঠিকানার পাশের চিহ্নে চাপুন, Permissions থেকে Notifications-এ Allow দিন, তারপর আবার চাপুন।', 'Notifications are blocked. Tap the sign beside the web address, open Permissions, allow Notifications, then press again.'),
    skipped: t('ব্রাউজারের প্রশ্নে Allow দেওয়া হয়নি। আবার চেপে Allow দিন।', 'The browser’s question was not answered with Allow. Press again and choose Allow.'),
    net: t('সার্ভার পর্যন্ত পৌঁছায়নি। ইন্টারনেট দেখে আবার চাপুন।', 'It did not reach the server. Check the internet and press again.'),
  }
  return (
    <div className="space-y-3">
      {on ? <Note tone="good">{t('নোটিফিকেশন চালু হয়েছে।', 'Notifications are on.')}</Note>
        : !never && <button type="button" className={`btn w-full ${small ? '' : 'btn-main'}`} disabled={state === 'busy'} onClick={async () => { set('busy'); const r = await (home ? turnOnPush(home) : turnOnAccountPush()); set(r); if (r === 'on') onOn?.() }}><Icon name="bell" />{state === 'busy' ? t('চালু হচ্ছে…', 'Turning on…') : t('নোটিফিকেশন চালু করুন', 'Turn on notifications')}</button>}
      {state !== '' && state !== 'on' && state !== 'busy' && <Note tone={never ? 'info' : 'bad'}>{why[state]}</Note>}
      {state === 'inapp' && <OpenOutside home={home ?? null} />}
    </div>
  )
}
