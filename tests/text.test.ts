import { describe, expect, it } from 'vitest'
import { hidePrivate, latinDigits, phoneKey, readSms, readText, writeSms } from '@/core/text'
import { findPlace } from '@/core/geo'

describe('SMS format', () => {
  it('writes and reads the short format', () => {
    const s = writeSms({ code: 'RQ4821', people: 6, children: 2, water: 5 })
    expect(s).toBe('SOS RQ4821 6P 2C ROOF')
    expect(readSms(s)).toMatchObject({ ok: true, code: 'RQ4821', people: 6, children: 2, water_level: 5, danger: 'trapped', drill: false })
  })
  it('stays inside one SMS with every field filled', () => {
    const s = writeSms({ drill: true, gps: { lat: 23.12345678, lng: 91.4567891 }, people: 120, children: 40, elderly: 12, sick: 9, water: 4, danger: 'building' })
    expect(s.length).toBeLessThanOrEqual(160)
    expect(readSms(s)).toMatchObject({ people: 120, children: 40, elderly: 12, sick: 9, water_level: 4, danger: 'building', drill: true, place: { source: 'gps', lat: 23.1235 } })
  })
  it.each([
    ['SOS RQ4821', 'RQ4821'], ['sos rq 4821', 'RQ4821'], ['S0S RQ-4821 6p', 'RQ4821'], ['SOS RO4821', 'RQ4821'], ['  sos   Rq4821 help', 'RQ4821'], ['SOS RQ৪৮২১ 6P', 'RQ4821'],
  ])('forgives typing mistakes: %s', (s, code) => expect(readSms(s)).toMatchObject({ ok: true, code }))
  it('finds a union when there is no ID', () => {
    expect(readSms('SOS FULGAZI 4P CHEST')).toMatchObject({ ok: true, people: 4, water_level: 4, place: { union_id: 'fulgazi' } })
  })
  it('does not invent an SOS from an advert', () => {
    expect(readSms('Dear customer, recharge 199 Tk and get 10GB internet for 30 days').ok).toBe(false)
  })
})

describe('Bangla and Banglish rules', () => {
  it.each([
    ['ফুলগাজীতে আমরা ৬ জন ছাদে আটকা, ২টা বাচ্চা আছে', { people: 6, children: 2, water_level: 5, danger: 'trapped' }, 'fulgazi'],
    ['parshuram e 5 jon atka porse, pani komor porjonto', { people: 5, water_level: 3, danger: 'trapped' }, 'parshuram-municipality'],
    ['Amar ma osustho, insulin lagbe. Munshirhat bazar er pashe', { sick: 1, danger: 'medical' }, 'munshirhat'],
    ['ঘর ভেঙে পড়ছে, পাঁচজন মানুষ, বুক পানি। চিথলিয়া', { people: 5, water_level: 4, danger: 'building' }, 'chithalia'],
    ['Three people stuck on the roof near Lemua', { people: 3, water_level: 5, danger: 'trapped' }, 'lemua'],
    ['khabar nai 2 din dhore, 8 jon manush, Dhalia', { people: 8, danger: 'food' }, 'dhalia'],
  ])('%s', (s, want, union) => { const r = readText(s); expect(r).toMatchObject(want); expect(r.place?.union_id).toBe(union) })
  it('hears "nobody is sick" correctly', () => {
    expect(readText('কেউ অসুস্থ নেই, ৪ জন আটকা').sick).toBeNull()
    expect(readText('no one is sick, 4 people trapped').sick).toBeNull()
  })
  it('does not read a phone number as people', () => expect(readText('call 01712345678 জন').people).toBeNull())
  it('forgives spelling of places', () => expect(findPlace('Phulgaji te pani')?.union_id).toBe('fulgazi'))
  it('returns nothing for an unknown place', () => expect(findPlace('somewhere near the river')).toBeNull())
})

describe('privacy before AI', () => {
  it('hides phones, e-mail, ID and names', () => {
    const s = hidePrivate('Ami Karim, amar nam Karim Uddin, phone +880 1712-345678, a@b.com, RQ4821. ৪ জন আটকা, ০১৭১২৩৪৫৬৭৮', ['Karim Uddin'])
    expect(s).not.toMatch(/Karim|Uddin|1712|a@b|4821|০১৭/)
    expect(s).toContain('৪ জন আটকা')
  })
  it('hides names in Bangla', () => expect(hidePrivate('আমার নাম রহিম মিয়া ফুলগাজী থেকে বলছি')).not.toContain('রহিম'))
})
it('phone forms match', () => {
  expect(phoneKey('+8801712345678')).toBe(phoneKey('০১৭১২৩৪৫৬৭৮'))
  expect(latinDigits('৪৮২১')).toBe('4821')
})
