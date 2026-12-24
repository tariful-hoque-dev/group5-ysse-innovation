'use client'
import { NUMBER_GROUPS, NUMBERS, NUMBERS_CHECKED } from '@/data/numbers'
import { useLang } from '@/lib/lang'
import { Icon } from '@/ui/icons'
import { Section, Shell } from '@/ui/kit'

export default function Numbers() {
  const { t, n } = useLang()
  return (
    <Shell title={t('জরুরি নম্বর', 'Emergency numbers')} wide>
      <p className="mb-4 max-w-[64ch] text-soft">{t('এই পাতা ইন্টারনেট ছাড়াও খোলে। ফোন করতে মোবাইলের নেটওয়ার্ক লাগে।', 'This page also opens without internet. A call needs the mobile network.')}</p>
      <div className="grid grid-cols-1 items-start gap-x-6 gap-y-5 lg:grid-cols-2">{NUMBER_GROUPS.map(([g, bn, en]) => (
        <Section key={g} title={t(bn, en)}><ul className="card rows">{NUMBERS.filter((x) => x.group === g).map((x) => (
          <li key={x.no} className="flex items-center gap-3 p-4">
            <Icon name={x.icon} size={26} className={x.no === '999' ? 'text-sos' : 'text-deep'} />
            <div className="min-w-0 flex-1 leading-snug"><p className="font-semibold">{t(x.bn, x.en)}</p><p className="mt-0.5 text-[14.5px] text-soft">{t(x.subBn, x.subEn)}</p><a className="inline-flex min-h-11 items-center text-[13.5px] text-soft underline" href={x.url} target="_blank" rel="noreferrer">{t('উৎস', 'Source')}: {x.source}</a></div>
            <a href={`tel:${x.no}`} aria-label={`${n(x.no)}, ${t(x.bn, x.en)}, ${t('ফোন করুন', 'call')}`} className={`btn tnum shrink-0 !px-3.5 text-[18px] font-bold ${x.no === '999' ? 'btn-sos' : 'btn-tonal'}`}><Icon name="phone" size={18} />{n(x.no)}</a>
          </li>))}</ul></Section>))}</div>
      <p className="mt-5 max-w-[64ch] text-[14.5px] text-soft">{t(`সরকারি ওয়েবসাইট থেকে নেওয়া, ${n('২৫')} ডিসেম্বর ২০২৬ তারিখে দেখা। বিপদে সবার আগে ৯৯৯।`, `Taken from government websites, read on ${new Date(NUMBERS_CHECKED).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. In danger, call 999 first.`)}</p>
    </Shell>
  )
}
