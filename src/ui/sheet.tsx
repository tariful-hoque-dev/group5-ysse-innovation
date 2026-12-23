'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'

/** Slides up from the bottom on a phone and opens as a dialog on a wide screen. The browser keeps the focus inside. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), { t } = useLang()
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close() }, [open])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      {open && <>
        <div aria-hidden className="grip mx-auto mt-3 h-1 w-9 rounded-full bg-[#c3ccd6]" />
        <div className="-mr-3 flex items-center gap-2 pt-1 pb-2"><h2 className="flex-1 text-[19px] font-bold">{title}</h2><button type="button" className="btn-icon press" onClick={onClose} aria-label={t('বন্ধ করুন', 'Close')}><Icon name="cross" size={20} /></button></div>
        {children}
      </>}
    </dialog>
  )
}
/** Asks once more before something is lost. */
export function Ask({ open, title, text, yes, onYes, onClose }: { open: boolean; title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) {
  const { t } = useLang()
  return <Sheet open={open} onClose={onClose} title={title}><p className="text-soft">{text}</p><div className="mt-5 grid grid-cols-2 gap-3"><button className="btn" onClick={onClose}>{t('থাক', 'Cancel')}</button><button className="btn btn-red" onClick={() => { onYes(); onClose() }}>{yes}</button></div></Sheet>
}
