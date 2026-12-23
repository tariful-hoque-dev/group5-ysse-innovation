'use client'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { isMobile, packFamily, readFamily, showPhone, type FamilyKey } from '@/core/citizen'
import { unionById } from '@/core/geo'
import { newId } from '@/core/id'
import { useAgo, useLang } from '@/lib/lang'
import { kvGet, kvSet, myHome, type LastSay, type Member, type MyHome } from '@/lib/store'
import { useMode } from '@/lib/usemode'
import Link from 'next/link'
import { Icon } from '@/ui/icons'
import { Bones, DrillBar, Empty, Note, Row, Section, Shell, Tag } from '@/ui/kit'
import { Ask, Sheet } from '@/ui/sheet'

const BLANK: Member = { id: '', name: '', relation: '', phone: '' }
export default function Family() {
  const { t, n, lang } = useLang(), ago = useAgo(), [mode, ready] = useMode(), q = mode === 'drill' ? '?mode=drill' : ''
  const [home, setHome] = useState<MyHome | null | undefined>(), [last, setLast] = useState<LastSay | null>(null), [people, setPeople] = useState<Member[]>([]), [edit, setEdit] = useState<Member | null>(null), [gone, setGone] = useState<Member | null>(null)
  const [share, setShare] = useState(false), [img, setImg] = useState(''), [join, setJoin] = useState<FamilyKey | null>(null), [bad, setBad] = useState(false), [full, setFull] = useState(false)
  useEffect(() => { if (ready) void Promise.all([myHome(mode), kvGet<LastSay>(`last:${mode}`), kvGet<Member[]>('members')]).then(([h, l, m]) => { setHome(h ?? null); setLast(l ?? null); setPeople(m ?? []) }) }, [mode, ready])
  // Another phone of the same family opened our QR. The key sits after #, so it is never sent to a server.
  useEffect(() => {
    const read = () => { const k = location.hash.slice(1); if (!k) return; history.replaceState(null, '', location.pathname + location.search); const f = readFamily(k); setBad(!f); if (f) setJoin(f) }
    read(); addEventListener('hashchange', read); return () => removeEventListener('hashchange', read)
  }, [])
  useEffect(() => { if (share && home) void QRCode.toDataURL(`${location.origin}/family#${packFamily(home)}`, { errorCorrectionLevel: 'M', margin: 2, width: 560, color: { dark: '#182433', light: '#ffffff' } }).then(setImg) }, [share, home])
  const keep = async (list: Member[]) => { setPeople(list); await kvSet('members', list).then(() => setFull(false), () => setFull(true)) }
  const u = home && unionById(home.union_id), safe = last?.answer === 'safe'
  return (
    <Shell title={t('পরিবার', 'Family')} wide>
      {mode === 'drill' && <DrillBar text={t('মহড়ার পরিবার', 'Drill family')} />}
      {bad && <div className="mb-4"><Note tone="bad">{t('এই QR কোডটি ঠিক নেই। পরিবারের ফোন থেকে আবার দেখান।', 'This QR code is not correct. Show it again from the family’s phone.')}</Note></div>}
      {full && <div className="mb-4"><Note tone="bad">{t('ফোনে জায়গা নেই, তাই এই পরিবর্তন রাখা যায়নি। পাতা বন্ধ করলে হারিয়ে যাবে।', 'The phone has no room, so this change is not saved. It is lost when the page closes.')}</Note></div>}
      {home === undefined && <Bones />}
      {home === null && <Empty icon="family" title={t('পরিবার এখনো নিবন্ধন করা হয়নি', 'Your family is not registered yet')} text={t('একবার নিবন্ধন করলে বিপদে শুধু ছোট একটি আইডি পাঠালেই কন্ট্রোল রুম জানবে কে, কতজন, কোথায়।', 'Register once. In danger, one short ID tells the control room who, how many and where.')}><Link className="btn btn-main w-full" href={`/register${q}`}>{t('পরিবার নিবন্ধন করুন', 'Register your family')}</Link></Empty>}
      <div className={`grid grid-cols-1 items-start ${home === null ? 'mt-5' : ''} gap-x-6 gap-y-5 lg:grid-cols-2`}>
        {home && <div className="space-y-5">
          <section className="card p-4">
            <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="truncate text-[19px] font-bold">{home.name || t('আমার পরিবার', 'My family')}</h2><p className="text-[15px] text-soft">{t(`${n(home.people)} জন`, `${home.people} people`)}{u && ` · ${lang === 'bn' ? u.bn : u.en}`}</p></div>{last && <Tag tone={safe ? 'green' : last.answer === 'help' ? 'red' : 'amber'}>{safe ? t('নিরাপদ', 'Safe') : last.answer === 'help' ? t('সাহায্য চেয়েছেন', 'Asked for help') : t('পানি বাড়ছে', 'Water rising')}</Tag>}</div>
            <div className="mt-4 flex items-center gap-3 rounded-sm bg-mist px-4 py-3"><div className="flex-1"><p className="text-[14.5px] text-soft">{t('পরিবারের আইডি', 'Family ID')}</p><p className="tnum text-[28px] leading-tight font-bold tracking-wide text-deep select-all">{home.code}</p></div><button className="btn btn-small" onClick={() => setShare(true)}><Icon name="qr" size={20} />{t('QR দেখান', 'Show QR')}</button></div>
            {(home.children || home.elderly || home.sick) ? <p className="mt-3 text-[15px]">{[home.children && t(`${n(home.children)} শিশু`, `${home.children} children`), home.elderly && t(`${n(home.elderly)} বয়স্ক`, `${home.elderly} elderly`), home.sick && t(`${n(home.sick)} অসুস্থ`, `${home.sick} sick`)].filter(Boolean).join(' · ')}</p> : null}
            <p className="mt-3 border-t border-line pt-3 text-[15px] text-soft">{last ? `${t('শেষ জানিয়েছেন', 'Last answer')} ${ago(last.at)}` : t('এখনো জানানো হয়নি পরিবার কেমন আছে', 'You have not told us yet how your family is')}</p>
            <Link className="btn btn-main mt-3 w-full" href={`/check${q}`}><Icon name="shield" />{t('অবস্থা জানান', 'Update your status')}</Link>
          </section>
          <Section title={t('নেটওয়ার্ক না থাকলে', 'With no internet')}><div className="card px-4 py-3.5"><p className="text-[15px]">{t('আইডিটি দেয়ালে বা কাগজে লিখে রাখুন। যেকোনো ফোন থেকে শুধু লিখুন:', 'Write the ID on a wall or on paper. From any phone, type only this:')}</p><p className="tnum mt-1.5 text-[19px] font-bold select-all">{mode === 'drill' ? 'DRILL ' : ''}SOS {home.code}</p></div></Section>
        </div>}
        {home !== undefined && <div className="space-y-5">
          <Section title={t('পরিবারের মানুষ', 'Family members')} note={t('নাম ও নম্বর শুধু এই ফোনে থাকে', 'Names and numbers stay on this phone only')} action={<button className="press flex min-h-11 items-center gap-1.5 rounded-sm px-2 text-[15px] font-semibold text-deep" onClick={() => setEdit(BLANK)}><Icon name="plus" size={18} />{t('যোগ করুন', 'Add')}</button>}>
            {people.length ? <div className="card rows">{people.map((m) => <div key={m.id} className="flex min-h-[64px] items-center gap-3 px-4 py-2"><span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-pale text-[17px] font-bold text-deep">{[...new Intl.Segmenter(lang).segment(m.name)][0]?.segment.toUpperCase()}</span><button className="min-h-11 min-w-0 flex-1 text-left leading-snug" onClick={() => setEdit(m)}><span className="block truncate font-medium">{m.name}</span><span className="tnum block truncate text-[14.5px] text-soft">{[m.relation, m.phone && n(showPhone(m.phone))].filter(Boolean).join(' · ')}</span></button>{m.phone && <a className="btn-icon press text-deep" href={`tel:${m.phone}`} aria-label={t(`${m.name} কে ফোন`, `Call ${m.name}`)}><Icon name="phone" /></a>}</div>)}</div>
              : <div className="card px-4 py-5 text-soft">{t('বাবা-মা, ভাই-বোনের নম্বর রাখুন। বিপদে এক চাপে ফোন করতে পারবেন।', 'Keep the numbers of your parents, brothers and sisters. In danger you can call with one tap.')}</div>}
          </Section>
          <Section title={t('জরুরি যোগাযোগ', 'Emergency contacts')}><div className="card rows">
            {home?.contact_phone && <Row icon="user" title={home.contact_name || t('পরিবারের যোগাযোগ', 'Family contact')} text={<span className="tnum">{n(showPhone(home.contact_phone))}</span>} href={`tel:${home.contact_phone}`} end={<Icon name="phone" className="text-deep" />} />}
            <Row icon="alert" tone="text-sosdark" title={t('জাতীয় জরুরি সেবা', 'National emergency service')} text={t('পুলিশ, ফায়ার সার্ভিস, অ্যাম্বুলেন্স', 'Police, fire service, ambulance')} href="tel:999" end={<b className="tnum text-[18px]">{n(999)}</b>} />
            <Row icon="drop" title={t('দুর্যোগের আগাম বার্তা', 'Disaster early warning')} text={t('ফোন করে শুনুন, বিনা খরচে', 'Listen by phone, free of charge')} href="tel:1090" end={<b className="tnum text-[18px]">{n(1090)}</b>} />
          </div></Section>
        </div>}
      </div>
      <Sheet open={share} onClose={() => setShare(false)} title={t('পরিবারের QR', 'Family QR')}>
        <p className="text-soft">{t('পরিবারের আরেকটি ফোনের ক্যামেরা দিয়ে স্ক্যান করুন। তখন ওই ফোন থেকেও একই আইডিতে SOS আর খবর পাঠানো যাবে।', 'Scan with the camera of another phone in the family. That phone can then send an SOS and updates with the same ID.')}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {img && <img src={img} alt={t('পরিবারের QR কোড', 'Family QR code')} className="mx-auto my-4 w-full max-w-[280px]" />}
        <Note>{t('শুধু নিজের পরিবারকে দেখান। যার কাছে এটি আছে, সে আপনার পরিবারের হয়ে খবর পাঠাতে পারবে।', 'Show it only to your own family. Whoever has it can send updates in your family’s name.')}</Note>
      </Sheet>
      <Sheet open={!!join} onClose={() => setJoin(null)} title={t('এই পরিবারে যোগ দেবেন?', 'Join this family?')}>
        {join && <><div className="rounded-sm bg-mist px-4 py-3"><p className="text-[18px] font-bold">{join.name}</p><p className="tnum text-soft">{join.code} · {t(`${n(join.people)} জন`, `${join.people} people`)}{join.mode === 'drill' && ` · ${t('মহড়া', 'Drill')}`}</p></div>
          {home && home.code !== join.code && <div className="mt-3"><Note tone="bad">{t(`এই ফোনে এখন ${home.code} আছে। যোগ দিলে সেটি এই ফোন থেকে সরে যাবে।`, `This phone now has ${home.code}. Joining removes it from this phone.`)}</Note></div>}
          <div className="mt-4 grid grid-cols-2 gap-3"><button className="btn" onClick={() => setJoin(null)}>{t('থাক', 'Cancel')}</button><button className="btn btn-main" onClick={async () => { const pos = unionById(join.union_id), h: MyHome = { ...join, lat: null, lng: null, union_id: pos?.id ?? '', joined: true }; await kvSet(`home:${join.mode}`, h); if (join.mode !== mode) location.assign(join.mode === 'drill' ? '/family?mode=drill' : '/family'); else { setHome(h); setJoin(null) } }}>{t('যোগ দিন', 'Join')}</button></div></>}
      </Sheet>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('তথ্য বদলান', 'Edit details') : t('পরিবারের মানুষ যোগ', 'Add a family member')}>
        {edit && <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const m = { ...edit, name: edit.name.trim() }; if (!m.name) return; void keep(m.id ? people.map((x) => (x.id === m.id ? m : x)) : [...people, { ...m, id: newId() }]); setEdit(null) }}>
          <div><label className="label" htmlFor="m-name">{t('নাম', 'Name')}</label><input id="m-name" className="field" required maxLength={60} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
          <div><label className="label" htmlFor="m-rel">{t('সম্পর্ক', 'Relation')}</label><input id="m-rel" className="field" maxLength={40} placeholder={t('যেমন: মা', 'For example: mother')} value={edit.relation} onChange={(e) => setEdit({ ...edit, relation: e.target.value })} /></div>
          <div><label className="label" htmlFor="m-phone">{t('ফোন নম্বর', 'Phone number')}</label><input id="m-phone" className="field tnum" inputMode="tel" maxLength={20} placeholder="01XXX-XXXXXX" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />{edit.phone && !isMobile(edit.phone) && <p className="mt-1 text-[14.5px] text-warndark">{t('নম্বরটি আরেকবার দেখুন', 'Check the number once more')}</p>}</div>
          <div className="flex gap-3">{edit.id && <button type="button" className="btn btn-red" onClick={() => { setGone(edit); setEdit(null) }}><Icon name="trash" size={20} />{t('মুছুন', 'Delete')}</button>}<button className="btn btn-main flex-1">{t('রাখুন', 'Save')}</button></div>
        </form>}
      </Sheet>
      <Ask open={!!gone} onClose={() => setGone(null)} title={t('মুছে ফেলবেন?', 'Delete this person?')} text={gone?.name ?? ''} yes={t('মুছুন', 'Delete')} onYes={() => void keep(people.filter((x) => x.id !== gone?.id))} />
    </Shell>
  )
}
