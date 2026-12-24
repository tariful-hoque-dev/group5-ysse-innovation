'use client'
import { useEffect, useSyncExternalStore } from 'react'
import { catchInstall } from '@/lib/install'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'

/** How much of the app is on this phone. `none` means that this browser cannot keep it. */
type Kept = { saved: number; of: number } | 'none' | null
let kept: Kept = null
const ears = new Set<() => void>(), put = (k: Kept) => { kept = k; for (const f of ears) f() }
const hear = (f: () => void) => { ears.add(f); return () => { ears.delete(f) } }

/** Keeps every page on the phone. It runs on all pages, the Drill too, and goes on where a lost line has stopped it. */
export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    const sw = navigator.serviceWorker
    if (!sw) { put('none'); return }
    const full = () => kept && kept !== 'none' && kept.saved === kept.of
    // A lost line gives a TypeError and is tried again. Any other error means that this browser does not allow it.
    const ask = () => { sw.register('/sw.js').then(() => sw.ready).then((r) => r.active?.postMessage({ save: process.env.NEXT_PUBLIC_BUILD || 'local' }), (e: Error) => { if (e.name !== 'TypeError') put('none') }) }
    const said = (e: MessageEvent) => { if (typeof e.data?.saved === 'number') put({ saved: e.data.saved, of: e.data.of }) }
    const front = () => { if (!document.hidden) ask() }
    sw.addEventListener('message', said); sw.addEventListener('controllerchange', ask)
    ask()
    window.addEventListener('online', ask); document.addEventListener('visibilitychange', front)
    const again = setInterval(() => { if (!full() && kept !== 'none' && navigator.onLine && !document.hidden) ask() }, 15000)
    return () => { sw.removeEventListener('message', said); sw.removeEventListener('controllerchange', ask); window.removeEventListener('online', ask); document.removeEventListener('visibilitychange', front); clearInterval(again) }
  }, [])
  useEffect(catchInstall, [])
  return null
}

/** One honest line: does this phone open the app with no internet, or not yet? */
export function KeptLine() {
  const { t, n } = useLang(), k = useSyncExternalStore(hear, () => kept, () => null), full = k && k !== 'none' && k.saved === k.of
  return (
    <p role="status" className="mt-3 flex min-h-[44px] items-center gap-2 text-[14.5px] leading-snug text-soft">
      {k && <><Icon name={full ? 'check' : 'info'} size={20} className={full ? 'text-leaf' : 'text-warndark'} /><span>{
        k === 'none' ? t('এই ব্রাউজারে ইন্টারনেট ছাড়া অ্যাপ খুলবে না। Chrome-এ খুলুন।', 'In this browser the app does not open without internet. Open it in Chrome.')
          : full ? t('অ্যাপটি এই ফোনে জমা আছে। ইন্টারনেট ছাড়াও খুলবে।', 'The app is saved on this phone. It opens without internet too.')
            : t(`অ্যাপটি ফোনে জমা হচ্ছে, ${n(k.of)}টি পাতার ${n(k.saved)}টি হয়েছে। শেষ হলে ইন্টারনেট ছাড়াও চলবে।`, `Saving the app on this phone, ${k.saved} of ${k.of} pages. When it is done, it works without internet.`)
      }</span></>}
    </p>
  )
}
