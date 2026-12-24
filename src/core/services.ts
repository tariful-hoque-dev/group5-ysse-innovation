/**
 * Hospitals, clinics, fire stations, police stations and shelters of all Bangladesh.
 * The list is a copy of open data, made by scripts/gis/build_services.ts. ResQNet has not visited these places, and the app says so for each one.
 */
import { distanceM } from './geo'
import type { LatLng } from './types'

export const SERVICE_KINDS = ['hospital', 'clinic', 'fire', 'police', 'shelter', 'cyclone', 'other'] as const
export type ServiceKind = (typeof SERVICE_KINDS)[number]
export type Service = LatLng & { id: string; kind: ServiceKind; en: string; bn: string; /** Number of the district. */ district: string; phone: string; open: string; addr: string; /** Where the record comes from. */ from: 'osm' | 'reach' }
export const SERVICE_LABEL: Record<ServiceKind, { bn: string; en: string; many: string; icon: string; tone: string }> = {
  hospital: { bn: 'হাসপাতাল', en: 'Hospital', many: 'Hospitals', icon: 'hospital', tone: '#2b7ba6' }, clinic: { bn: 'ক্লিনিক', en: 'Clinic', many: 'Clinics', icon: 'kit', tone: '#4b7f9c' },
  fire: { bn: 'ফায়ার স্টেশন', en: 'Fire station', many: 'Fire stations', icon: 'fire', tone: '#9a4a00' }, police: { bn: 'পুলিশ স্টেশন', en: 'Police station', many: 'Police stations', icon: 'police', tone: '#33465a' },
  shelter: { bn: 'আশ্রয়কেন্দ্র', en: 'Emergency shelter', many: 'Emergency shelters', icon: 'shelter', tone: '#25865a' }, cyclone: { bn: 'সাইক্লোন শেল্টার', en: 'Cyclone shelter', many: 'Cyclone shelters', icon: 'cyclone', tone: '#014c2b' },
  other: { bn: 'অন্য জরুরি সেবা', en: 'Other emergency service', many: 'Other services', icon: 'ambulance', tone: '#5a6675' },
}
export type ServiceFile = { at: string; list: (string | number)[][] }
export const readServices = (f: ServiceFile): Service[] => f.list.map((x) => ({ id: String(x[0]), kind: SERVICE_KINDS[x[1] as number], lat: (x[2] as number) / 1e5, lng: (x[3] as number) / 1e5, district: String(x[4]), en: String(x[5] ?? ''), bn: String(x[6] ?? ''), phone: String(x[7] ?? ''), open: String(x[8] ?? ''), addr: String(x[9] ?? ''), from: String(x[0]).startsWith('r') ? 'reach' : 'osm' }))
/** The name in the language of the reader, or the other one. A place without a name is called by its kind. */
export const serviceName = (s: Pick<Service, 'en' | 'bn' | 'kind'>, bn: boolean) => (bn ? s.bn || s.en : s.en || s.bn) || (bn ? `${SERVICE_LABEL[s.kind].bn} (নাম জানা নেই)` : `${SERVICE_LABEL[s.kind].en} (name not known)`)
/** A record is complete only when it has a name and a phone number. */
export const isComplete = (s: Service) => !!(s.en || s.bn) && !!s.phone
/** The page where everybody can see, and correct, what the open map says about a place. */
export const sourcePage = (s: Service) => s.from === 'reach' ? 'https://data.humdata.org/dataset/cox-s-bazar-district-teknaf-and-ukhiya-upazila-cyclone-shelter-locations' : `https://www.openstreetmap.org/${{ n: 'node', w: 'way', r: 'relation' }[s.id[0]] ?? 'node'}/${s.id.slice(1)}`
const plain = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, ' ').trim()
export type Found = Service & { m: number | null }
/** Places that fit the words, the kinds and the district, the closest first when we know where the person is. */
export function findServices(list: readonly Service[], q: { text?: string; kinds?: readonly ServiceKind[]; district?: string | null; from?: LatLng | null; max?: number }): Found[] {
  const words = plain(q.text ?? '').split(' ').filter(Boolean), out: Found[] = []
  for (const s of list) {
    if (q.kinds && !q.kinds.includes(s.kind)) continue
    if (q.district && s.district !== q.district) continue
    if (words.length) { const hay = plain(`${s.en} ${s.bn} ${s.addr} ${SERVICE_LABEL[s.kind].en} ${SERVICE_LABEL[s.kind].bn}`); if (!words.every((w) => hay.includes(w))) continue }
    out.push({ ...s, m: q.from ? distanceM(q.from, s) : null })
  }
  // Whoever types a name means that place: names that begin with it come first, then names that hold it, then the rest. Within each, the closest first. The word for a kind, like hospital, is no name.
  const typed = words.join(' '), said = Object.values(SERVICE_LABEL).some((l) => plain(`${l.en} ${l.bn}`).includes(typed)) ? '' : typed, fit = (s: Service) => { const l = [plain(s.en), plain(s.bn)]; return !said || l.some((x) => x.startsWith(said)) ? 0 : l.some((x) => x.includes(said)) ? 1 : 2 }
  if (q.from || said) out.sort((a, b) => fit(a) - fit(b) || (a.m ?? 0) - (b.m ?? 0))
  return q.max ? out.slice(0, q.max) : out
}
