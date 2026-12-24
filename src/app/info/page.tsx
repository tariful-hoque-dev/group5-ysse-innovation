'use client'
import Link from 'next/link'
import { useState } from 'react'
import { useLang } from '@/lib/lang'
import { Icon } from '@/ui/icons'
import { Shell } from '@/ui/kit'

type Tip = [string, string]
/** General safety advice in our own words, along the lines that the WHO, the Red Cross and the Fire Service publish. It replaces no doctor and no rescuer. */
const PARTS: { id: string; icon: string; bn: string; en: string; tips: Tip[] }[] = [
  { id: 'before', icon: 'clock', bn: 'পানি আসার আগে', en: 'Before the water comes', tips: [
    ['কাগজপত্র, ওষুধ, টর্চ আর শুকনা খাবার একটি পলিথিনে ভরে হাতের কাছে রাখুন।', 'Put papers, medicine, a torch and dry food in a plastic bag within reach.'], ['ফোন আর পাওয়ার ব্যাংক চার্জ দিয়ে রাখুন।', 'Charge your phone and power bank.'],
    ['কাছের আশ্রয়কেন্দ্র আর উঁচু জায়গা আগে দেখে রাখুন।', 'Find out where the closest shelter and high ground are.'], ['গবাদিপশু আগেই উঁচু জায়গায় সরান।', 'Move animals to high ground early.']] },
  { id: 'water', icon: 'drop', bn: 'ঘরে পানি ঢুকলে', en: 'When water enters the home', tips: [
    ['মেইন সুইচ আর গ্যাস বন্ধ করুন। ভেজা হাতে সুইচ ধরবেন না।', 'Turn off the main switch and the gas. Never touch a switch with wet hands.'], ['যত উঁচুতে পারেন উঠুন। চালে উঠলে টর্চ আর রঙিন কাপড় সাথে নিন।', 'Go as high as you can. On a roof, take a torch and a bright cloth.'],
    ['স্রোতের পানিতে হাঁটবেন না। হাঁটুপানির স্রোতও মানুষ ভাসিয়ে নেয়।', 'Do not walk through flowing water. Even knee-deep water can carry a person away.'], ['পানির ওপর গাড়ি বা মোটরসাইকেল চালাবেন না।', 'Do not drive or ride through water.'],
    ['বিপদে পড়লে সাথে সাথে SOS পাঠান, আর ৯৯৯-এ ফোন করুন।', 'If you are in danger, send an SOS at once and call 999.']] },
  { id: 'aid', icon: 'kit', bn: 'প্রাথমিক চিকিৎসা', en: 'First aid', tips: [
    ['পানি থেকে তোলা মানুষ শ্বাস না নিলে সাথে সাথে বুকে চাপ দেওয়া শুরু করুন, আর একজনকে ৯৯৯-এ ফোন করতে বলুন।', 'If a person taken out of the water does not breathe, start pressing the chest at once and let somebody call 999.'], ['রক্ত পড়লে পরিষ্কার কাপড় দিয়ে জোরে চেপে ধরে রাখুন।', 'Press a clean cloth hard on a bleeding wound and keep it there.'],
    ['সাপে কাটলে পা বা হাত নাড়াবেন না, শক্ত করে বাঁধবেন না, কাটবেন না। যত দ্রুত পারেন হাসপাতালে নিন।', 'After a snake bite keep the limb still. Do not tie it tightly and do not cut it. Get to a hospital as fast as you can.'], ['কাঁপুনি ধরলে ভেজা কাপড় খুলে শুকনা কিছু জড়িয়ে দিন।', 'If somebody shivers, take off the wet clothes and wrap them in something dry.']] },
  { id: 'health', icon: 'sick', bn: 'বন্যার পানির রোগ', en: 'Illness from flood water', tips: [
    ['ফুটানো পানি বা ট্যাবলেট দেওয়া পানি ছাড়া পান করবেন না।', 'Drink only boiled water or water treated with tablets.'], ['পাতলা পায়খানা হলে বারবার খাবার স্যালাইন দিন। শিশু খেতে না পারলে বা নিস্তেজ হলে হাসপাতালে নিন।', 'With diarrhoea, give oral saline again and again. Take a child who cannot drink or is limp to a hospital.'],
    ['বন্যার পানি লাগলে সাবান দিয়ে হাত-পা ধুয়ে নিন। কাটা জায়গা ঢেকে রাখুন।', 'Wash hands and feet with soap after touching flood water. Keep cuts covered.'], ['ডাক্তারের পরামর্শ লাগলে ১৬২৬৩-এ ফোন করুন।', 'For advice from a doctor, call 16263.']] },
  { id: 'after', icon: 'home', bn: 'পানি নামার পরে', en: 'After the water goes down', tips: [
    ['মিস্ত্রি না দেখা পর্যন্ত বিদ্যুৎ চালু করবেন না।', 'Do not turn the power on until an electrician has looked.'], ['ঘরে ঢোকার আগে সাপ আর দেয়ালের ফাটল দেখে নিন।', 'Look for snakes and cracks in the walls before you go in.'], ['পানিতে ভেজা খাবার ফেলে দিন। টিউবওয়েলের পানি পরীক্ষা না করে খাবেন না।', 'Throw away food that was in the water. Do not drink from a tube well until it is tested.']] },
]
export default function Info() {
  const { t } = useLang(), [open, setOpen] = useState('water')
  return (
    <Shell title={t('জরুরি তথ্য', 'Emergency information')}>
      <p className="mb-4 text-soft">{t('ইন্টারনেট ছাড়াও পড়া যায়। এগুলো সাধারণ পরামর্শ, ডাক্তার বা উদ্ধারকারীর বদলে নয়।', 'You can read this without internet. It is general advice and replaces no doctor and no rescuer.')}</p>
      <div className="card rows">{PARTS.map((p) => { const on = open === p.id; return (
        <section key={p.id}><h2><button type="button" className="press flex min-h-[60px] w-full items-center gap-3 px-4 text-left text-[17px] font-semibold" aria-expanded={on} onClick={() => setOpen(on ? '' : p.id)}><Icon name={p.icon} size={23} className="text-deep" /><span className="flex-1">{t(p.bn, p.en)}</span><Icon name={on ? 'minus' : 'plus'} size={19} className="text-soft" /></button></h2>
          {on && <ul className="rise space-y-3 px-4 pb-5">{p.tips.map(([bn, en]) => <li key={en} className="flex gap-3"><Icon name="check" size={20} className="mt-0.5 text-leaf" /><span>{t(bn, en)}</span></li>)}</ul>}</section>) })}</div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2"><Link href="/numbers" className="btn"><Icon name="phone" size={20} />{t('জরুরি নম্বর', 'Emergency numbers')}</Link><Link href="/map" className="btn"><Icon name="map" size={20} />{t('হাসপাতাল ও আশ্রয়কেন্দ্র', 'Hospitals and shelters')}</Link></div>
    </Shell>
  )
}
