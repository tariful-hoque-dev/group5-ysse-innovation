'use client'
import { useLang } from '@/lib/lang'
import { Icon } from './icons'

/** How one SOS travels. Drawn with plain boxes, so it reads well on a phone and by a screen reader. */
export function Diagram() {
  const { t } = useLang()
  const Box = ({ icon, title, text, dark, dash }: { icon: string; title: string; text: string; dark?: boolean; dash?: boolean }) => (
    <li className={`flex flex-1 gap-3 rounded border p-3 ${dark ? 'border-deep bg-deep text-white' : dash ? 'border-dashed border-deep' : 'border-deep'}`}><Icon name={icon} size={26} className={dark ? '' : 'text-deep'} /><div className="min-w-0 leading-snug"><p className="font-bold">{title}</p><p className={`text-[15px] ${dark ? '' : 'text-soft'}`}>{text}</p></div></li>
  )
  const Step = ({ label }: { label: string }) => <p className="flex items-center gap-2 py-2 text-[15px] font-semibold text-leafdark"><Icon name="arrow" size={20} className="rotate-90" />{label}</p>
  const Row = ({ children }: { children: React.ReactNode }) => <ul className="flex flex-col gap-2 sm:flex-row">{children}</ul>
  return (
    <figure>
      <Row>
        <Box icon="wifi" title={t('অ্যাপ', 'App')} text={t('নেট না থাকলেও SOS ফোনে জমা', 'The SOS is saved even offline')} />
        <Box icon="sms" title="SMS" text={t('কন্ট্রোল রুমের Android ফোন এগিয়ে দেয়', 'Passed on by an Android phone')} />
        <Box icon="qr" title={t('QR ও নৌকা', 'QR and a boat')} text={t('নেটওয়ার্ক একদম না থাকলে', 'When there is no network at all')} />
        <Box icon="phone" title={t('কল ও পোস্ট', 'Calls and posts')} text={t('অপারেটর বা স্বেচ্ছাসেবী লেখেন', 'Typed in by an operator or volunteer')} />
      </Row>
      <Step label={t('আগে জমা, পরে হিসাব', 'Saved first, worked out after')} />
      <Row>
        <Box icon="list" title={t('Supabase ডেটাবেস', 'Supabase database')} text={t('রিপোর্ট, সারি, কে কী দেখবে তার নিয়ম, মুছা যায় না এমন খাতা', 'Reports, queue, access rules and a log nobody can edit')} />
        <Box icon="user" title="Gemini" text={t('শুধু লেখা থেকে তথ্য বের করে। বন্ধ হলে আমাদের নিয়ম', 'Only reads text. Our own rules take over if it stops')} dash />
      </Row>
      <Step label={t('একই নিয়ম সার্ভারে, মহড়ায় আর ফোনে', 'The same engine on the server, in the Drill and on phones')} />
      <Row>
        <Box icon="link" title={t('একই ঘটনা জোড়া', 'Join duplicates')} text={t('সন্দেহ হলে মানুষ দেখে', 'A person checks when unsure')} />
        <Box icon="check" title={t('নির্ভরযোগ্যতা', 'Reliability')} text={t('প্রতিটি নম্বরের কারণ লেখা', 'Every point has a reason')} />
        <Box icon="alert" title={t('অগ্রাধিকার', 'Priority')} text={t('মানুষ, বিপদ, সময়', 'People, danger, time')} />
        <Box icon="boat" title={t('দল ও পথ', 'Team and route')} text={t('বন্ধ রাস্তা এড়িয়ে', 'Around blocked roads')} />
      </Row>
      <Step label={t('শুধু পরামর্শ', 'Only a suggestion')} />
      <Row><Box icon="user" title={t('একজন মানুষ অনুমোদন দেন', 'A person approves')} text={t('কোনো নৌকা নিজে নিজে যায় না', 'No boat is ever sent by the computer')} dark /></Row>
      <Step label={t('কাজ দলের ফোনে যায়, নেট না থাকলেও খোলে', 'The task goes to the crew’s phone and opens offline')} />
      <Row>
        <Box icon="boat" title={t('উদ্ধারকারী দল', 'Rescue team')} text={t('পথে, পৌঁছেছি, রাস্তা বন্ধ, উদ্ধার শেষ', 'On the way, arrived, blocked, done')} />
        <Box icon="clock" title={t('যিনি SOS দিয়েছেন', 'The person who asked')} text={t('নিজের SOS কোথায় আছে দেখেন', 'Sees where the SOS is now')} />
      </Row>
      <figcaption className="mt-3 text-[15px] text-soft">{t('ভাঙা দাগের অংশ বন্ধ হলেও বাকি সব চলে।', 'The dashed part may stop, and everything else goes on.')} Next.js · Vercel · Supabase</figcaption>
    </figure>
  )
}
