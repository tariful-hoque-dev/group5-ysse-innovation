'use client'
import { useState } from 'react'
import { unionById } from '@/core/geo'
import type { AreaRisk } from '@/core/risk'
import type { LatLng } from '@/core/types'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'
import { useDesk } from './desk'

const LEVEL = { high: { bn: 'বেশি ঝুঁকি', en: 'High risk' }, medium: { bn: 'মাঝারি', en: 'Medium' }, low: { bn: 'কম', en: 'Low' } }
/** Which neighbourhood needs attention first, with the reasons. A hint for people, never an order to a boat. */
export function AreaRisks({ areas, onOpen, onLook }: { areas: AreaRisk[]; onOpen: (id: string) => void; onLook: (p: LatLng) => void }) {
  const { world } = useDesk(), { t, n, say, lang } = useLang(), [area, setArea] = useState('')
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <h2 className="text-[22px] font-extrabold text-deep">{t('কোন এলাকায় আগে নজর দেবেন', 'Where to look first')}</h2>
      <p className="mb-3 text-[15px] text-soft">{t('অপেক্ষায় থাকা মানুষ, নদীর পানি আর চুপ থাকা পরিবার মিলিয়ে। নৌকা যায় শুধু আলাদা ঘটনায়, আপনার অনুমোদনে।', 'From people waiting, the river level and quiet homes. A boat goes only to a single incident, after your approval.')}</p>
      {!areas.length && <p className="border-t border-line py-4 text-soft">{t('এখন কোনো এলাকায় খোলা ঘটনা নেই।', 'No area has an open incident now.')}</p>}
      {areas.map((a) => {
        const u = unionById(a.union_id)!, on = area === a.union_id, list = world.incidents.filter((i) => i.union_id === a.union_id && (i.status === 'open' || i.status === 'assigned')).sort((x, y) => y.priority_raw - x.priority_raw)
        return (
          <section key={a.union_id} className={`border-t border-line ${on ? 'bg-pale' : ''}`}>
            <button aria-expanded={on} onClick={() => { setArea(on ? '' : a.union_id); if (!on) onLook({ lat: u.lat, lng: u.lng }) }} className="flex w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-mist">
              <span className={`tnum w-10 shrink-0 text-[25px] leading-none font-extrabold ${a.level === 'high' ? 'text-sosdark' : 'text-deep'}`}>{n(a.score)}</span>
              <span className="min-w-0 flex-1 leading-snug"><span className="flex items-baseline gap-2"><b className="flex-1 text-[18px]">{lang === 'bn' ? u.bn : u.en}</b><b className={`text-[15px] ${a.level === 'high' ? 'text-sosdark' : a.level === 'medium' ? 'text-deep' : 'text-soft'}`}>{say(LEVEL[a.level])}</b></span>
                <span className="block text-[15px] text-soft">{a.people ? t(`${n(a.people)} জন অপেক্ষায়`, `${a.people} people waiting`) : a.unchecked ? t(`${n(a.unchecked)} জনের খবর যাচাই বাকি`, `${a.unchecked} people not yet checked`) : t('বেশিরভাগ পরিবার চুপ', 'Most homes are quiet')}</span></span>
            </button>
            {on && <div className="px-2 pb-3 text-[15px]">
              <ul>{a.reasons.map((r) => <li key={r.key} className="flex gap-3 py-0.5"><span className="tnum w-9 shrink-0 text-right font-bold">+{n(r.points ?? 0)}</span><span>{n(say(r))}</span></li>)}</ul>
              {list.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{list.slice(0, 12).map((i) => <button key={i.id} className="btn btn-small bg-white" onClick={() => onOpen(i.id)}><Icon name="arrow" size={16} />{n(i.code)}</button>)}</div>}
            </div>}
          </section>
        )
      })}
    </div>
  )
}
