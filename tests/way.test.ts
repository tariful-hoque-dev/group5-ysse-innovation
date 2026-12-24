import { describe, expect, it } from 'vitest'
import { insideUnion, unionAt, UNIONS } from '@/core/geo'
import { Router } from '@/core/roads'
import type { RoadBlock } from '@/core/types'
import { HOSPITALS } from '@/data/hospitals'
import { nearbyPlace } from '@/ui/place'

describe('the way to a hospital', () => {
  it('finds a road route from the middle of every union to every hospital', () => {
    const r = new Router([]), bad: string[] = []
    for (const u of UNIONS) for (const h of HOSPITALS) {
      const x = r.trip(u, h, 'ambulance', null)
      if (!x.ok || x.route.length < 4 || x.distance_m < 1) bad.push(`${u.id} > ${h.en}: ${x.ok ? 'short' : x.why}`)
      else { expect(x.route[0]).toEqual([u.lat, u.lng]); expect(x.route.at(-1)).toEqual([h.lat, h.lng]) }
    }
    expect(bad).toEqual([])
  })
  it('does not use a road that is marked closed', () => {
    const from = { lat: 23.128, lng: 91.437 }, to = HOSPITALS.find((h) => h.id === '2333176632')!, a = new Router([]).trip(from, to, 'ambulance', null)
    if (!a.ok) throw new Error('no way')
    const [lat, lng] = a.route[Math.floor(a.route.length / 2)], block = { id: 'b', mode: 'drill', lat, lng, radius_m: 200, affects: 'road', label: '', marked_by: '', marked_at: '', cleared_at: null } as RoadBlock
    const b = new Router([block]).trip(from, to, 'ambulance', null)
    expect(b.ok ? b.distance_m > a.distance_m : b.why === 'blocked').toBe(true)
  })
})
describe('the address of a point', () => {
  it('knows the upazila and union with no internet, and a known place nearby', () => {
    for (const u of UNIONS) { const p = u.poly.reduce((s, q) => ({ lat: s.lat + q[0] / u.poly.length, lng: s.lng + q[1] / u.poly.length }), { lat: 0, lng: 0 }); if (insideUnion(p, u)) expect(unionAt(p)?.upazila_bn).toBeTruthy() }
    const near = nearbyPlace({ lat: 23.00682, lng: 91.39653 })!
    expect(near.p.kind).not.toBe('place'); expect(near.m).toBeLessThan(1500)
  })
  it('says nothing about a point far from everything', () => expect(nearbyPlace({ lat: 24.9, lng: 89 })).toBeNull())
})
