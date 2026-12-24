import { useId, useRef, useState } from 'react'
import { division, type District } from '@/core/districts'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'

/** Search in Bangla or English. The list is also the way to every district for people who use a keyboard or a screen reader. */
export function Finder({ text, setText, found, sel, onPick }: { text: string; setText: (x: string) => void; found: District[]; sel: string | null; onPick: (d: District) => void }) {
  const { t, n, lang } = useLang(), id = useId(), [open, setOpen] = useState(false), [at, setAt] = useState(0), box = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null)
  const take = (d: District) => { onPick(d); setOpen(false); setAt(0); box.current?.blur() }
  const move = (k: number) => { const i = Math.max(0, Math.min(found.length - 1, k)); setOpen(true); setAt(i); list.current?.children[i]?.scrollIntoView({ block: 'nearest' }) }
  return (
    <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <input ref={box} type="text" inputMode="search" enterKeyHint="search" autoComplete="off" spellCheck={false} role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={open && found[at] ? `${id}-${found[at].id}` : undefined}
        aria-label={t('জেলা খুঁজুন, বাংলা বা ইংরেজিতে', 'Find a district, in Bangla or English')} placeholder={t('জেলা খুঁজুন', 'Find a district')} className="field !min-h-12 !pr-12" value={text}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setAt(0); setOpen(true) }}
        onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); move(open ? at + 1 : 0) } else if (e.key === 'ArrowUp') { e.preventDefault(); move(at - 1) } else if (e.key === 'Enter' && found[at]) { e.preventDefault(); take(found[at]) } else if (e.key === 'Escape') setOpen(false) }} />
      {text ? <div className="absolute top-0.5 right-0.5"><button type="button" className="btn-icon press" aria-label={t('খোঁজ মুছুন', 'Clear the search')} onClick={() => { setText(''); setAt(0); box.current?.focus() }}><Icon name="cross" size={19} /></button></div> : <span aria-hidden className="pointer-events-none absolute top-3.5 right-3.5 text-soft"><Icon name="pin" size={20} /></span>}
      {open && (
        <div className="absolute inset-x-0 top-full z-[1300] mt-1 overflow-hidden rounded border border-line bg-white shadow-2">
          <p role="status" className="border-b border-line px-3.5 py-1.5 text-[14px] text-soft">{found.length ? t(`${n(found.length)}টি জেলা`, `${found.length} ${found.length === 1 ? 'district' : 'districts'}`) : t('এই নামে কোনো জেলা নেই। বানান দেখুন।', 'No district with this name. Check the spelling.')}</p>
          <ul ref={list} id={id} role="listbox" aria-label={t('জেলার তালিকা', 'List of districts')} className="max-h-[min(46dvh,340px)] overflow-y-auto overscroll-contain">
            {found.map((d, i) => { const v = division(d.div); return <li key={d.id} id={`${id}-${d.id}`} role="option" aria-selected={sel === d.id} onMouseDown={(e) => e.preventDefault()} onClick={() => take(d)} className={`flex min-h-12 cursor-pointer items-center gap-2 px-3.5 ${i === at ? 'bg-pale' : 'hover:bg-mist'}`}><span className="flex-1 leading-tight"><b className="font-semibold">{lang === 'bn' ? d.bn : d.en}</b> <span className="text-[14.5px] text-soft">{lang === 'bn' ? d.en : d.bn}</span></span><span className="text-[14px] text-soft">{lang === 'bn' ? v.bn : v.en}</span></li> })}
          </ul>
        </div>
      )}
    </div>
  )
}
