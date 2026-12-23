'use client'
import Link from 'next/link'
import { useLang } from '@/lib/lang'
import { Icon } from '@/ui/icons'
import { Empty, Shell } from '@/ui/kit'

export default function NotFound() {
  const { t } = useLang()
  return <Shell title={t('পাতাটি নেই', 'Page not found')}><Empty icon="info" title={t('এই ঠিকানায় কোনো পাতা নেই', 'There is no page at this address')}><Link className="btn btn-sos w-full" href="/sos"><Icon name="alert" />{t('SOS পাঠান', 'Send an SOS')}</Link><Link className="btn mt-3 w-full" href="/">{t('হোম', 'Home')}</Link></Empty></Shell>
}
