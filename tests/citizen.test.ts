import { describe, expect, test } from 'vitest'
import { addNotices, areaNotices, floodState, isMobile, packFamily, readFamily, showPhone, sosNotice, sosState, type Seen } from '../src/core/citizen'

const seen = (x: Partial<Seen>): Seen => ({ id: 'a', code: 'FUL-001', incident: 'open', seen: false, job: null, ...x })
const job = (status: string) => ({ status, minutes: 12, updated_at: '2026-12-24T04:00:00Z', team: { name: 'নৌকা ৪' }, shelter: null })
const sos = { id: 'a', short: 'SOS-ABC234', mode: 'live' as const, received_at: '2026-12-24T03:00:00Z' as string | null }
const river = (level_m: number, measured_at = '2026-12-24T03:00:00Z') => ({ station: 'Parshuram', lat: 23.2, lng: 91.4, level_m, danger_m: 12, measured_at, source_url: null })

describe('what a citizen is told', () => {
  test('the status follows what the control room really did', () => {
    expect(sosState(false, undefined)).toBe('saved')
    expect(sosState(true, undefined)).toBe('sent')
    expect(sosState(true, seen({}))).toBe('review')
    expect(sosState(true, seen({ job: job('approved') }))).toBe('assigned')
    expect(sosState(true, seen({ job: job('on_way') }))).toBe('moving')
    expect(sosState(true, seen({ incident: 'rescued', job: job('done') }))).toBe('done')
    expect(sosState(true, seen({ incident: 'false' }))).toBe('closed')
  })
  test('an SOS still on the phone never looks received, whatever else is known', () => {
    expect(sosState(false, seen({ job: job('on_way') }))).toBe('saved')
    expect(sosNotice({ ...sos, received_at: null }, seen({ job: job('approved') }), 'x')).toBeNull()
  })
  test('a team is named only after it was sent', () => {
    expect(sosNotice(sos, seen({}), 'x')).toBeNull()
    expect(sosNotice(sos, seen({ job: job('approved') }), 'x')?.en).toContain('নৌকা ৪')
  })
  test('the same news is written once, newest first', () => {
    const one = sosNotice(sos, undefined, 'x'), two = sosNotice(sos, seen({ job: job('approved') }), 'x'), a = addNotices([], [one, null]), b = addNotices(a, [one, two])
    expect(a).toHaveLength(1)
    expect(b.map((x) => x.id)).toEqual(['sos:a:assigned', 'sos:a:sent'])
    expect(addNotices(b, [one, two])).toBe(b)
  })
  test('a warning comes only from a river above its danger level or a closed road', () => {
    const f = { shelters: [], areas: [], road_blocks: [{ id: 'r', lat: 1, lng: 1, radius_m: 90, affects: 'water' as const, label: 'সেতু', marked_at: '2026-12-24T02:00:00Z' }], water_levels: [river(11.9), { ...river(12.1), station: 'Feni' }] }
    expect(areaNotices(f, 'live').map((x) => x.en)).toEqual(['Feni: the river is above the danger level', 'A waterway is blocked'])
  })
  test('an old river reading is shown as unknown, never as safe', () => {
    const now = Date.parse('2026-12-24T04:00:00Z')
    expect(floodState([], now).state).toBe('unknown')
    expect(floodState([river(9, '2026-12-23T10:00:00Z')], now).state).toBe('unknown')
    expect(floodState([river(9), river(12.3)], now).state).toBe('danger')
    expect(floodState([river(11.6)], now).state).toBe('watch')
  })
  test('phone numbers of Bangladesh are read in every common form', () => {
    for (const s of ['01712345678', '+8801712-345678', '০১৭১২৩৪৫৬৭৮']) { expect(isMobile(s)).toBe(true); expect(showPhone(s)).toBe('01712-345678') }
    for (const s of ['0171234567', '01212345678', '999', '']) expect(isMobile(s)).toBe(false)
  })
  test('the family QR opens on another phone, and a damaged one does not', () => {
    const h = { code: 'RQ4821', token: 'abcdefghijklmnopqrstuvwx', mode: 'live' as const, people: 6, name: 'মোঃ করিম (মুন্সী বাড়ি) Jr.', union_id: 'fulgazi' }
    expect(readFamily(packFamily(h))).toEqual(h)
    for (const s of ['', 'v1.l.RQ4821', packFamily(h).replace('v1', 'v2'), packFamily(h).replace('RQ4821', '<b>')]) expect(readFamily(s)).toBeNull()
  })
})
