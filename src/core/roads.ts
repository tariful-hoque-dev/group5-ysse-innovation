import roadsJson from '../data/roads.json'
import { CONFIG } from './config'
import { distanceM, inServiceArea } from './geo'
import type { LatLng, RoadBlock, Team, TeamKind, Water } from './types'

type Edge = { a: number; b: number; cls: number; len: number; pts: [number, number][] }
const RAW = roadsJson as unknown as { nodes: [number, number][]; edges: [number, number, number, number, number[]][] }
export const NODES = RAW.nodes
export const EDGES: Edge[] = RAW.edges.map(([a, b, cls, len, mid]) => {
  const pts: [number, number][] = [NODES[a]]
  for (let i = 0; i < mid.length; i += 2) pts.push([mid[i], mid[i + 1]])
  pts.push(NODES[b])
  return { a, b, cls, len, pts }
})
const ADJ: number[][] = NODES.map(() => [])
EDGES.forEach((e, i) => { ADJ[e.a].push(i); ADJ[e.b].push(i) })

/** Closest point on a line, in metres, with the share of the line before it. */
function nearestOnLine(p: LatLng, pts: [number, number][]) {
  const kx = 111320 * Math.cos((p.lat * Math.PI) / 180), ky = 110540
  let best = Infinity, at = 0, sum = 0, point: [number, number] = pts[0]
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = (pts[i][1] - p.lng) * kx, ay = (pts[i][0] - p.lat) * ky
    const bx = (pts[i + 1][1] - p.lng) * kx, by = (pts[i + 1][0] - p.lat) * ky
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy)
    const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (L * L))) : 0
    const d = Math.hypot(ax + t * dx, ay + t * dy)
    if (d < best) {
      best = d; at = sum + t * L
      point = [pts[i][0] + t * (pts[i + 1][0] - pts[i][0]), pts[i][1] + t * (pts[i + 1][1] - pts[i][1])]
    }
    sum += L
  }
  return { d: best, share: sum ? at / sum : 0, point }
}
/** Bends a straight boat line around the blocked places it would cross. */
function goAround(from: LatLng, to: LatLng, hits: RoadBlock[]): [number, number][] {
  const kx = 111320 * Math.cos((from.lat * Math.PI) / 180), ky = 110540
  const dx = (to.lng - from.lng) * kx, dy = (to.lat - from.lat) * ky, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L
  const bends = hits.map((b) => {
    const bx = (b.lng - from.lng) * kx, by = (b.lat - from.lat) * ky, on = bx * ux + by * uy, off = by * ux - bx * uy
    return { on, side: off > 0 ? off - b.radius_m * 1.5 : off + b.radius_m * 1.5, r: b.radius_m * 1.5 }
  }).sort((a, b) => a.on - b.on)
  const at = (on: number, side: number): [number, number] => { const k = Math.max(0, Math.min(L, on)); return [from.lat + (uy * k + ux * side) / ky, from.lng + (ux * k - uy * side) / kx] }
  return [[from.lat, from.lng], ...bends.flatMap((b) => [at(b.on - b.r, b.side), at(b.on + b.r, b.side)]), [to.lat, to.lng]]
}
/** How far a point is from the nearest known road. */
export const nearestRoad = (p: LatLng) => {
  let best = { d: Infinity, point: [0, 0] as [number, number] }
  for (const e of EDGES) { const n = nearestOnLine(p, e.pts); if (n.d < best.d) best = n }
  return best
}

type Snap = { edge: number; share: number; d: number; point: [number, number] }
export type Trip =
  | { ok: true; minutes: number; distance_m: number; route: [number, number][]; detour: boolean; /** Our road map does not reach this place, so time and way are only an estimate. */ guess?: boolean }
  | { ok: false; why: 'too_deep' | 'too_shallow' | 'no_road' | 'blocked' | 'too_far' }

