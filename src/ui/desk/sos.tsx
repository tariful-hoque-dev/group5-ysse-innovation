'use client'
import { useMemo, useState } from 'react'
import { isActive } from '@/core/allocate'
import { showPhone } from '@/core/citizen'
import { sosId } from '@/core/id'
import { DANGER_LABEL } from '@/core/score'
import { latinDigits, phoneKey } from '@/core/text'
import type { Assignment, Incident, Report } from '@/core/types'
import { useAgo, useClock, useLang } from '@/lib/lang'
import { hop } from '@/lib/tab'
import { Icon } from '../icons'
import { Empty, Tag, type Tone } from '../kit'
import { useDesk } from './desk'
import { CHANNEL, placeName } from './incidents'
import { Page, Search } from './people'

type Step = 'check' | 'waiting' | 'going' | 'done' | 'ended'
const stepOf = (r: Report, i?: Incident): Step => (i ? (i.status === 'open' ? 'waiting' : i.status === 'assigned' ? 'going' : i.status === 'rescued' ? 'done' : 'ended') : r.status === 'rejected' ? 'ended' : 'check')
/** Every call for help as it came in, newest first. Several of them can belong to one case. */
export function AllSos({ open }: { open: (id: string) => void }) {
  const { world, now, mode } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), clock = useClock(), [step, setStep] = useState<Step | ''>(''), [q, setQ] = useState(''), [max, setMax] = useState(60), at = Date.parse(now)
  const rows = useMemo(() => {
    const cases = new Map(world.incidents.map((i) => [i.id, i])), job = new Map<string, Assignment>()
    for (const a of world.assignments) if (isActive(a) || a.status === 'done') job.set(a.incident_id, a)
    return [...world.reports].sort((a, b) => b.received_at.localeCompare(a.received_at)).map((r) => { const i = r.incident_id ? cases.get(r.incident_id) : undefined, a = i && job.get(i.id); return { r, i, a, team: a && world.teams.find((x) => x.id === a.team_id), step: stepOf(r, i) } })
  }, [world])
  const found = useMemo(() => { const x = latinDigits(q).trim().toLowerCase(), tel = phoneKey(x); return rows.filter(({ r, i }) => !x || sosId(r.id).toLowerCase().includes(x) || i?.code.toLowerCase().includes(x) || r.sender_name?.toLowerCase().includes(x) || (tel && phoneKey(r.phone) === tel) || (i && (placeName(i, 'en').toLowerCase().includes(x) || placeName(i, 'bn').includes(q.trim())))) }, [rows, q])
  const list = found.filter((x) => !step || x.step === step)
  const LABEL: Record<Step, [string, Tone]> = { check: [t('পড়ে দেখা দরকার', 'Needs a look'), 'amber'], waiting: [t('দলের অপেক্ষায়', 'Waiting for a team'), 'red'], going: [t('উদ্ধার চলছে', 'Rescue going on'), 'green'], done: [t('উদ্ধার শেষ', 'Resolved'), 'solid'], ended: [t('বন্ধ বা বাতিল', 'Closed or cancelled'), 'grey'] }
  const state = (x: (typeof rows)[number]) => (x.r.flags.includes('withdrawn') ? t('প্রেরক বাতিল করেছেন', 'Cancelled by the sender') : x.a && x.step === 'going' ? (x.a.status === 'arrived' ? t('দল পৌঁছেছে', 'Team arrived') : x.a.status === 'on_way' ? t('দল পথে', 'Team on the way') : x.a.status === 'blocked' ? t('পথ বন্ধ', 'Way blocked') : x.a.accepted_at ? t('কাজ নিয়েছে', 'Accepted') : t('উত্তরের অপেক্ষা', 'Waiting for the answer')) : x.i?.status === 'false' ? t('ভুয়া বা আর দরকার নেই', 'False or no longer needed') : '')
  return (
    <Page title={t('সব SOS', 'All SOS requests')} note={mode === 'drill' ? t('মহড়ার বানানো SOS।', 'Made-up SOS of the Drill.') : t('শেষ ৩ দিনের সব, আর যেগুলো এখনো দেখা বাকি।', 'Everything of the last 3 days, and whatever still needs a look.')}>
      <div className="mb-4 flex flex-wrap items-center gap-2.5"><div role="group" aria-label={t('অবস্থা', 'Status')} className="flex flex-wrap gap-2">{(['', 'check', 'waiting', 'going', 'done', 'ended'] as const).map((k) => <button key={k} className="chip" aria-pressed={step === k} onClick={() => { setStep(k); setMax(60) }}>{k ? LABEL[k][0] : t('সব', 'All')}<span className="tnum text-soft">{n(k ? found.filter((x) => x.step === k).length : found.length)}</span></button>)}</div><Search value={q} set={setQ} label={t('SOS নম্বর, নাম, ফোন বা জায়গা', 'SOS number, name, phone or place')} /></div>
      {!list.length ? <Empty icon="alert" title={q || step ? t('এই খোঁজে কোনো SOS নেই', 'No SOS fits this search') : t('এখনো কোনো SOS আসেনি', 'No SOS has arrived yet')} /> : <>
        <ul className="card rows">{list.slice(0, max).map((x) => { const { r, i } = x, [l, tone] = LABEL[x.step]; return (
          <li key={r.id}><button type="button" className="press flex w-full flex-wrap items-start gap-x-4 gap-y-1.5 px-4 py-3 text-left" onClick={(e) => (i && i.status !== 'merged' ? open(i.id) : hop(e, '/control?tab=inbox'))}>
            <span className="min-w-0 flex-1 basis-[230px] leading-snug"><b className="tnum block">{sosId(r.id)}{i && <span className="font-normal text-soft"> · {n(i.code)}</span>}</b><span className="block break-words">{[r.sender_name, r.phone && n(showPhone(r.phone))].filter(Boolean).join(', ') || t('নাম ও ফোন নেই', 'No name or phone')}</span></span>
            <span className="min-w-0 flex-1 basis-[200px] text-[15px] leading-snug"><span className="block break-words">{i ? placeName(i, lang) : t('জায়গা এখনো মেলানো হয়নি', 'Place not matched yet')}</span><span className="block text-soft">{[r.danger && say(DANGER_LABEL[r.danger]), r.people != null && t(`${n(r.people)} জন`, `${r.people} people`), say(CHANNEL[r.channel])].filter(Boolean).join(' · ')}</span></span>
            <span className="basis-[130px] text-[14.5px] leading-snug text-soft"><span className="block">{ago(r.received_at, at)}</span>{clock(r.received_at)}</span>
            <span className="basis-[170px] text-[14.5px] leading-snug"><Tag tone={tone}>{l}</Tag><span className="mt-0.5 block text-soft">{[state(x), x.team && x.step !== 'waiting' && x.team.name].filter(Boolean).join(' · ')}</span></span>
            <Icon name="next" size={18} className="mt-1 text-soft max-md:hidden" />
          </button></li>) })}</ul>
        {list.length > max && <button className="btn mt-4 w-full" onClick={() => setMax(max + 100)}>{t(`আরও দেখুন (${n(list.length - max)})`, `Show more (${list.length - max})`)}</button>}</>}
    </Page>
  )
}
