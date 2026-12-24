/** Outside data: rain and river flow for Feni from Open-Meteo. It is a computer model, not a gauge, and it never changes a score by itself. */
export const FORECAST_AT = [{ id: 'parshuram', bn: 'পরশুরাম', en: 'Parshuram', lat: 23.21, lng: 91.44 }, { id: 'fulgazi', bn: 'ফুলগাজী', en: 'Fulgazi', lat: 23.12, lng: 91.43 }, { id: 'feni', bn: 'ফেনী সদর', en: 'Feni Sadar', lat: 23.01, lng: 91.4 }] as const
export type Day = { date: string; rain: number | null; flow: number | null }
export type Forecast = { at: string; places: { id: string; days: Day[]; wettest: number | null; rain: RainWord; rising: boolean }[] }
export type RainWord = 'none' | 'some' | 'heavy' | 'very_heavy'
/** The words of the Bangladesh Meteorological Department for rain in 24 hours: heavy from 44 mm, very heavy above 88 mm. */
export const rainWord = (mm: number | null): RainWord => (mm == null || mm < 1 ? 'none' : mm < 44 ? 'some' : mm <= 88 ? 'heavy' : 'very_heavy')
type Raw = { daily?: { time?: string[]; precipitation_sum?: (number | null)[]; river_discharge?: (number | null)[] } }
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

export function readForecast(rain: unknown, river: unknown, today: string, at: string): Forecast | null {
  const list = (v: unknown) => (Array.isArray(v) ? v : [v]) as Raw[], a = list(rain), b = list(river)
  const places = FORECAST_AT.map((p, k) => {
    const flow = new Map((b[k]?.daily?.time ?? []).map((d, j) => [d, num(b[k]?.daily?.river_discharge?.[j])]))
    const days = (a[k]?.daily?.time ?? []).map((date, j) => ({ date, rain: num(a[k]?.daily?.precipitation_sum?.[j]), flow: flow.get(date) ?? null })).filter((d) => d.date >= today).slice(0, 5)
    const rains = days.map((d) => d.rain).filter((x) => x != null), flows = days.map((d) => d.flow).filter((x) => x != null), wettest = rains.length ? Math.max(...rains) : null
    return { id: p.id, days, wettest, rain: rainWord(wettest), rising: flows.length > 1 && Math.max(...flows) >= Math.max(5, flows[0] * 1.5) }
  })
  return places.some((p) => p.days.length) ? { at, places } : null
}
