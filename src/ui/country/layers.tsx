import type { ReactNode } from 'react'
import { useLang } from '@/lib/lang'
import { Icon } from '../icons'

export type LayerKey = 'risk' | 'history' | 'alerts' | 'cases' | 'affected' | 'help'
export type On = Record<LayerKey, boolean>
export const FIRST_ON: On = { risk: true, history: false, alerts: true, cases: true, affected: true, help: false }
/** Water blue from pale to deep. Red is only for a case that is open now. */
export const RISK_TONE = ['#edf5f9', '#cbe1ed', '#9dc6dc', '#6aa7c6', '#3f86ab'] as const
export const stepOf = (risk: number) => Math.min(4, Math.floor(risk / 2))
export const RISK_WORD = [{ bn: 'খুব কম', en: 'Very low' }, { bn: 'কম', en: 'Low' }, { bn: 'মাঝারি', en: 'Medium' }, { bn: 'বেশি', en: 'High' }, { bn: 'খুব বেশি', en: 'Very high' }] as const
export const KIND = { flash: { bn: 'পাহাড়ি ঢল', en: 'Flash flood from the hills', tone: '#8a4b08' }, river: { bn: 'নদীর বর্ষার বন্যা', en: 'Monsoon river flood', tone: '#2b7ba6' } }

const Dot = ({ hollow }: { hollow?: boolean }) => <span aria-hidden className="inline-block size-3.5 rounded-full border-2 border-sos" style={{ background: hollow ? '#fff' : '#d93636' }} />
const Mark = ({ children }: { children: ReactNode }) => <li className="flex items-center gap-1.5">{children}</li>

/** The switches of the map. Every switch also says what its marks mean, so there is no second list to look up. */
export function Layers({ on, set, staff, street, setStreet, alertLine }: { on: On; set: (x: On) => void; staff: boolean; street: boolean; setStreet: (x: boolean) => void; alertLine: string }) {
  const { t, lang } = useLang(), word = (x: { bn: string; en: string }) => (lang === 'bn' ? x.bn : x.en)
  const rows: { k: LayerKey; title: string; note: string; marks?: ReactNode }[] = [
    { k: 'risk', title: t('বন্যার ঝুঁকি', 'Flood risk'), note: t('সরকারি INFORM সূচক ২০২২, ০ থেকে ১০। সাধারণ ঝুঁকি, এখনকার সতর্কতা নয়।', 'Government INFORM index 2022, 0 to 10. General risk, not a warning about now.'), marks: <>{RISK_TONE.map((c, i) => <Mark key={c}><span aria-hidden className="size-4 rounded-sm border border-[#8fa0b0]" style={{ background: c }} />{word(RISK_WORD[i])}</Mark>)}</> },
    { k: 'history', title: t('আগের বন্যা', 'Past floods'), note: t('১৯টি জেলার উৎসসহ তথ্য। অন্য জেলা নিরাপদ, এমন নয়।', 'Facts with a source for 19 districts. No fact does not mean that a district is safe.'), marks: <><Mark><span className="grid size-5 place-items-center rounded-full border-2 bg-white" style={{ borderColor: KIND.flash.tone, color: KIND.flash.tone }}><Icon name="drop" size={12} /></span>{word(KIND.flash)}</Mark><Mark><span className="grid size-5 place-items-center rounded-sm text-white" style={{ background: KIND.river.tone }}><Icon name="drop" size={12} /></span>{word(KIND.river)}</Mark></> },
    { k: 'alerts', title: t('এখনকার বন্যা সতর্কতা', 'Flood alerts now'), note: alertLine, marks: <Mark><span className="grid size-5 place-items-center rounded-sm border-2 border-warndark bg-white text-warndark"><Icon name="alert" size={12} /></span>GDACS (UN/EU)</Mark> },
    { k: 'cases', title: t('ResQNet-এ চালু SOS', 'Open SOS in ResQNet'), note: staff ? t('কাছে আনলে প্রতিটি ঘটনা দেখা যায়।', 'Zoom in to see each case.') : t('শুধু ইউনিয়নের সংখ্যা। কারও বাড়ি দেখানো হয় না।', 'Only a number for each union. No home is ever shown.'), marks: <><Mark><Dot />{t('নিশ্চিত', 'Confirmed')}</Mark><Mark><Dot hollow />{t('এখনো নিশ্চিত নয়', 'Not confirmed yet')}</Mark></> },
    { k: 'affected', title: t('ক্ষতিগ্রস্ত এলাকা', 'Affected areas'), note: t('যে ইউনিয়নে অন্তত একটি নিশ্চিত চালু SOS আছে।', 'Unions with at least one confirmed open SOS.'), marks: <Mark><span aria-hidden className="size-4 rounded-sm border border-[#c9655f] bg-[#f0a5a0]" />{t('নিশ্চিত', 'Confirmed')}</Mark> },
    { k: 'help', title: t('সাহায্য কোথায়', 'Where help is'), note: staff ? t('আশ্রয়কেন্দ্র, হাসপাতাল, দল, গাড়ি ও ত্রাণ।', 'Shelters, hospitals, teams, vehicles and supplies.') : t('আশ্রয়কেন্দ্র ও হাসপাতাল। দল কোথায়, তা শুধু কন্ট্রোল রুম দেখে।', 'Shelters and hospitals. Only the control room sees where teams are.'), marks: <><Mark><Icon name="shelter" size={17} className="text-deep" />{t('আশ্রয়কেন্দ্র', 'Shelter')}</Mark><Mark><Icon name="hospital" size={17} className="text-tide" />{t('হাসপাতাল', 'Hospital')}</Mark>{staff && <Mark><Icon name="boat" size={17} className="text-deep" />{t('দল', 'Team')}</Mark>}</> },
  ]
  return (
    <ul className="divide-y divide-line" aria-label={t('ম্যাপের স্তর', 'Map layers')}>
      {rows.map((r) => <li key={r.k} className="py-1">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="size-5 shrink-0 accent-[#014c2b]" checked={on[r.k]} onChange={(e) => set({ ...on, [r.k]: e.target.checked })} />{r.title}</label>
        <p className="pl-8 text-[14px] leading-snug text-soft">{r.note}</p>
        {on[r.k] && r.marks && <ul className="flex flex-wrap gap-x-3 gap-y-1 py-1.5 pl-8 text-[14px]">{r.marks}</ul>}
      </li>)}
      <li className="py-1"><label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold"><input type="checkbox" className="size-5 shrink-0 accent-[#014c2b]" checked={street} onChange={(e) => setStreet(e.target.checked)} />{t('রাস্তার ম্যাপ', 'Street map')}</label><p className="pl-8 text-[14px] text-soft">{t('OpenStreetMap থেকে, ইন্টারনেট লাগে।', 'From OpenStreetMap, needs internet.')}</p></li>
    </ul>
  )
}
