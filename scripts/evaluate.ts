/**
 * Compares ResQNet with "first come, first served" on made-up floods with a known answer.
 *   npm run evaluate            tuning floods: the settings were chosen on these
 *   npm run evaluate -- final   20 other floods, and writes src/data/results.json
 */
import { writeFileSync } from 'node:fs'
import { CONFIG } from '../src/core/config'
import { duplicates, judge, SETUP, simulate, speed, type Out, type Way } from './flood'

const final = process.argv.includes('final'), seeds = final ? Array.from({ length: 20 }, (_, k) => 4001 + k) : [1, 2, 3, 4]
const loads = { busy: { ...SETUP, reports: 90, boats: 14, trucks: 4, ambulances: 3 }, overload: SETUP }, ways: Way[] = ['fcfs_reports', 'fcfs_incidents', 'nearest', 'resqnet']
const round = (n: number) => Math.round(n * 10) / 10
const avg = (l: Out[]) => Object.fromEntries(Object.keys(l[0]).map((k) => [k, round(l.reduce((s, o) => s + o[k as keyof Out], 0) / l.length)])) as Out
const out: Record<string, unknown> = {}
for (const [name, setup] of Object.entries(loads)) {
  const runs = Object.fromEntries(ways.map((w) => [w, seeds.map((s) => simulate(s, w, setup))])) as Record<Way, Out[]>, table = Object.fromEntries(ways.map((w) => [w, avg(runs[w])]))
  const better = seeds.filter((_, k) => runs.resqnet[k].meanWaitGrave < runs.fcfs_reports[k].meanWaitGrave).length
  console.log(name, `shorter wait for severe cases in ${better} of ${seeds.length} floods`); console.table(table)
  out[name] = { setup, table, better }
}
const d = seeds.slice(0, 10).map((s) => duplicates(s)).reduce((a, b) => { for (const k of Object.keys(a) as (keyof typeof a)[]) a[k] += b[k]; return a })
const prf = (tp: number, fp: number, fn: number) => { const p = tp / (tp + fp), r = tp / (tp + fn); return { precision: round(p * 100), recall: round(r * 100), f1: round((200 * p * r) / (p + r)) } }
const dup = { ...prf(d.tp, d.fp, d.fn), ...d, exactRecall: round((d.exactFound / d.exact) * 100), simple: prf(d.stp, d.sfp, d.sfn) }, sp = speed(1000)
const j = seeds.slice(0, 10).map((s) => judge(s)).reduce((a, b) => { for (const k of Object.keys(a) as (keyof typeof a)[]) a[k] += b[k]; return a }), pct = (a: number, b: number) => round((a / b) * 100)
const scores = { reliabilityAuc: pct(j.wins, j.pairs), falseAlarms: j.fake, falseCalledFirst: pct(j.fakeCalled, j.fake), realIncidents: j.real, realCalledFirst: pct(j.realCalled, j.real), severe: j.grave, severeNamedHigh: pct(j.graveHigh, j.grave), others: j.rest, othersNamedHigh: pct(j.restHigh, j.rest), callFirst: prf(j.fakeCalled, j.realCalled, j.fake - j.fakeCalled), severeNamed: prf(j.graveHigh, j.restHigh, j.grave - j.graveHigh), falseDoubted: pct(j.fakeDoubted, j.fake), realDoubted: pct(j.realDoubted, j.real) }
console.log(dup, sp, scores)
if (final) writeFileSync('src/data/results.json', JSON.stringify({ madeAt: new Date().toISOString(), seeds: seeds.length, ...out, dup, scores, speed: sp, settings: { linkAt: CONFIG.duplicate.linkAt, reviewAt: CONFIG.duplicate.reviewAt } }, null, 1))
