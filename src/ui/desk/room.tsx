'use client'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { isActive } from '@/core/allocate'
import { needsCall } from '@/core/pipeline'
import { areaRisks } from '@/core/risk'
import type { LatLng } from '@/core/types'
import { useAgo, useLang } from '@/lib/lang'
import type { People } from '@/lib/people'
import { usePlace, useTab } from '@/lib/tab'
import { DANGER_ICON, Icon } from '../icons'
import { BottomBar, Drawer, LangSwitch, Logo, Menu, SideBar } from '../kit'
import { menuOf, PARENT } from '../nav'
import type { Line, Pin } from '../map'
import { incidentPin, roundPin, squarePin } from '../pins'
import { PickContext, useDesk } from './desk'
import { IncidentDetail, IncidentList, placeName, TEAM_ICON } from './incidents'
import { Alerts } from './alerts'
import { Country } from './country'
import { Floods } from './floods'
import { Dashboard } from './home'
import { Users, Volunteers } from './people'
import { DeskMap, Services } from './places'
import { AllSos } from './sos'
import { AreaRisks } from './areas'
import { MapFilters, NO_FILTER, passes, type MapFilter } from './filter'
import { Overview } from './overview'
import { Assets, Inbox, Log, Silence, Writing } from './panels'

const FeniMap = dynamic(() => import('../map'), { ssr: false, loading: () => <div className="h-full bg-mist" /> })
const TABS = ['home', 'map', 'sos', 'users', 'volunteers', 'incidents', 'inbox', 'silence', 'risk', 'overview', 'log', 'flood', 'alerts', 'country', 'services', 'assets', 'write'] as const
type Tab = (typeof TABS)[number]
/** These need the whole width. The others stand beside the map of the roads. */
const WIDE: Tab[] = ['home', 'map', 'sos', 'users', 'volunteers', 'flood', 'country', 'services']
/** Parts of one line of the menu. */
const GROUPS: Tab[][] = [['incidents', 'inbox', 'silence', 'risk', 'overview', 'log'], ['flood', 'alerts', 'country']]
const SHADE = { urgent: '#f3c4c0', check: '#fbe6e3', calm: '#d8f0e2', too_few: '#fff' }
const HEAT = { high: '#f3c4c0', medium: '#fbe6e3', low: '#e6f4ec' }

