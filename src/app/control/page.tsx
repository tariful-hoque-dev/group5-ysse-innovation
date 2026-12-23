import type { Metadata } from 'next'
import { LiveDesk } from '@/ui/desk/live'
export const metadata: Metadata = { title: 'Control room' }
export default function Page() { return <LiveDesk /> }