/** Works the same on the server and offline on a responder's phone. */
export class Router {
  private closed = new Set<number>()
  private waterBlocks: RoadBlock[]
  private trees = new Map<string, { cost: Float64Array; via: Int32Array; snap: Snap | null }>()
  private snaps = new Map<string, Snap | null>()
  constructor(blocks: RoadBlock[]) {
    const active = blocks.filter((b) => !b.cleared_at)
    this.waterBlocks = active.filter((b) => b.affects !== 'road')
    for (const b of active.filter((b) => b.affects !== 'water'))
      EDGES.forEach((e, i) => { if (nearestOnLine(b, e.pts).d <= Math.max(30, b.radius_m)) this.closed.add(i) })
  }
  private snap(p: LatLng): Snap | null {
    const key = `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`
    if (this.snaps.has(key)) return this.snaps.get(key)!
    let best: Snap | null = null
    for (let i = 0; i < EDGES.length; i++) {
      if (this.closed.has(i)) continue
      const n = nearestOnLine(p, EDGES[i].pts)
      if (!best || n.d < best.d) best = { edge: i, ...n }
    }
    this.snaps.set(key, best)
    return best
  }
  private tree(from: LatLng, kind: 'truck' | 'ambulance') {
    const key = `${kind}${from.lat.toFixed(5)},${from.lng.toFixed(5)}`
    const hit = this.trees.get(key)
    if (hit) return hit
    const cost = new Float64Array(NODES.length).fill(Infinity), via = new Int32Array(NODES.length).fill(-1)
    const snap = this.snap(from), speed = CONFIG.team.road[kind]
    const heap: [number, number][] = []
    const push = (c: number, n: number) => {
      heap.push([c, n])
      for (let i = heap.length - 1; i > 0; ) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p }
    }
    const pop = () => {
      const top = heap[0], last = heap.pop()!
      if (heap.length) {
        heap[0] = last
        for (let i = 0; ; ) {
          let s = i
          for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[s][0]) s = c
          if (s === i) break;
          [heap[s], heap[i]] = [heap[i], heap[s]]; i = s
        }
      }
      return top
    }
    const mins = (e: Edge) => (e.len / 1000 / speed[e.cls]) * 60
    if (snap) {
      const e = EDGES[snap.edge]
      cost[e.a] = mins(e) * snap.share; cost[e.b] = mins(e) * (1 - snap.share)
      push(cost[e.a], e.a); push(cost[e.b], e.b)
      while (heap.length) {
        const [c, n] = pop()
        if (c > cost[n]) continue
        for (const i of ADJ[n]) {
          if (this.closed.has(i)) continue
          const x = EDGES[i], m = x.a === n ? x.b : x.a, k = c + mins(x)
          if (k < cost[m]) { cost[m] = k; via[m] = i; push(k, m) }
        }
      }
    }
    const res = { cost, via, snap }
    this.trees.set(key, res)
    return res
  }
  trip(from: LatLng, to: LatLng, kind: TeamKind, water: Water): Trip {
    const T = CONFIG.team
    if (water != null && water > T.maxWater[kind]) return { ok: false, why: 'too_deep' }
    if (kind === 'boat' && water != null && water < T.boatMinWater) return { ok: false, why: 'too_shallow' }
    const straight = distanceM(from, to)
    if (straight > T.maxReachM) return { ok: false, why: 'too_far' }
    if (kind === 'boat' || kind === 'foot') {
      const line: [number, number][] = [[from.lat, from.lng], [to.lat, to.lng]]
      const hits = kind === 'boat' ? this.waterBlocks.filter((b) => nearestOnLine(b, line).d <= b.radius_m) : []
      const d = straight * (kind === 'boat' ? T.boatDetour : 1.2) * (1 + 0.4 * hits.length)
      return { ok: true, minutes: (d / 1000 / (kind === 'boat' ? T.boatSpeed : T.footSpeed)) * 60, distance_m: Math.round(d), route: hits.length ? goAround(from, to, hits) : line, detour: hits.length > 0 }
    }
    if (!inServiceArea(to) || !inServiceArea(from)) {
      const d = straight * T.guessDetour
      return { ok: true, minutes: (d / 1000 / T.road[kind][3]) * 60, distance_m: Math.round(d), route: [[from.lat, from.lng], [to.lat, to.lng]], detour: false, guess: true }
    }
    const end = this.snap(to), t = this.tree(from, kind), start = t.snap
    if (!end || !start || end.d > T.roadReachM) {
      return { ok: false, why: this.closed.size && nearestRoad(to).d <= T.roadReachM ? 'blocked' : 'no_road' }
    }
    const speed = T.road[kind], e = EDGES[end.edge], m = (e.len / 1000 / speed[e.cls]) * 60
    const walk = (end.d / 1000 / T.footSpeed) * 60
    const viaA = t.cost[e.a] + m * end.share, viaB = t.cost[e.b] + m * (1 - end.share)
    const same = start.edge === end.edge ? m * Math.abs(start.share - end.share) : Infinity
    const best = Math.min(viaA, viaB, same)
    if (!Number.isFinite(best)) return { ok: false, why: 'blocked' }
    const route: [number, number][] = [[to.lat, to.lng], end.point]
    let dist = end.d + start.d
    if (best === same) dist += e.len * Math.abs(start.share - end.share)
    else {
      let n = best === viaA ? e.a : e.b
      dist += e.len * (best === viaA ? end.share : 1 - end.share)
      const along = (pts: [number, number][], share: number, toA: boolean) => {
        const k = Math.round(share * (pts.length - 1))
        return toA ? pts.slice(0, k + 1).reverse() : pts.slice(k)
      }
      route.push(...along(e.pts, end.share, best === viaA).slice(1))
      while (t.via[n] >= 0) {
        const x = EDGES[t.via[n]]
        route.push(...(x.b === n ? [...x.pts].reverse() : x.pts).slice(1))
        dist += x.len
        n = x.b === n ? x.a : x.b
      }
      const s = EDGES[start.edge]
      dist += s.len * (n === s.a ? start.share : 1 - start.share)
    }
    route.push(start.point, [from.lat, from.lng])
    return { ok: true, minutes: best + walk, distance_m: Math.round(dist), route: route.reverse(), detour: false }
  }
  /** Quickest team that could go at all, for the priority score. */
  quickest(to: LatLng, water: Water, teams: Team[]): number | null {
    let best: number | null = null
    for (const t of teams) {
      if (t.status === 'offline') continue
      const r = this.trip(t, to, t.kind, water)
      if (r.ok && (best === null || r.minutes < best)) best = r.minutes
    }
    return best
  }
}
