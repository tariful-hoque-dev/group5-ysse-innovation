'use client'
import { useLang } from './lang'

/** A distance for reading: 350 m, 2.4 km, 18 km. */
export function useFar() { const { t, n } = useLang(); return (m: number | null | undefined) => (m == null ? '' : m < 950 ? t(`${n(Math.max(50, Math.round(m / 50) * 50))} মি`, `${Math.max(50, Math.round(m / 50) * 50)} m`) : t(`${n((m / 1000).toFixed(m < 9950 ? 1 : 0))} কিমি`, `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`)) }
