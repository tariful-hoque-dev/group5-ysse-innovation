'use client'
import { useState } from 'react'
import { KIND_LABEL } from '@/core/supplies'
import type { Resource } from '@/core/types'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { Note, Stepper } from '../kit'
import { useDesk } from './desk'

/** The stock: how much there is and who has it. A new count is saved with one press, and the store never gives out more than it has. */
export function Stock() {
  const { world } = useDesk(), { t } = useLang()
  if (!world.resources.length) return <p className="text-soft">{t('এখনো কোনো ত্রাণ বা সরঞ্জাম লেখা হয়নি।', 'No supplies have been entered yet.')}</p>
  return <ul className="border-b border-line">{world.resources.map((r) => <Item key={r.id} r={r} />)}</ul>
}
function Item({ r }: { r: Resource }) {
  const { world, act, busy } = useDesk(), { t, n, say } = useLang(), team = world.teams.find((x) => x.id === r.team_id)
  // `count` is what is typed here and not saved yet. It is forgotten when the number changes somewhere else.
  const [count, setCount] = useState<{ from: number; to: number } | null>(null), [give, setGive] = useState<{ to: string; qty: number } | null>(null), to = count && count.from === r.qty ? count.to : r.qty, changed = to !== r.qty
  const most = r.qty, qty = give ? Math.min(give.qty, most) : 0
  return (
    <li className="border-t border-line py-2">
      <div className="[&>div]:border-0 [&>div]:pb-0"><Stepper label={r.name} value={to} max={100000} low={t('এর নিচে নামে না, মজুদ শেষ।', 'It cannot go below zero. There is none left.')} onChange={(x) => setCount({ from: r.qty, to: x })} /></div>
      <p className="flex flex-wrap items-center gap-x-2 text-[15px] text-soft"><span className="min-w-0 flex-1">{say(KIND_LABEL[r.kind])} · {team?.name ?? t('গুদাম', 'Store')}{r.qty === 0 && <b className="text-sosdark"> · {t('শেষ', 'Out of stock')}</b>}</span>
        {!r.team_id && r.qty > 0 && !changed && world.teams.length > 0 && <button type="button" className="min-h-11 font-semibold text-deep underline" aria-expanded={!!give} onClick={() => setGive(give ? null : { to: '', qty: 1 })}>{t('দলকে দিন', 'Give to a team')}</button>}</p>
      {changed && <div className="mt-1 flex items-center gap-2.5 bg-mist px-3 py-2" role="status"><span className="tnum flex-1 text-[15px]">{n(r.qty)} → <b>{n(to)}</b> {t('এখনো সেভ হয়নি', 'not saved yet')}</span><button type="button" className="btn btn-main btn-small" disabled={busy} onClick={async () => { if (await act({ type: 'resource', row: { id: r.id, qty: to } })) setCount(null) }}>{t('সেভ করুন', 'Save')}</button><button type="button" className="btn btn-small" onClick={() => setCount(null)}>{t('থাক', 'Cancel')}</button></div>}
      {give && !changed && r.qty > 0 && <form className="mt-1 space-y-2.5 bg-mist p-3" onSubmit={async (e) => { e.preventDefault(); if (await act({ type: 'issue', resource_id: r.id, team_id: give.to, qty })) setGive(null) }}>
        <label className="block"><span className="label">{t('কোন দলকে', 'Which team')}</span><select className="field" required value={give.to} onChange={(e) => setGive({ ...give, to: e.target.value })}><option value="">{t('দল বেছে নিন', 'Choose a team')}</option>{world.teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <Stepper label={t('কতটি', 'How many')} value={qty} min={1} max={most} onChange={(x) => setGive({ ...give, qty: x })} low={t('অন্তত ১টি দিতে হবে।', 'Give at least 1.')} high={t(`গুদামে আছে ${n(most)}টি, এর বেশি দেওয়া যায় না।`, `The store has ${most}. More than that cannot be given.`)} />
        {most - qty === 0 && <Note>{t('সব দিয়ে দিলে গুদামে আর কিছু থাকবে না।', 'After this the store will have none left.')}</Note>}
        <div className="flex gap-2.5"><button className="btn btn-main btn-small" disabled={busy || !give.to}><Icon name="check" size={18} />{t('দিন', 'Give')}</button><button type="button" className="btn btn-small" onClick={() => setGive(null)}>{t('থাক', 'Cancel')}</button></div>
      </form>}
    </li>
  )
}
