'use client'
import Link from 'next/link'
import { PAPERS, type NewsItem } from '@/core/news'
import type { PublicFacts, PublicFlood } from '@/core/citizen'
import { district } from '@/core/districts'
import { unionById } from '@/core/geo'
import { useAgo, useLang } from '@/lib/lang'
import { Icon } from './icons'
import { Tag } from './kit'

type Alert = NonNullable<PublicFacts['alerts']>[number]
/** The names of the places of an alert. Without a place it is for all of Feni. */
export function usePlaces() { const { t, lang } = useLang(); return (ids: string[]) => (ids.length ? ids.map((id) => unionById(id)).filter(Boolean).map((u) => (lang === 'bn' ? u!.bn : u!.en)).slice(0, 6).join(', ') + (ids.length > 6 ? '…' : '') : t('পুরো ফেনী জেলা', 'All of Feni district')) }
/** A message of the control room, laid out as news: headline, place, text, what to do, source and time. */
export function AlertCard({ a }: { a: Alert }) {
  const { t, lang } = useLang(), ago = useAgo(), places = usePlaces(), bn = lang === 'bn', title = bn ? a.title_bn : a.title_en ?? a.title_bn, text = bn ? a.bn : a.en ?? a.bn, steps = bn ? a.steps_bn : a.steps_en ?? a.steps_bn
  return (
    <article className={`card p-4 md:p-5 ${a.level === 'danger' ? '!border-sos' : ''}`}>
      <p className="mb-2 flex flex-wrap items-center gap-1.5"><Tag tone={a.level === 'danger' ? 'red' : a.level === 'watch' ? 'amber' : 'grey'}>{a.level === 'danger' ? t('বিপদ', 'Danger') : a.level === 'watch' ? t('সতর্ক থাকুন', 'Watch') : t('জানানোর জন্য', 'Information')}</Tag><Tag tone={a.verified ? 'green' : 'grey'}>{a.verified ? t('যাচাই করা', 'Verified') : t('যাচাই হয়নি', 'Not verified')}</Tag></p>
      <h3 className="text-[18px] leading-snug font-bold break-words">{title || text}</h3>
      <p className="mt-1 text-[14.5px] text-soft">{places(a.union_ids)}</p>
      {title && <p className="mt-2 break-words whitespace-pre-line">{text}</p>}
      {steps && <div className="mt-3 rounded bg-mist px-3.5 py-3"><p className="font-semibold">{t('কী করবেন', 'What to do')}</p><p className="mt-0.5 break-words whitespace-pre-line">{steps}</p></div>}
      <p className="mt-3 text-[14.5px] text-soft">{t('কন্ট্রোল রুম', 'Control room')} · {ago(a.created_at)}{a.source && <> · {t('সূত্র', 'Source')}: {a.source_url ? <a className="underline" href={a.source_url} target="_blank" rel="noreferrer">{a.source}</a> : a.source}</>}</p>
    </article>
  )
}
export function FloodCard({ f }: { f: PublicFlood }) {
  const { t, n } = useLang(), ago = useAgo()
  return (
    <article className={`card p-4 ${f.verified && f.level === 'flooded' ? '!border-sos' : ''}`}>
      <p className="mb-2 flex flex-wrap items-center gap-1.5"><Tag tone={!f.verified ? 'grey' : f.level === 'flooded' ? 'red' : 'amber'}>{f.level === 'flooded' ? t('পানিতে ডুবে আছে', 'Under water') : t('পানি বাড়ছে', 'Water rising')}</Tag><Tag tone={f.verified ? 'green' : 'grey'}>{f.verified ? t('যাচাই করা', 'Verified') : t('যাচাই হয়নি', 'Not verified')}</Tag></p>
      <h3 className="text-[17px] leading-snug font-bold break-words">{f.name}</h3>
      {f.note && <p className="mt-1 break-words">{f.note}</p>}
      <p className="mt-2 text-[14.5px] text-soft">{t(`প্রায় ${n((f.radius_m / 1000).toFixed(1))} কিমি জুড়ে`, `About ${(f.radius_m / 1000).toFixed(1)} km around`)} · {ago(f.marked_at)} · {t('সূত্র', 'Source')}: {f.source_url ? <a className="underline" href={f.source_url} target="_blank" rel="noreferrer">{f.source}</a> : f.source}</p>
    </article>
  )
}
/** A headline of a newspaper with its paper, its time and a link. ResQNet has not checked it, and says so above the list. */
export function NewsRow({ x }: { x: NewsItem }) {
  const { lang } = useLang(), ago = useAgo(), p = PAPERS.find((y) => y.id === x.paper), bn = lang === 'bn'
  return <a href={x.link} target="_blank" rel="noreferrer" className="press flex min-h-[64px] items-start gap-3 px-4 py-3"><Icon name="news" size={22} className="mt-0.5 text-deep" /><span className="min-w-0 flex-1 leading-snug"><span className="block font-medium break-words">{x.title}</span><span className="mt-0.5 block text-[14px] text-soft">{bn ? p?.bn : p?.en} · {ago(x.at)}{x.districts.length > 0 && ` · ${x.districts.map((d) => (bn ? district(d)?.bn : district(d)?.en)).join(', ')}`}</span></span><Icon name="link" size={17} className="mt-1 text-soft" /></a>
}
export const FloodMapLink = ({ drill }: { drill: boolean }) => { const { t } = useLang(); return <Link href={`/map${drill ? '?mode=drill' : ''}`} className="btn w-full"><Icon name="map" size={20} />{t('ম্যাপে প্লাবিত এলাকা দেখুন', 'See the flooded areas on the map')}</Link> }
