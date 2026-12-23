'use client'
import { useEffect } from 'react'

/** Keeps every page on the phone after the first visit. It runs on all pages, the Drill too. */
export function Offline() {
  useEffect(() => { if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('/sw.js').catch(() => {}) }, [])
  return null
}
