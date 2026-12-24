// Runs every automated test and writes the real outcome to src/data/tests.json, which /results shows.
// Use: npm run proof
import { spawnSync } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
const tmp = 'node_modules/.proof.json'
const run = spawnSync('npx', ['vitest', 'run', '--reporter=json', `--outputFile=${tmp}`], { shell: true, stdio: ['ignore', 'ignore', 'inherit'] })
const r = JSON.parse(readFileSync(tmp, 'utf8')); rmSync(tmp)
const groups = {}
for (const f of r.testResults) for (const t of f.assertionResults) (groups[t.ancestorTitles[0] ?? 'load and separation'] ??= []).push([t.title, t.status === 'passed' ? 1 : 0])
writeFileSync('src/data/tests.json', `${JSON.stringify({ madeAt: new Date().toISOString(), total: r.numTotalTests, passed: r.numPassedTests, groups }, null, 1)}\n`)
for (const f of r.testResults) for (const t of f.assertionResults) if (t.status !== 'passed') console.log('NOT PASSED:', t.title, t.failureMessages.join('\n').slice(0, 900))
console.log(`${r.numPassedTests} of ${r.numTotalTests} tests passed`)
// Every name that /results shows needs its Bangla form.
const { testBn } = await import('../src/data/tests_bn.ts'), { SCENARIOS } = await import('../src/data/scenarios.ts')
const missing = SCENARIOS.flatMap((s) => s.groups).flatMap((g) => groups[g] ? groups[g].map((x) => x[0]).filter((x) => !testBn(x)) : [`group "${g}"`])
if (missing.length) console.log('NO BANGLA NAME:', missing.join(' | '))
process.exit(missing.length ? 1 : run.status ?? 1)
