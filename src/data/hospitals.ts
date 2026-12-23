import { PLACES } from '@/core/geo'
/** Bangla names for the hospitals that OpenStreetMap knows only in English. */
const BN: Record<string, string> = {
  '2333176629': 'ছাগলনাইয়া উপজেলা স্বাস্থ্য কমপ্লেক্স', '2333176631': 'ফেনী জেনারেল হাসপাতাল', '2333176632': 'পরশুরাম উপজেলা স্বাস্থ্য কমপ্লেক্স',
  '2813443337': 'ফেনী ডায়াবেটিক হাসপাতাল', '13668683753': 'নিউ উপশম জেনারেল হাসপাতাল', '13668720363': 'আল কেমী হাসপাতাল', '972300624': 'ন্যাশনাল হার্ট ফাউন্ডেশন, ফেনী', '1065856280': 'সোনাগাজী উপজেলা স্বাস্থ্য কমপ্লেক্স',
}
const seen = new Set<string>()
/** Real hospitals from OpenStreetMap. Test centres and double entries are left out. */
export const HOSPITALS = PLACES
  .filter((p) => (p.kind === 'hospital' || p.kind === 'clinic') && !/lab\b|diagon|bidhi/i.test(p.en))
  .filter((p) => !seen.has(p.en.toLowerCase()) && seen.add(p.en.toLowerCase()))
  .map((p) => ({ id: p.id, en: p.en.replace(' Ltd.', ''), bn: BN[p.id] ?? (p.bn || p.en), lat: p.lat, lng: p.lng, union: p.union, government: /Upazila Health|Feni General/i.test(p.en) }))
export type Hospital = (typeof HOSPITALS)[number]
