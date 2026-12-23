/** Drawn for ResQNet: thick strokes that stay readable on a wet, dim screen. */
const P: Record<string, string> = {
  boat: '<path d="M3 14h18l-2.5 5h-13z" /><path d="M8 14V9h7l2 5M11 9V5" /><path d="M2 22c2 0 2-1.2 4-1.2S8 22 10 22s2-1.2 4-1.2 2 1.2 4 1.2 2-1.2 4-1.2" />',
  truck: '<path d="M2 6h12v10H2zM14 9h4l4 4v3h-8" /><circle cx="6.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" />',
  ambulance: '<path d="M2 6h12v10H2zM14 9h4l4 4v3h-8M8 8.5v5M5.5 11h5" /><circle cx="6.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" />',
  foot: '<circle cx="13" cy="4" r="2" /><path d="M7 21l3-6 3 2v5M10 15l1-7 4 3 3 1M11 8L7 10v3" />',
  shelter: '<path d="M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6" />',
  kit: '<path d="M3 8h18v12H3zM9 8V5h6v3M12 11v6M9 14h6" />',
  phone: '<path d="M5 3h4l2 5-2.5 1.8a13 13 0 0 0 5.7 5.7L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" />',
  sms: '<path d="M3 4h18v13H9l-5 4v-4H3z" /><path d="M7.5 10.5h.01M12 10.5h.01M16.5 10.5h.01" stroke-width="3" />',
  pin: '<path d="M12 22s7-7.2 7-12.5A7 7 0 0 0 5 9.500C5 14.800 12 22 12 22z" /><circle cx="12" cy="9.5" r="2.5" />',
  people: '<circle cx="9" cy="7" r="3.2" /><path d="M2.500 20c0-4 3-6.500 6.500-6.500s6.500 2.500 6.500 6.500M16 4.200a3.200 3.200 0 0 1 0 5.800M18 14c2.200.8 3.500 3 3.500 6" />',
  child: '<circle cx="12" cy="6" r="3" /><path d="M7 13c3 2 7 2 10 0M12 14v4M9 22l3-4 3 4" />',
  elder: '<circle cx="11" cy="4.5" r="2.2" /><path d="M8 21l2-6-1-5 4-1 3 4M10 15l3 2v4M19 12v9M16 13h3" />',
  sick: '<path d="M3 18v-8M3 14h18v4M21 14a4 4 0 0 0-4-4h-6v4" /><circle cx="7" cy="11" r="1.8" />',
  check: '<path d="M4 12.500l5.500 5.500L20 6.500" />',
  cross: '<path d="M5 5l14 14M19 5L5 19" />',
  block: '<circle cx="12" cy="12" r="9" /><path d="M6 6l12 12" />',
  alert: '<path d="M12 3l10 18H2z" /><path d="M12 10v5M12 18h.01" stroke-width="2.6" />',
  link: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1" /><path d="M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1" />',
  split: '<path d="M12 22V13L5 5M12 13l7-8M5 10V5h5M14 5h5v5" />',
  qr: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3z" /><path d="M14 14h3v3h-3zM21 14v.01M18 18v3M21 18v3M14 21h.01" />',
  home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z" />',
  map: '<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16" />',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.500 6h.01M3.500 12h.01M3.500 18h.01" />',
  quiet: '<path d="M11 5L6 9H2v6h4l5 4z" /><path d="M16 9l6 6M22 9l-6 6" />',
  drop: '<path d="M12 2.500S5 10 5 15a7 7 0 0 0 14 0c0-5-7-12.500-7-12.500z" />',
  play: '<path d="M6 4l14 8-14 8z" />',
  pause: '<path d="M7 4v16M17 4v16" stroke-width="4" />',
  swap: '<path d="M4 8h15l-4-4M20 16H5l4 4" />',
  user: '<circle cx="12" cy="7.5" r="4" /><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7" />',
  arrow: '<path d="M4 12h16M13 5l7 7-7 7" />',
  wifi: '<path d="M2 9a15 15 0 0 1 20 0M5.500 13a10 10 0 0 1 13 0M9 17a5 5 0 0 1 6 0" /><path d="M12 20.500h.01" stroke-width="3" />',
  nowifi: '<path d="M3 3l18 18M9 17a5 5 0 0 1 6 0M5.500 13a10 10 0 0 1 4-2.400M2 9a15 15 0 0 1 4-2.500M12 6a15 15 0 0 1 10 3M16 11.300a10 10 0 0 1 2.500 1.700" /><path d="M12 20.500h.01" stroke-width="3" />',
  clock: '<circle cx="12" cy="12" r="9" /><path d="M12 7v5.500l3.500 2" />',
  plus: '<path d="M12 4v16M4 12h16" />',
  minus: '<path d="M4 12h16" />',
}
const ATTR = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
export const Icon = ({ name, size = 22, className = '' }: { name: string; size?: number; className?: string }) => (
  <svg {...ATTR} width={size} height={size} aria-hidden className={`shrink-0 ${className}`} dangerouslySetInnerHTML={{ __html: P[name] ?? '' }} />
)
/** The same drawing as plain text, for map markers. */
export const iconHtml = (name: string, size: number) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] ?? ''}</svg>`
export const DANGER_ICON: Record<string, string> = { drowning: 'drop', building: 'home', medical: 'sick', trapped: 'people', food: 'kit', other: 'alert' }
