'use client'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'

/**
 * The picture beside the login, sign-up and password forms. The map is drawn from the borders and rivers the app uses (scripts/gis/scene.py).
 * It is a still picture and says so: nothing on it is a real SOS. If it does not load, the green panel with its words stays.
 */
export function ScenePanel() {
  const { t } = useLang()
  const facts = [
    { icon: 'nowifi', a: t('ইন্টারনেট না থাকলেও SOS', 'SOS even without internet'), b: t('ফোনে জমা থাকে, নেট এলে যায়', 'Kept on the phone, sent when the net is back') },
    { icon: 'pin', a: t('৬৪ জেলার ম্যাপ', 'Map of 64 districts'), b: t('হাসপাতাল, থানা, ফায়ার স্টেশন', 'Hospitals, police, fire stations') },
    { icon: 'shield', a: t('যাচাই করা স্বেচ্ছাসেবী', 'Verified volunteers'), b: t('অ্যাডমিন যাচাই করে তবেই দায়িত্ব', 'An admin checks them before any task') },
  ]
  return (
    <aside className="scene fixed inset-y-0 left-0 hidden w-[57%] overflow-hidden bg-deep text-white split:block">
      <div className="absolute inset-0 bg-[url(/scene-map.svg)] bg-contain bg-right bg-no-repeat" /><div className="absolute inset-0 bg-[url(/scene-lens.svg)] bg-contain bg-right bg-no-repeat" />
      <div className="scene-words absolute top-0 left-0 pt-[2.700em] pl-[3.200em]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <p className="flex items-center gap-[.8em]"><span className="grid size-[3.500em] place-items-center rounded bg-white"><img src="/mark.webp" alt="" className="w-[2.800em]" /></span><b className="text-[1.650em]">ResQNet</b></p>
        <p className="mt-[.95em] w-[9.500em] text-[2.050em] leading-[1.36] font-bold">{t('বন্যায় আটকে গেলে সাহায্য যেন পৌঁছায়', 'When a flood traps you, help should reach you')}</p>
        <ul className="mt-[1.500em] grid w-[15.500em] gap-[.95em]">
          {facts.map((f) => <li key={f.icon} className="flex gap-[.8em]"><Icon name={f.icon} size={24} className="mt-[.05em] size-[1.600em] shrink-0" /><span><b className="block text-[1.080em] leading-[1.400]">{f.a}</b><span className="scene-more block text-[.95em] leading-[1.450] text-[#cfe6da]">{f.b}</span></span></li>)}
        </ul>
      </div>
      <p className="absolute right-4 bottom-3 text-[13px] text-[#cfe6da]">{t('আঁকা ছবি, এখনকার খবর নয়', 'A drawing, not live information')}</p>
    </aside>
  )
}
/** The same map as a low band above the form on a phone. */
export function SceneBand() {
  const { t } = useLang()
  return (
    <div className="scene-band relative h-[140px] shrink-0 overflow-hidden bg-deep text-white split:hidden">
      <div className="scene-crop absolute inset-0 mx-auto max-w-[704px] bg-[url(/scene-map.svg)] bg-no-repeat">
      <div className="absolute inset-y-0 left-4 flex w-[190px] flex-col justify-center sm:w-[270px]"><p className="text-[20px] [text-wrap:balance] leading-[1.400] font-bold">{t('বন্যায় আটকে গেলে সাহায্য যেন পৌঁছায়', 'When a flood traps you, help should reach you')}</p><p className="text-[14px] text-[#cfe6da]">{t('৬৪ জেলা, নেট ছাড়াও SOS', '64 districts, SOS without internet')}</p></div></div>
    </div>
  )
}
