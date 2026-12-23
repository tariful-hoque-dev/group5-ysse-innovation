'use client'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { banglaDigits } from '@/core/text'

export type Lang = 'bn' | 'en'
type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (bn: string, en: string) => string; n: (v: number | string) => string; say: (x: { bn: string; en: string }) => string }
const C = createContext<Ctx | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>('bn')
  useEffect(() => { try { if (localStorage.getItem('rq-lang') === 'en') set('en') } catch { /* private mode */ } }, [])
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const setLang = useCallback((l: Lang) => { set(l); try { localStorage.setItem('rq-lang', l) } catch { /* private mode */ } }, [])
  const v = useMemo<Ctx>(() => ({
    lang, setLang, t: (bn, en) => (lang === 'bn' ? bn : en), n: (x) => (lang === 'bn' ? banglaDigits(x) : String(x)), say: (x) => x[lang],
  }), [lang, setLang])
  return <C.Provider value={v}>{children}</C.Provider>
}
export const useLang = () => useContext(C)!

export function useAgo() {
  const { t, n } = useLang()
  return (iso: string, now = Date.now()) => {
    const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60e3))
    if (m < 1) return t('এইমাত্র', 'just now')
    if (m < 60) return t(`${n(m)} মিনিট আগে`, `${m} min ago`)
    if (m < 1440) return t(`${n(Math.floor(m / 60))} ঘণ্টা ${m % 60 ? `${n(m % 60)} মিনিট ` : ''}আগে`, `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min ` : ''}ago`)
    return t(`${n(Math.floor(m / 1440))} দিন আগে`, `${Math.floor(m / 1440)} days ago`)
  }
}
