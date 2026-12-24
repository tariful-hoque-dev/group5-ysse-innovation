'use client'
import { peopleLeft } from '@/core/allocate'
import { KIND_LABEL, loadFor } from '@/core/supplies'
import type { Incident } from '@/core/types'
import { useLang } from '@/lib/lang'
import { useDesk } from './desk'

/** What a crew should carry for this case, and one press to hand it out from the store. */
export function Carry({ i, teamId, people }: { i: Incident; teamId: string; people?: number }) {
  const { world, act, busy } = useDesk(), { t, n, say } = useLang(), rows = loadFor(world, i, teamId, people ?? Math.max(1, peopleLeft(world, i)))
  if (!rows.length) return null
  return (
    <details className="border-t border-line pt-1.5"><summary className="flex min-h-9 cursor-pointer items-center text-[15px] font-semibold">{t('সাথে কী নেবে', 'What to carry')}{rows.some((r) => r.give > 0 || r.short > 0) && <span className="ml-2 text-[14px] font-medium text-soft">{t('কিছু বাকি', 'something is missing')}</span>}</summary>
      <ul className="pb-1">{rows.map((r) => <li key={r.kind} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-[15px]"><span className="min-w-0 flex-1">{say(KIND_LABEL[r.kind])}: <b className="tnum">{n(Math.min(r.has, r.need))}/{n(r.need)}</b>{r.short > 0 && <span className="text-sosdark"> · {t(`গুদামেও ${n(r.short)} কম`, `${r.short} short in the store too`)}</span>}</span>
        {r.give > 0 && r.from && <button className="btn btn-small !min-h-9" disabled={busy} onClick={() => act({ type: 'issue', resource_id: r.from!.id, team_id: teamId, qty: r.give })}>{t(`গুদাম থেকে ${n(r.give)} দিন`, `Give ${r.give} from the store`)}</button>}</li>)}</ul></details>
  )
}
