'use client'
import { useMemo, useState } from 'react'
import { isActive, pickShelter } from '@/core/allocate'
import { unionById } from '@/core/geo'
import { sosId } from '@/core/id'
import { needsCall } from '@/core/pipeline'
import { peopleAtRisk } from '@/core/risk'
import { nearby, trust, TRUST } from '@/core/explain'
import { band, BAND_LABEL, DANGER_LABEL, WATER_LABEL } from '@/core/score'
import { DECLINE, type DeclineReason } from '@/core/actions'
import { latinDigits, phoneKey } from '@/core/text'
import type { Danger, Incident, LatLng, Reason, Water } from '@/core/types'
import { useAgo, useLang } from '@/lib/lang'
import { DANGER_ICON, Icon } from '../icons'
import { Call, Note, Tag } from '../kit'
import { ReportPhoto } from '../photo'
import { Carry } from './supplies'
import { UnionSelect } from '../place'
import { Where } from './where'
import { useDesk, usePick } from './desk'

export const TEAM_ICON = { boat: 'boat', truck: 'truck', ambulance: 'ambulance', foot: 'foot' } as const
export const placeName = (i: { union_id: string | null; place_text: string | null }, lang: 'bn' | 'en') => { const u = unionById(i.union_id); return u ? (lang === 'bn' ? u.bn : u.en) : i.place_text ?? (lang === 'bn' ? 'জায়গা অজানা' : 'Place unknown') }

