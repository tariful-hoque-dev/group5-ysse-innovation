'use client'
import { useEffect, useState } from 'react'
import { token } from '@/lib/auth'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'

/** A photo is fetched only when somebody asks for it, with their own sign-in. It is not kept on this device. */
export function ReportPhoto({ id }: { id: string }) {
  const { t } = useLang(), [url, set] = useState<string | null>(null), [state, setState] = useState<'' | 'busy' | 'bad'>('')
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  const get = async () => {
    setState('busy')
    try {
      const r = await fetch(`/api/photo?report=${id}`, { headers: { authorization: `Bearer ${(await token()) ?? ''}` }, signal: AbortSignal.timeout(25000) })
      if (!r.ok) throw new Error()
      set(URL.createObjectURL(await r.blob())); setState('')
    } catch { setState('bad') }
  }
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt={t('রিপোর্টের সাথে পাঠানো ছবি', 'Photo sent with the report')} className="my-2 max-h-[320px] w-full rounded border border-line bg-mist object-contain" />
  return <button type="button" className="btn btn-small my-1.5" disabled={state === 'busy'} onClick={get}><Icon name="layers" size={18} />{state === 'busy' ? t('আনা হচ্ছে…', 'Fetching…') : state === 'bad' ? t('ছবি আনা যায়নি, আবার চাপুন', 'Could not fetch it, press again') : t('ছবি দেখুন', 'See the photo')}</button>
}