export type RoomState = { sel: string | null; tab: Tab; open: (id: string) => void; go: (t: Tab) => void }
/** The four tabs that matter on a first visit. The Drill keeps the others behind one button. */
const FIRST: Tab[] = ['incidents', 'inbox', 'assets', 'silence']
export function Room({ top, right, people, guide }: { top?: ReactNode; right?: ReactNode; /** The accounts, in the real control room. The Drill in the browser has none. */ people?: People; guide?: (s: RoomState) => ReactNode }) {
  const { world, plan, now, act, busy, who } = useDesk(), { t, n, say, lang } = useLang(), ago = useAgo()
  const control = who.role === 'admin' || who.role === 'operator', web = !!people, admin = who.role === 'admin', path = usePathname(), here = usePlace(path), title = menuOf(who.role).all.find((x) => x.href === (PARENT[here] ?? here)), [menu, setMenu] = useState(false)
  // Only what this person may open. The server checks the same again.
  const may = useMemo<Tab[]>(() => (!control ? ['write'] : TABS.filter((k) => k !== 'write' && (web || !['home', 'map', 'sos', 'services'].includes(k)) && ((web && admin) || (k !== 'users' && k !== 'volunteers')))), [control, web, admin])
  const [tab, setTab] = useTab<Tab>(may, !control ? 'write' : web ? 'home' : 'incidents'), [sel, setSel] = useState<string | null>(null), [focus, setFocus] = useState<LatLng | null>(null), [asMap, setAsMap] = useState(false), [all, setAll] = useState(!guide)
  const cb = useRef<((p: LatLng) => void) | null>(null), [picking, setPicking] = useState(false)
  const pick = useCallback((f: (p: LatLng) => void) => { cb.current = f; setPicking(true); setAsMap(true) }, [])
  const open = useCallback((id: string) => { setSel(id); setTab('incidents'); const i = world.incidents.find((x) => x.id === id); if (i?.lat != null) setFocus({ lat: i.lat, lng: i.lng! }) }, [world.incidents, setTab])

  const live = useMemo(() => world.incidents.filter((i) => i.status === 'open' || i.status === 'assigned'), [world.incidents])
  const [filter, setFilter] = useState<MapFilter>(NO_FILTER), placed = useMemo(() => live.filter((i) => i.lat != null), [live]), shown = useMemo(() => placed.filter((i) => i.id === sel || passes(filter, i)), [placed, filter, sel])
  const pins = useMemo<Pin[]>(() => [
    ...world.shelters.filter((s) => filter.layers.shelter && s.status === 'open').map((s): Pin => ({ id: s.id, kind: 'shelter', lat: s.lat, lng: s.lng, html: squarePin('shelter', '#014c2b'), label: `${s.name}: ${Math.max(0, s.capacity - s.occupied - s.reserved)} ${t('জায়গা খালি', 'places free')}` })),
    ...world.water_levels.filter(() => filter.layers.river).map((s): Pin => ({ id: s.id, kind: 'river', lat: s.lat, lng: s.lng, html: squarePin('drop', s.level_m >= s.danger_m ? '#d93636' : '#2b7ba6'), label: `${s.station}: ${s.level_m} m` })),
    ...world.road_blocks.filter((b) => filter.layers.block && !b.cleared_at).map((b): Pin => ({ id: b.id, kind: 'block', lat: b.lat, lng: b.lng, radius: b.radius_m, tone: '#d93636', html: roundPin('block', '#d93636', true), label: `${t('বন্ধ', 'Blocked')}: ${b.label}` })),
    ...shown.map((i): Pin => { const grave = i.danger === 'drowning' || i.danger === 'building' || (i.water_level ?? 0) >= 4; return { id: i.id, kind: 'incident', lat: i.lat!, lng: i.lng!, radius: i.radius_m ?? undefined, tone: grave ? '#d93636' : '#014c2b', selected: i.id === sel, html: incidentPin(DANGER_ICON[i.danger], n(i.priority), grave ? '#d93636' : '#014c2b', i.id === sel, needsCall(i)), label: `${i.code} ${placeName(i, lang)}`, onClick: () => { setSel(i.id); setTab('incidents'); setAsMap(false) } } }),
    ...world.teams.filter((x) => filter.layers.team && x.status !== 'offline').map((x): Pin => ({ id: x.id, kind: 'team', lat: x.lat, lng: x.lng, html: roundPin(TEAM_ICON[x.kind], x.status === 'busy' ? '#25865a' : '#014c2b', x.status === 'busy'), label: `${x.name} (${x.status === 'busy' ? t('কাজে', 'on task') : t('খালি', 'free')})` })),
  ], [world, shown, filter.layers, sel, lang, n, t])
  const lines = useMemo<Line[]>(() => [
    ...world.assignments.filter((a) => isActive(a) && a.status !== 'arrived' && a.route.length > 1).map((a): Line => ({ id: a.id, pts: a.route, tone: 'active' })),
    ...plan.suggestions.filter((s) => s.incident_id === sel).map((s): Line => ({ id: s.team_id, pts: s.route, tone: 'plan' })),
  ], [world.assignments, plan, sel])
  const areas = useMemo(() => areaRisks(world, now), [world, now])
  const shade = useMemo(() => (tab === 'risk' ? Object.fromEntries(areas.map((a) => [a.union_id, HEAT[a.level]])) : tab === 'silence' ? Object.fromEntries(world.area_status.map((a) => [a.union_id, SHADE[a.level]])) : undefined), [tab, areas, world.area_status])

  const sum = (l: typeof live) => l.reduce((s, i) => s + Math.max(0, i.people - i.rescued_count), 0), wait = sum(live.filter((i) => !needsCall(i))), unsure = sum(live.filter(needsCall)), saved = world.incidents.reduce((s, i) => s + (i.status === 'merged' ? 0 : i.rescued_count), 0)
  const oldest = live.filter((i) => i.status === 'open').reduce<string | null>((m, i) => (!m || i.first_report_at < m ? i.first_report_at : m), null)
  const inbox = world.reports.filter((r) => r.status === 'review' || r.status === 'person').length + world.sms_messages.filter((s) => s.status === 'person').length
  const quiet = world.area_status.filter((a) => a.level === 'urgent').length
  const tabs: [Tab, string, string, number][] = !control ? [['write', 'sms', t('রিপোর্ট লিখুন', 'Write a report'), 0]] : [
    ['incidents', 'map', t('ঘটনা', 'Incidents'), live.length], ['country', 'globe', t('সারা বাংলাদেশ', 'All Bangladesh'), 0], ['overview', 'chart', t('সারাংশ', 'Overview'), 0], ['inbox', 'sms', t('ইনবক্স', 'Inbox'), inbox], ['assets', 'boat', t('দল ও ত্রাণ', 'Teams & supplies'), 0], ['risk', 'alert', t('এলাকার ঝুঁকি', 'Area risk'), areas.filter((a) => a.level === 'high').length], ['silence', 'quiet', t('নীরব এলাকা', 'Quiet areas'), quiet], ['flood', 'drop', t('প্লাবিত এলাকা', 'Flooded areas'), (world.flood_marks ?? []).filter((f) => !f.ended_at).length], ['alerts', 'bell', t('সতর্কতা', 'Alerts'), (world.public_alerts ?? []).filter((a) => a.ends_at > now).length], ['log', 'list', t('খাতা', 'Log'), 0],
  ]
  const group = GROUPS.find((g) => g.includes(tab)), row = web ? (group ? tabs.filter(([k]) => group.includes(k)).sort((a, b) => group.indexOf(a[0]) - group.indexOf(b[0])) : []) : tabs.filter(([k]) => all || FIRST.includes(k) || k === tab), wide = WIDE.includes(tab)
  const go = (k: Tab) => { setTab(k); setAsMap(false); if (k !== 'incidents') setSel(null) }
  return (
    <PickContext.Provider value={pick}>
      <div className={`flex h-dvh flex-col overflow-hidden bg-white ${web ? 'pb-[var(--nav)] md:pb-0 md:pl-[92px] xl:pl-[244px]' : ''}`}>
        {web && <><SideBar /><BottomBar /><Drawer open={menu} onClose={() => setMenu(false)}><Menu onGo={() => setMenu(false)} /></Drawer></>}
        {top}
        <header className="flex items-center gap-x-4 border-b border-line px-3 py-1.5 max-md:gap-x-2">
          {web ? <><button type="button" className="btn-icon press md:!hidden" aria-label={t('মেনু', 'Menu')} aria-expanded={menu} onClick={() => setMenu(true)}><Icon name="menu" /></button><p className="shrink-0 text-[19px] font-semibold max-sm:hidden md:pl-2">{title && t(title.bn, title.en)}</p></> : <>
            <Link href="/" aria-label="ResQNet" className="shrink-0"><Logo h={46} /></Link>
            <Link href="/" className="btn btn-small shrink-0 max-md:!px-2.5" aria-label={t('হোম পাতায় ফিরুন', 'Back to the home page')}><Icon name="home" size={18} /><span>{t('হোম', 'Home')}</span></Link>
            <p className="shrink-0 rounded-sm border border-deep px-2.5 py-0.5 font-bold">{t('মহড়া', 'Drill')}</p></>}
          <dl className={`thin hidden flex-1 items-center gap-6 ${web && wide ? '' : 'lg:flex'}`}>
            {([[t('জন অপেক্ষায়', 'people waiting'), n(wait), wait > 0], [t('জনের খবর যাচাই বাকি', 'people not yet checked'), n(unsure), false], [t('জন উদ্ধার', 'rescued'), n(saved), false], [t('দল খালি', 'teams free'), n(world.teams.filter((x) => x.status === 'free').length), false]] as const).map(([k, v, hot]) => <div key={k} className="flex items-baseline gap-1.5"><dd className={`tnum text-[27px] leading-none font-bold ${hot ? 'text-sosdark' : 'text-deep'}`}>{v}</dd><dt className="text-[15px]">{k}</dt></div>)}
            {oldest && <p className="text-[15px]">{t('সবচেয়ে বেশি অপেক্ষা:', 'Longest wait:')} <b>{ago(oldest, Date.parse(now))}</b></p>}
          </dl>
          <div className={`flex items-center gap-1 ${right ? 'max-md:flex-1 max-md:justify-between' : ''} md:ml-auto`}>{right}<LangSwitch short={!!right} /></div>
        </header>
        {(row.length > 0 || !wide) && <nav aria-label={t('কন্ট্রোল রুম মেনু', 'Control room menu')} className="thin flex shrink-0 overflow-x-auto border-b border-line">
          {row.map(([k, icon, l, c]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)} className={`flex min-h-11 shrink-0 items-center gap-2 px-4 font-semibold border-b-[3px] ${tab === k ? 'border-deep text-deep' : 'border-transparent text-soft hover:bg-mist hover:text-ink'}`}><Icon name={icon} size={19} />{l}{c > 0 && <span className={`tnum rounded-sm px-1.5 text-[14px] leading-5 ${tab === k ? 'bg-pale text-deep' : k === 'inbox' || k === 'silence' ? 'bg-sos text-white' : 'bg-pale'}`}>{n(c)}</span>}</button>)}
          {!web && !all && <button className="flex min-h-11 shrink-0 items-center gap-1.5 px-4 font-semibold text-soft hover:text-ink" onClick={() => setAll(true)}><Icon name="plus" size={17} />{t('আরও', 'More')}</button>}
          <button className={`ml-auto flex min-h-11 shrink-0 items-center gap-2 px-4 font-semibold text-deep lg:hidden ${wide ? 'hidden' : ''}`} aria-pressed={asMap} onClick={() => setAsMap(!asMap)}><Icon name={asMap ? 'list' : 'map'} size={19} />{asMap ? t('তালিকা', 'List') : t('ম্যাপ', 'Map')}</button>
        </nav>}
        {guide?.({ sel, tab, open: (id) => { setAsMap(false); open(id) }, go })}
        <div className="relative flex min-h-0 flex-1">
          {tab === 'country' ? <Country onOpen={open} /> : tab === 'flood' ? <Floods /> : tab === 'home' ? <Dashboard all={people!} open={open} /> : tab === 'map' ? <DeskMap open={open} /> : tab === 'sos' ? <AllSos open={open} /> : tab === 'services' ? <Services /> : tab === 'users' ? <Users all={people!} /> : tab === 'volunteers' ? <Volunteers all={people!} /> : <>
          <section className={`${asMap ? 'hidden lg:flex' : 'flex'} ${sel && tab === 'incidents' ? 'max-lg:hidden' : ''} min-h-0 w-full shrink-0 flex-col border-line lg:w-[390px] lg:border-r`}>
            {tab === 'incidents' && plan.moves.length > 0 && <div className="border-b-2 border-deep bg-pale px-3 py-2.5">{plan.moves.slice(0, 2).map((m) => { const team = world.teams.find((x) => x.id === m.team_id), to = world.incidents.find((x) => x.id === m.to); return <div key={m.assignment_id} className="py-1"><p className="leading-snug"><b>{t(`${team?.name}-কে সরাবেন?`, `Move ${team?.name}?`)}</b> {n(say(m.reason))}</p><div className="mt-1.5 flex gap-2"><button className="btn btn-main btn-small" disabled={busy} onClick={() => act({ type: 'move_team', assignment_id: m.assignment_id, incident_id: m.to })}><Icon name="swap" size={18} />{t('সরান', 'Move')}</button><button className="btn btn-small" onClick={() => open(m.to)}>{to && placeName(to, lang)}</button></div></div> })}</div>}
            {tab === 'incidents' && <IncidentList selected={sel} onSelect={open} />}
            {tab === 'inbox' && <Inbox onOpen={open} />}
            {tab === 'assets' && <Assets />}
            {tab === 'risk' && <AreaRisks areas={areas} onOpen={open} onLook={setFocus} />}
            {tab === 'silence' && <Silence />}
            {tab === 'log' && <Log />}
            {tab === 'overview' && <Overview />}
            {tab === 'alerts' && <Alerts />}
            {tab === 'write' && <Writing />}
          </section>
          <div className={`${asMap ? 'block' : 'hidden lg:block'} relative min-w-0 flex-1`}>
            <FeniMap className="h-full" free group pins={pins} lines={lines} shade={shade} focus={focus} onPick={picking ? (p) => { cb.current?.(p); setPicking(false); setAsMap(false) } : undefined} />
            {picking && <div className="absolute inset-x-3 top-3 z-[600] flex items-center gap-3 rounded bg-white px-4 py-3 font-bold shadow-2 sm:right-auto" role="status"><Icon name="pin" />{t('ম্যাপে জায়গাটিতে চাপ দিন', 'Tap the place on the map')}<button className="min-h-9 px-2 underline" onClick={() => { setPicking(false); setAsMap(false) }}>{t('থাক', 'Cancel')}</button></div>}
            {!picking && <><Key /><MapFilters value={filter} set={setFilter} shown={shown.length} total={placed.length} /></>}
          </div>
          {sel && tab === 'incidents' && <aside className={`${asMap ? 'hidden lg:flex' : 'flex'} min-h-0 w-full shrink-0 flex-col border-line bg-white lg:w-[410px] lg:border-l`}><IncidentDetail key={sel} id={sel} onClose={() => setSel(null)} /></aside>}
          </>}
        </div>
        {!control && <p className="border-t border-line px-3 py-1 text-[14px] text-soft">{t('এই অ্যাকাউন্ট দিয়ে রিপোর্ট লিখতে ও পরিবার নিবন্ধন করতে পারবেন।', 'With this account you can write reports and register homes.')} <Link className="font-semibold underline" href="/register">{t('পরিবার নিবন্ধন', 'Register a home')}</Link></p>}
      </div>
    </PickContext.Provider>
  )
}
function Key() {
  const { t } = useLang(), [on, set] = useState(false)
  const row = (html: string, l: string) => <li className="flex items-center gap-3"><span className="relative block h-9 w-14" aria-hidden><span className="absolute top-1/2 left-1/2" dangerouslySetInnerHTML={{ __html: html }} /></span>{l}</li>
  return (
    <div className="absolute bottom-3 left-3 z-[500]">
      {on && <ul className="mb-2 space-y-1 rounded bg-white p-3 shadow-2 text-[15px]">
        {row(incidentPin('drop', '92', '#d93636', false, false).replace('translate(-50%,-100%)', 'translate(-50%,-50%)'), t('মারাত্মক ঘটনা, অগ্রাধিকার নম্বরসহ', 'Severe incident with its priority'))}
        {row(incidentPin('people', '41', '#014c2b', false, true).replace('translate(-50%,-100%)', 'translate(-50%,-50%)'), t('ফাঁকা ঘর: আগে ফোন করে নিশ্চিত হোন', 'Hollow: call to verify first'))}
        {row(roundPin('boat', '#014c2b'), t('খালি দল', 'Free team'))}{row(roundPin('boat', '#25865a', true), t('কাজে থাকা দল', 'Team on a task'))}{row(squarePin('shelter', '#014c2b'), t('আশ্রয়কেন্দ্র', 'Shelter'))}{row(roundPin('block', '#d93636', true), t('বন্ধ রাস্তা', 'Blocked road'))}
        <li className="text-[14px] text-soft">{t('ভাঙা গোল দাগ: জায়গাটি কতটা অনিশ্চিত', 'Dashed circle: how uncertain the place is')}</li>
      </ul>}
      <button className="btn btn-small" aria-expanded={on} onClick={() => set(!on)}>{t('চিহ্নের মানে', 'Map key')}</button>
    </div>
  )
}