/** A small river gauge: the fuller it is, the sooner somebody must go. */
const Level = ({ v, grave }: { v: number; grave: boolean }) => (
  <span aria-hidden className="relative block h-11 w-3 shrink-0 overflow-hidden rounded-[4px] border border-[#8b97a5] bg-white"><span className={`absolute inset-x-0 bottom-0 ${grave ? 'bg-sos' : 'bg-leaf'}`} style={{ height: `${v}%` }} /></span>
)
export function IncidentList({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const { world, plan, now } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), [tab, setTab] = useState<'open' | 'going' | 'closed'>('open'), [ask, setAsk] = useState('')
  const groups = useMemo(() => {
    const s = [...world.incidents].sort((a, b) => b.priority_raw - a.priority_raw)
    return { open: s.filter((i) => i.status === 'open'), going: s.filter((i) => i.status === 'assigned'), closed: s.filter((i) => i.status === 'rescued' || i.status === 'false').sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? '')) }
  }, [world.incidents])
  const risk = useMemo(() => peopleAtRisk(world), [world])
  // One box for everything a caller may read out: the SOS number, a home ID, a phone or a place.
  const found = useMemo(() => {
    const q = latinDigits(ask).trim().toLowerCase(), tel = phoneKey(q)
    if (q.length < 2) return null
    const hit = new Set(world.reports.filter((r) => sosId(r.id).toLowerCase().includes(q) || r.household_code?.toLowerCase().includes(q) || (tel && phoneKey(r.phone) === tel)).map((r) => r.incident_id))
    return world.incidents.filter((i) => i.status !== 'merged' && (hit.has(i.id) || i.code.toLowerCase().includes(q) || placeName(i, 'en').toLowerCase().includes(q) || placeName(i, 'bn').includes(ask.trim())))
  }, [ask, world.incidents, world.reports])
  const rows = found ?? groups[tab], people = (l: Incident[]) => l.reduce((s, i) => s + Math.max(0, i.people - i.rescued_count), 0)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" className="grid grid-cols-3 border-b-2 border-deep">
        {([['open', t('অপেক্ষায়', 'Waiting'), people(groups.open)], ['going', t('দল গেছে', 'Team sent'), people(groups.going)], ['closed', t('শেষ', 'Closed'), groups.closed.reduce((s, i) => s + i.rescued_count, 0)]] as const).map(([k, l, c]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-2 py-2 text-left leading-tight ${tab === k ? 'bg-deep text-white' : 'hover:bg-mist'}`}><span className="block text-[15px]">{l}</span><span className="tnum text-[20px] font-bold">{n(c)} <span className="thin text-[14px] font-medium">{t('জন', 'people')}</span></span></button>
        ))}
      </div>
      {risk.people > 0 && <p className="tnum flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-line bg-mist px-3 py-1.5 text-[15px]" aria-label={t('ঝুঁকিতে থাকা মানুষ', 'People at risk')}>
        <b>{t('ঝুঁকিতে', 'At risk')}</b>
        {([['child', risk.children, t('শিশু', 'children')], ['elder', risk.elderly, t('বয়স্ক', 'elderly')], ['sick', risk.sick, t('অসুস্থ', 'sick')]] as const).map(([k, v, l]) => <span key={k} className="inline-flex items-center gap-1"><Icon name={k} size={17} /><b>{n(v)}</b> {l}</span>)}
        {risk.severe > 0 && <span className="font-semibold text-sosdark">{t(`${n(risk.severe)} জন মারাত্মক বিপদে`, `${risk.severe} in severe danger`)}</span>}
      </p>}
      <div className="flex items-center border-b border-line"><input type="search" className="min-h-11 w-full px-3 text-[16px] outline-offset-[-3px]" value={ask} onChange={(e) => setAsk(e.target.value)} maxLength={40} aria-label={t('SOS নম্বর, ফোন বা জায়গা খুঁজুন', 'Search by SOS number, phone or place')} placeholder={t('SOS নম্বর, ফোন বা জায়গা খুঁজুন', 'Search by SOS number, phone or place')} /></div>
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {!rows.length && <li className="px-4 py-8 text-soft">{found ? t('কিছু পাওয়া যায়নি। নম্বরটি আবার মিলিয়ে দেখুন।', 'Nothing found. Please check the number again.') : tab === 'open' ? t('এখন কেউ অপেক্ষায় নেই। নতুন SOS এলে এখানে দেখাবে।', 'Nobody is waiting. A new SOS will appear here.') : t('এখানে কিছু নেই।', 'Nothing here yet.')}</li>}
        {rows.map((i) => {
          const s = plan.suggestions.find((x) => x.incident_id === i.id), w = plan.waiting.find((x) => x.incident_id === i.id), team = s && world.teams.find((x) => x.id === s.team_id)
          const job = world.assignments.find((a) => a.incident_id === i.id && isActive(a)), jt = job && world.teams.find((x) => x.id === job.team_id)
          return (
            <li key={i.id}>
              <button onClick={() => onSelect(i.id)} aria-current={selected === i.id} className={`flex w-full items-stretch gap-3 border-b border-line px-3 py-2.5 text-left ${selected === i.id ? 'bg-pale' : 'hover:bg-mist'}`}>
                <Level v={i.priority} grave={i.danger === 'drowning' || i.danger === 'building' || (i.water_level ?? 0) >= 4} />
                <span className="tnum w-12 shrink-0 text-[25px] leading-none font-bold" title={t('অগ্রাধিকার', 'Priority')}>{n(i.priority)}<span className="thin mt-1 block text-[12px] leading-tight font-medium text-soft">{say(BAND_LABEL[band(i)])}</span></span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="flex items-center gap-1.5 font-bold"><Icon name={DANGER_ICON[i.danger]} size={18} /><span className="truncate">{placeName(i, lang)}</span><span className="thin ml-auto shrink-0 text-[13px] font-medium text-soft">{n(i.code)}</span></span>
                  <span className="block text-[15px]">{t(`${n(i.people)}${i.people_known ? '' : '?'} জন`, `${i.people}${i.people_known ? '' : '?'} people`)}{i.water_level != null && <> · {t('পানি', 'water')} {say(WATER_LABEL[i.water_level]).toLowerCase()}</>} · {ago(i.first_report_at, Date.parse(now))}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[14px] font-semibold">
                    {(i.status === 'open' || i.status === 'assigned') && (trust(i) !== 'unverified' ? <span className={trust(i) === 'verified' ? 'text-leafdark' : 'text-warndark'}>{say(TRUST[trust(i)])}</span> : i.verify === 'no_answer' && <span className="text-soft">{say(VERIFY.no_answer)}</span>)}
                    {i.status === 'false' ? <span className="text-soft">{t('ভুয়া বা ভুল রিপোর্ট', 'False or mistaken')}</span> : i.status === 'rescued' ? <span className="text-leafdark">{t(`${n(i.rescued_count)} জন উদ্ধার`, `${i.rescued_count} rescued`)}</span>
                      : job ? <span className={job.status === 'approved' && !job.accepted_at ? 'text-warndark' : 'text-leafdark'}>{jt?.name} · {say(jobWord(job))}</span>
                        : s ? <span className="text-leafdark">{t('পরামর্শ:', 'Suggested:')} {team?.name}, {t(`${n(s.minutes)} মি.`, `${s.minutes} min`)}</span>
                          : w ? <span className={w.why.key === 'call_first' || w.why.key === 'cannot_reach' ? 'text-sosdark' : 'text-soft'}>{say(w.why)}</span> : null}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
export const JOB: Record<string, { bn: string; en: string }> = {
  approved: { bn: 'পাঠানো হয়েছে', en: 'Assigned' }, on_way: { bn: 'পথে', en: 'On the way' }, blocked: { bn: 'রাস্তা বন্ধ', en: 'Road blocked' }, arrived: { bn: 'পৌঁছেছে', en: 'Arrived' }, done: { bn: 'উদ্ধার শেষ', en: 'Rescue complete' }, cancelled: { bn: 'বাতিল', en: 'Cancelled' },
}
/** Sent is not the same as accepted, so the list says which one it is. */
export const jobWord = (a: { status: string; accepted_at?: string | null }) => (a.status === 'approved' ? (a.accepted_at ? { bn: 'কাজ নিয়েছে', en: 'Accepted' } : { bn: 'উত্তরের অপেক্ষা', en: 'Waiting for the crew' }) : JOB[a.status])
export const VERIFY = { none: { bn: 'যাচাই হয়নি', en: 'Not verified' }, confirmed: { bn: 'যাচাই করা', en: 'Verified' }, no_answer: { bn: 'ফোন ধরেনি', en: 'No answer' }, disputed: { bn: 'তথ্যে গরমিল', en: 'Disputed' }, false: { bn: 'ভুয়া বা ভুল', en: 'False or mistaken' } }
export const CHANNEL: Record<string, { bn: string; en: string }> = { app: { bn: 'অ্যাপ', en: 'App' }, sms: { bn: 'SMS', en: 'SMS' }, qr: { bn: 'QR (নৌকা এনেছে)', en: 'QR (carried by boat)' }, call: { bn: 'অপারেটর', en: 'Operator' }, volunteer: { bn: 'স্বেচ্ছাসেবী', en: 'Volunteer' }, social: { bn: 'সোশ্যাল মিডিয়া', en: 'Social media' }, org: { bn: 'সংগঠন', en: 'Organisation' } }

function Why({ title, value, unit, rows, plus }: { title: string; value: number; unit: string; rows: Reason[]; plus?: boolean }) {
  const { say, n } = useLang()
  return (
    <details className="border-t border-line" open>
      <summary className="flex cursor-pointer items-baseline gap-2 py-2.5"><span className="flex-1 text-[17px] font-bold">{title}</span><span className="tnum text-[28px] leading-none font-bold">{n(value)}</span><span className="thin text-[13px] text-soft">{unit}</span></summary>
      <ul className="pb-3">{rows.map((r) => <li key={r.key} className="flex gap-3 py-1 text-[15px] leading-snug"><span className={`tnum w-10 shrink-0 text-right font-bold ${plus && (r.points ?? 0) < 0 ? 'text-sosdark' : ''}`}>{plus && (r.points ?? 0) > 0 && r.key !== 'start' ? '+' : ''}{n(String(r.points ?? '').replace('-', '−'))}</span><span>{say(r)}</span></li>)}</ul>
    </details>
  )
}
export function IncidentDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { world, plan, act, busy, now } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo(), [fix, setFix] = useState(false), [pick, setPick] = useState(''), [note, setNote] = useState('')
  const i = world.incidents.find((x) => x.id === id)
  if (!i) return null
  const reports = world.reports.filter((r) => r.incident_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at))
  const tips = plan.suggestions.filter((s) => s.incident_id === id), wait = plan.waiting.find((w) => w.incident_id === id), jobs = world.assignments.filter((a) => a.incident_id === id).sort((a, b) => b.approved_at.localeCompare(a.approved_at))
  const change = i.priority_change ? (JSON.parse(i.priority_change) as { bn: string; en: string }) : null, open = i.status === 'open' || i.status === 'assigned'
  const phones = [...new Set(reports.map((r) => r.phone).filter((p): p is string => !!p))], home = world.households.find((h) => reports.some((r) => r.household_code === h.code)), free = world.teams.filter((x) => x.status === 'free')
  const checks = (world.verifications ?? []).filter((v) => v.incident_id === id).sort((a, b) => b.at.localeCompare(a.at)), offers = (world.offers ?? []).filter((o) => o.incident_id === id && o.state === 'open' && free.some((x) => x.id === o.team_id)), lv = band(i), tr = trust(i), close = open ? nearby(world, i) : []
  const check = async (result: 'confirmed' | 'no_answer' | 'disputed' | 'false') => { if (await act({ type: 'verify', incident_id: i.id, result, note: note.trim() || undefined })) setNote('') }
  // A team chosen by hand also needs to know where to take people.
  const byHand = async (chosen = pick) => {
    const people = Math.max(1, i.people - i.rescued_count), team = free.find((x) => x.id === chosen)
    const to = team && i.lat != null && i.lng != null ? pickShelter(world, { lat: i.lat, lng: i.lng }, Math.min(people, team.capacity), i.sick > 0) : null
    if (await act({ type: 'approve', incident_id: i.id, team_id: chosen, shelter_id: to?.id ?? null, people })) setPick('')
  }
  return (
    <article className="flex min-h-0 flex-1 flex-col" aria-label={i.code}>
      <header className="flex items-start gap-3 border-b-2 border-deep px-4 py-3">
        <Icon name={DANGER_ICON[i.danger]} size={30} className="mt-1 text-deep" />
        <div className="min-w-0 flex-1"><h2 className="text-[22px] font-bold">{placeName(i, lang)}</h2><p className="text-[15px] text-soft">{n(i.code)} · {say(DANGER_LABEL[i.danger])} · {ago(i.first_report_at, Date.parse(now))}</p></div>
        <button className="grid size-11 place-items-center" onClick={onClose} aria-label={t('বন্ধ করুন', 'Close')}><Icon name="cross" /></button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <p className="flex flex-wrap gap-2"><Tag tone={lv === 'critical' ? 'red' : lv === 'high' ? 'amber' : 'grey'}>{t('অগ্রাধিকার', 'Priority')}: {say(BAND_LABEL[lv])}</Tag><Tag tone={tr === 'verified' ? 'green' : tr === 'conflicting' || tr === 'misleading' ? 'amber' : 'grey'}>{say(TRUST[tr])}</Tag>{i.verify === 'no_answer' && <Tag tone="grey">{say(VERIFY.no_answer)}</Tag>}</p>
        <dl className="grid grid-cols-4 gap-px border border-line bg-line text-center">
          {[[t('মানুষ', 'People'), `${n(i.people)}${i.people_known ? '' : '?'}`], [t('শিশু', 'Children'), n(i.children)], [t('বয়স্ক', 'Elderly'), n(i.elderly)], [t('অসুস্থ', 'Sick'), n(i.sick)]].map(([k, v]) => <div key={k} className="bg-white py-1.5"><dd className="tnum text-[22px] leading-tight font-bold">{v}</dd><dt className="thin text-[14px] text-soft">{k}</dt></div>)}
        </dl>
        <p className="text-[15px]">{t('পানি', 'Water')}: <b>{i.water_level == null ? t('অজানা', 'unknown') : say(WATER_LABEL[i.water_level])}</b> · {t('জায়গা', 'Location')}: <b>{{ home: t('নিবন্ধিত বাড়ি', 'registered home'), gps: 'GPS', landmark: (i.radius_m ?? 999) <= 100 ? t('ম্যাপে দেখানো', 'marked on the map') : t('চেনা জায়গা', 'landmark'), union: t('শুধু ইউনিয়ন', 'union only'), none: t('অজানা', 'unknown') }[i.loc_source]}</b>{i.radius_m ? ` (${t(`${n(i.radius_m)} মিটারের মধ্যে`, `within ${i.radius_m} m`)})` : ''}</p>
        <Where i={i} />
        {!i.people_known && <p className="text-[14px] text-soft">{t('মানুষের সংখ্যা কেউ জানায়নি, ৪ জন ধরা হয়েছে।', 'Nobody said how many people. We count 4.')}</p>}

        {tips.map((s) => {
          const team = world.teams.find((x) => x.id === s.team_id)!, sh = world.shelters.find((x) => x.id === s.shelter_id)
          return (
            <section key={s.team_id} className="overflow-hidden rounded border border-deep">
              <p className="bg-deep px-3 py-1.5 font-semibold text-white">{t('পরামর্শ, সিদ্ধান্ত আপনার', 'Suggestion. You decide.')}</p>
              <div className="space-y-2 p-3">
                <p className="flex items-center gap-2 text-[20px] font-bold"><Icon name={TEAM_ICON[team.kind]} size={26} />{team.name}{sh && <><Icon name="arrow" size={18} />{sh.name}</>}</p>
                <ul className="text-[15px]">{s.reasons.map((r) => <li key={r.key} className="flex gap-2"><Icon name="check" size={17} className="mt-0.5 text-leafdark" />{say(r)}</li>)}{s.warnings.map((r) => <li key={r.key} className="flex gap-2 font-semibold text-sosdark"><Icon name="alert" size={17} className="mt-0.5" />{say(r)}</li>)}</ul>
                <button className="btn btn-main w-full" disabled={busy} onClick={() => act({ type: 'approve', incident_id: i.id, team_id: s.team_id, shelter_id: s.shelter_id, people: s.people })}><Icon name="check" />{t(`${team.name} পাঠান`, `Send ${team.name}`)}</button>
                <Carry i={i} teamId={s.team_id} people={s.people} />
              </div>
            </section>
          )
        })}
        {open && offers.map((o) => { const x = free.find((k) => k.id === o.team_id)!; return <div key={o.id} className="flex flex-wrap items-center gap-3 rounded border border-line px-3 py-2.5"><p className="min-w-0 flex-1 text-[15px]"><b>{x.name}</b> {t('বলছে তারা যেতে পারবে', 'says it can go')} <span className="text-soft">· {o.by_name}, {ago(o.at, Date.parse(now))}</span></p><button className="btn btn-small" disabled={busy} onClick={() => byHand(x.id)}>{t('এই দল পাঠান', 'Send this team')}</button></div> })}
        {!tips.length && wait && <Note tone={wait.why.key === 'cannot_reach' ? 'bad' : 'info'}><b>{say(wait.why)}</b>{wait.why.key === 'all_busy' && <> {t('ঘটনাটি তালিকায় থাকবে।', 'It stays on the list.')}</>}</Note>}

        {open && (
          <section className="space-y-2">
            {(phones.length > 0 || home) && <div className="flex flex-wrap gap-2">{phones.map((p) => <Call key={p} to={p} mode={i.mode} />)}{home?.contact_phone && <Call to={home.contact_phone} mode={i.mode} label={t('জরুরি যোগাযোগ', 'Emergency contact')} />}</div>}
            {i.verify !== 'confirmed' && (
              <div className={needsCall(i) ? 'rounded border border-sos bg-blush p-3' : ''}>
                {needsCall(i) && <p className="mb-2 font-bold text-sosdark">{t('আগে ফোন করে নিশ্চিত হোন। বাতিল করবেন না।', 'Call to verify first. Do not reject it.')}</p>}
                <input className="field mb-2 !min-h-10 !py-1" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} aria-label={t('যাচাইয়ের নোট', 'Note about the check')} placeholder={t('নোট: কে কী বললেন (ইচ্ছা হলে)', 'Note: who said what (optional)')} />
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn btn-small" disabled={busy} onClick={() => check('confirmed')}>{t('নিশ্চিত', 'Confirmed')}</button>
                  <button className="btn btn-small" disabled={busy || i.verify === 'no_answer'} onClick={() => check('no_answer')}>{t('ধরেনি', 'No answer')}</button>
                  <button className="btn btn-small" disabled={busy || i.verify === 'disputed'} onClick={() => check('disputed')}>{t('তথ্যে গরমিল', 'Disputed')}</button>
                  <button className="btn btn-small btn-red" disabled={busy} onClick={() => { if (confirm(t('এটি কি নিশ্চিতভাবে ভুয়া বা ভুল?', 'Are you sure this is false or a mistake?'))) void check('false') }}>{t('ভুয়া', 'False')}</button>
                </div>
              </div>
            )}
          </section>
        )}
        {checks.length > 0 && <details className="border-t border-line"><summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t(`যাচাইয়ের ইতিহাস (${n(checks.length)})`, `History of checks (${checks.length})`)}</summary><ul className="pb-2">{checks.map((v) => <li key={v.id} className="py-1 text-[15px]"><b>{say(VERIFY[v.result])}</b> · {v.by_name} <span className="text-soft">· {ago(v.at, Date.parse(now))}</span>{v.note && <span className="block break-words">“{v.note}”</span>}</li>)}</ul></details>}
        {!open && i.status !== 'merged' && <button className="btn btn-small" disabled={busy} onClick={() => act({ type: 'reopen', incident_id: i.id })}>{t('আবার খুলুন', 'Open again')}</button>}

        <section>
          {change && <p className="mb-1 rounded bg-mist px-3 py-2 text-[15px]">{i.previous_priority != null && <b className="tnum">{n(i.previous_priority)} → {n(i.priority)}: </b>}{say(change)}</p>}
          <Why title={t('অগ্রাধিকার', 'Priority')} value={i.priority} unit={`/ ${n(100)}`} rows={i.priority_reasons} />
          <p className="pb-2 text-[14px] text-soft">{t('সম্ভাবনা × মানুষ × মারাত্মকতা ÷ যেতে সময়, অপেক্ষার জন্য বাড়তি', 'Chance × people × severity ÷ travel time, plus extra for waiting')}</p>
          <Why title={t('নির্ভরযোগ্যতা', 'Reliability')} value={i.reliability} unit={`/ ${n(100)}`} rows={i.reliability_reasons} plus />
        </section>

        <section>
          <h3 className="border-t border-line pt-3 text-[17px] font-bold">{t(`রিপোর্ট (${n(reports.length)})`, `Reports (${reports.length})`)}</h3>
          <ul>{reports.map((r) => (
            <li key={r.id} className="border-b border-line py-2 text-[15px]">
              <p className="flex gap-2 font-semibold"><span className="flex-1">{r.org_id ? (world.organizations ?? []).find((o) => o.id === r.org_id)?.name ?? say(CHANNEL.org) : say(CHANNEL[r.channel])} <span className="tnum font-normal select-all">{sosId(r.id)}</span>{r.household_code && ` · ${r.household_code}`}</span><span className="font-normal text-soft">{ago(r.created_at, Date.parse(now))}</span></p>
              {r.raw_text && <p className="break-words">“{r.raw_text}”</p>}
              {r.photo_path && <ReportPhoto id={r.id} />}
              <p className="text-[14px] text-soft">{[r.people != null && t(`${n(r.people)} জন`, `${r.people} people`), r.water_level != null && say(WATER_LABEL[r.water_level]), r.read_by === 'gemini' && t('Gemini পড়েছে', 'read by Gemini'), r.read_by === 'rules' && t('নিয়ম দিয়ে পড়া', 'read by rules'), r.match_score != null && t(`মিল ${n(Math.round(r.match_score * 100))}%`, `match ${Math.round(r.match_score * 100)}%`), r.flags.includes('copied') && t('কপি করা', 'copied text'), r.flags.includes('location_mismatch') && t('জায়গা মেলে না', 'location mismatch')].filter(Boolean).join(' · ')}</p>
              {open && reports.length > 1 && <button className="min-h-9 text-[14px] font-semibold underline" disabled={busy} onClick={() => act({ type: 'unlink', report_id: r.id })}>{t('এটি আলাদা ঘটনা', 'This is a different incident')}</button>}
            </li>
          ))}</ul>
        </section>

        {close.length > 0 && <details className="border-t border-line" open={close.some((x) => x.verdict === 'ask' || x.verdict === 'same')}>
          <summary className="flex min-h-11 cursor-pointer items-center text-[17px] font-bold">{t(`কাছের অন্য ঘটনা (${n(close.length)})`, `Other cases nearby (${close.length})`)}</summary>
          <ul className="pb-2">{close.map((x) => <li key={x.other.id} className="py-1.5 text-[15px]">
            <p><b>{n(x.other.code)}</b> · {t(`${n(Math.round(x.metres))} মিটার দূরে`, `${Math.round(x.metres)} m away`)} · {t(`মিল ${n(Math.round(x.match.score * 100))}%`, `${Math.round(x.match.score * 100)}% match`)}: <b className={x.verdict === 'ask' || x.verdict === 'same' ? 'text-warndark' : ''}>{x.verdict === 'separate' ? t('আলাদা রাখা হয়েছে', 'kept separate') : x.verdict === 'vague' ? t('জায়গা অস্পষ্ট, ফোন না করে বলা যায় না', 'the place is vague, only a call can tell') : t('একই হতে পারে, মিলিয়ে দেখুন', 'may be the same, please check')}</b></p>
            <p className="text-soft">{x.match.reasons.map((r) => say(r)).join('; ')}</p>
          </li>)}</ul>
          <p className="pb-2 text-[14px] text-soft">{t(`${n(67)}% বা বেশি মিললে নিজে জোড়া লাগে, ${n(60)}% থেকে মানুষকে জিজ্ঞেস করে।`, 'From 67% they are joined, from 60% a person is asked.')}</p>
        </details>}

        {open && (fix ? <Correct i={i} onDone={() => setFix(false)} /> : <button className="btn btn-small" onClick={() => setFix(true)}>{t('ফোনে জেনে তথ্য ঠিক করুন', 'Correct details after a call')}</button>)}
        {open && free.length > 0 && (
          <div className="flex gap-2"><select className="field !min-h-10 !py-1" aria-label={t('নিজে দল বাছুন', 'Choose a team yourself')} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">{t('নিজে দল বাছুন', 'Choose a team yourself')}</option>{free.map((x) => <option key={x.id} value={x.id}>{x.name} ({n(x.capacity)})</option>)}</select>
            <button className="btn btn-small" disabled={!pick || busy} onClick={() => byHand()}>{t('পাঠান', 'Send')}</button></div>
        )}
        {jobs.length > 0 && <section><h3 className="border-t border-line pt-3 text-[17px] font-bold">{t('দলের কাজ', 'Team tasks')}</h3>{jobs.map((a) => {
          const team = world.teams.find((x) => x.id === a.team_id), sh = world.shelters.find((x) => x.id === a.shelter_id)
          return <div key={a.id} className="border-b border-line py-2 text-[15px]"><p><b>{team?.name}</b> · {say(jobWord(a))} · {t(`${n(a.minutes)} মিনিট`, `${a.minutes} min`)}{sh && ` · ${sh.name}`}</p>{a.note === 'new_route' && <p className="font-semibold text-leafdark">{t('রাস্তা বন্ধ হওয়ায় নতুন পথ দেওয়া হয়েছে', 'New route after a road was blocked')}</p>}{a.note === 'new_shelter' && <p className="text-warndark">{t('আশ্রয়কেন্দ্র বন্ধ হওয়ায় নতুনটি দেওয়া হয়েছে', 'A new shelter was given, because the first one closed')}</p>}{a.note === 'no_shelter' && <p className="font-semibold text-sosdark">{t('আশ্রয়কেন্দ্র বন্ধ, আর কোথাও জায়গা নেই। দলকে ফোন করুন।', 'The shelter closed and no other one has room. Call the team.')}</p>}{a.note?.startsWith('declined:') && <p className="font-semibold text-sosdark">{t('দল যেতে পারেনি', 'The crew could not go')}: {say(DECLINE[a.note.slice(9) as DeclineReason] ?? { bn: '', en: '' })}</p>}{a.note === 'blocked' && <p className="font-semibold text-sosdark">{t('রাস্তা বন্ধ, দল ছেড়ে দেওয়া হয়েছে', 'Road blocked, the team was released')}</p>}<p className="text-[14px] text-soft">{t('অনুমোদন', 'Approved by')}: {a.approved_by}</p>
            {a.status === 'approved' && <Carry i={i} teamId={a.team_id} people={a.people_planned} />}
            {isActive(a) && <button className="min-h-9 text-[14px] font-semibold underline" disabled={busy} onClick={() => { if (confirm(t(`${team?.name ?? 'দল'}-কে ফিরিয়ে আনবেন? এই মানুষদের জন্য আবার দল লাগবে।`, `Call ${team?.name ?? 'the team'} back? These people will need a team again.`))) void act({ type: 'progress', assignment_id: a.id, status: 'cancelled' }) }}>{t('দলকে ফিরিয়ে আনুন', 'Call the team back')}</button>}</div>
        })}</section>}
      </div>
    </article>
  )
}
function Correct({ i, onDone }: { i: Incident; onDone: () => void }) {
  const { act, busy } = useDesk(), { t, say } = useLang(), [people, setPeople] = useState(String(i.people)), [sick, setSick] = useState(String(i.sick)), [water, setWater] = useState(i.water_level == null ? '' : String(i.water_level)), [danger, setDanger] = useState<Danger>(i.danger), [union, setUnion] = useState(''), [spot, setSpot] = useState<LatLng | null>(null), pick = usePick()
  return (
    <form className="space-y-3 bg-mist p-3" onSubmit={async (e) => {
      e.preventDefault(); const u = unionById(union)
      if (await act({ type: 'correct', incident_id: i.id, change: { people: +people || null, sick: +sick || 0, water_level: water === '' ? null : (+water as Water), danger, ...(spot ? { ...spot, radius_m: 80 } : u ? { lat: u.lat, lng: u.lng, radius_m: u.r, place_text: u.en } : {}) } })) onDone()
    }}>
      <div className="grid grid-cols-2 gap-3">
        <label><span className="label">{t('মানুষ', 'People')}</span><input className="field" type="number" min={1} max={500} value={people} onChange={(e) => setPeople(e.target.value)} /></label>
        <label><span className="label">{t('অসুস্থ', 'Sick')}</span><input className="field" type="number" min={0} max={500} value={sick} onChange={(e) => setSick(e.target.value)} /></label>
        <label><span className="label">{t('পানি', 'Water')}</span><select className="field" value={water} onChange={(e) => setWater(e.target.value)}><option value="">{t('অজানা', 'Unknown')}</option>{WATER_LABEL.map((w, k) => <option key={k} value={k}>{say(w)}</option>)}</select></label>
        <label><span className="label">{t('বিপদ', 'Danger')}</span><select className="field" value={danger} onChange={(e) => setDanger(e.target.value as Danger)}>{Object.entries(DANGER_LABEL).map(([k, v]) => <option key={k} value={k}>{say(v)}</option>)}</select></label>
      </div>
      <button type="button" className="btn btn-small w-full bg-white" onClick={() => pick(setSpot)}><Icon name="pin" size={18} />{spot ? t('জায়গা নেওয়া হয়েছে', 'Place chosen') : t('ম্যাপে চাপ দিয়ে ঠিক জায়গা দেখান', 'Tap the exact place on the map')}</button>
      <label className="block"><span className="label">{t('জায়গা ভুল হলে ইউনিয়ন', 'Union, if the place is wrong')}</span><UnionSelect id="fix-union" value={union} onChange={setUnion} /></label>
      <div className="flex gap-2"><button className="btn btn-main btn-small" disabled={busy}>{t('ঠিক করুন', 'Save')}</button><button type="button" className="btn btn-small" onClick={onDone}>{t('থাক', 'Cancel')}</button></div>
    </form>
  )
}
