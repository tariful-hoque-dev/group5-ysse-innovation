import dynamic from 'next/dynamic'
import { useMemo } from 'react'
import { knownFromWorld } from '@/core/tally'
import { useLang } from '@/lib/lang'
import { useDesk } from './desk'

const Coming = () => { const { t } = useLang(); return <p role="status" className="grid h-full place-items-center bg-mist">{t('ম্যাপ আসছে…', 'The map is opening…')}</p> }
const CountryMap = dynamic(() => import('../country'), { ssr: false, loading: Coming })
/** The whole country, counted from the records on this screen. */
export function Country({ onOpen }: { onOpen: (id: string) => void }) {
  const { world, mode, now } = useDesk(), known = useMemo(() => knownFromWorld(world), [world])
  return <CountryMap className="h-full w-full flex-1" staff onCase={onOpen} own={{ state: 'ok', known, drill: mode === 'drill', notices: (world.public_alerts ?? []).filter((a) => a.ends_at > now) }} />
}
