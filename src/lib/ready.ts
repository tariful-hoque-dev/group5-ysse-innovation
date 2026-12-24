'use client'
import { useSyncExternalStore } from 'react'
const never = () => () => {}
/** False until the page's own code runs. A form pressed before that would be sent by the browser itself: the page reloads, what was typed is gone and ?mode=drill is lost. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false)
