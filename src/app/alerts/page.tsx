'use client'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Notice } from '@/core/citizen'
import { useNotices } from '@/lib/citizen'
import { useAgo, useLang } from '@/lib/lang'
import { Icon } from '@/ui/icons'
import { Bones, Empty, Shell, Tag } from '@/ui/kit'

const ICON: Record<Notice['kind'], string> = { sos: 'alert', alert: 'drop', family: 'family', system: 'info' }
export default function Alerts() {
  const { t, n } = useLang(), ago = useAgo(), { list, ready, readAll } = useNotices(), [only, setOnly] = useState<Notice['kind'] | ''>(''), fresh = useRef<Set<string> | null>(null)
  // What was new when the page opened stays marked until the person leaves.
  const unread = useMemo(() => { if (ready) { const now = list.filter((x) => !x.read).map((x) => x.id); fresh.current = new Set([...(fresh.current ?? []), ...now]) } return fresh.current ?? new Set<string>() }, [ready, list])
  useEffect(() => { if (ready && list.some((x) => !x.read)) { const k = setTimeout(readAll, 1200); return () => clearTimeout(k) } }, [ready, list, readAll])
  const kinds: [Notice['kind'] | '', string][] = [['', t('সব', 'All')], ['alert', t('সতর্কতা', 'Alerts')], ['sos', 'SOS'], ['family', t('পরিবার', 'Family')], ['system', t('অ্যাপ', 'App')]]
  const show = list.filter((x) => !only || x.kind === only), day = (iso: string) => new Date(iso).toDateString() === new Date().toDateString()
  const groups = [[t('আজ', 'Today'), show.filter((x) => day(x.at))], [t('আগের', 'Earlier'), show.filter((x) => !day(x.at))]] as const
  return (
    <Shell title={t('নোটিফিকেশন', 'Notifications')}>
      <div className="scroll-x -mx-4 mb-4 px-4" role="group" aria-label={t('ধরন', 'Kind')}>{kinds.map(([k, l]) => <button key={k} className="chip" aria-pressed={only === k} onClick={() => setOnly(k)}>{l}</button>)}</div>
      {!ready ? <Bones /> : !show.length ? <Empty icon="bell" title={t('কোনো নোটিফিকেশন নেই', 'No notifications')} text={t('SOS এর অগ্রগতি, বন্ধ রাস্তা আর নদীর সতর্কতা এখানে আসবে।', 'Updates about your SOS, closed roads and river warnings appear here.')} /> : (
        <div className="space-y-5">{groups.map(([l, xs]) => xs.length > 0 && <section key={l}><h2 className="mb-2 text-[15px] font-bold text-soft">{l}</h2><div className="card rows">{xs.map((x) => (
          <Link key={x.id} href={x.href + (x.mode === 'drill' ? '?mode=drill' : '')} className={`press flex items-start gap-3 px-4 py-3.5 first:rounded-t last:rounded-b ${unread.has(x.id) ? 'bg-[#f3faf6]' : ''}`}>
            <Icon name={ICON[x.kind]} size={23} className={`mt-0.5 ${x.bad ? 'text-sos' : 'text-deep'}`} />
            <span className="min-w-0 flex-1"><span className={`block leading-snug ${unread.has(x.id) ? 'font-bold' : 'font-medium'}`}>{t(x.bn, x.en)}</span>{(x.subBn || x.mode === 'drill') && <span className="tnum mt-0.5 flex flex-wrap items-center gap-2 text-[14.5px] text-soft">{t(x.subBn ?? '', x.subEn ?? '')}{x.mode === 'drill' && <Tag>{t('মহড়া', 'Drill')}</Tag>}</span>}<span className="mt-0.5 block text-[14px] text-soft">{ago(x.at)}</span></span>
            {unread.has(x.id) && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-sos"><span className="sr-only">{t('নতুন', 'New')}</span></span>}
          </Link>))}</div></section>)}
          <p className="text-center text-[14.5px] text-soft">{t(`শেষ ${n(60)}টি এই ফোনে রাখা হয়`, 'The last 60 are kept on this phone')}</p></div>
      )}
    </Shell>
  )
}
