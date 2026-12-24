// Runs the ten situations and writes what really happened to src/data/evidence.json and docs/TEST_SCENARIOS.md.
// Use: npm run scenarios
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
const run = spawnSync('npx', ['vitest', 'run', 'tests/scenarios.test.ts'], { shell: true, stdio: 'inherit', env: { ...process.env, EVIDENCE: '1' } })
const e = JSON.parse(readFileSync('src/data/evidence.json', 'utf8')), pass = e.rows.filter((r) => r.result === 'PASS').length, cell = (s) => String(s).replace(/\|/g, '/').replace(/\n/g, ' ')
const names = [...new Set(e.rows.map((r) => r.id.split('.')[0]))]
const out = [
  '# The ten test scenarios', '',
  'This file is written by `npm run scenarios`. Nothing in the column "What happened" was typed by hand. Last run: ' + e.madeAt.slice(0, 16).replace('T', ' ') + ' UTC.', '',
  '**' + pass + ' of ' + e.rows.length + ' checks pass, ' + (e.rows.length - pass) + ' fail.**', '',
  '**How it runs.** The real route handlers (`/api/report`, `/api/act`, `/api/staff`, `/api/drill`), the real worker, the real engine and a real Postgres in memory with our migrations. The network test also uses the real store of the phone. **What is a stand-in:** the account server (a test token stands for each role) and the network. All people and numbers are made up. No real alert was sent and nobody was called.', '',
  '**What it does not show.** It is not a test with real phones, a real SIM card or a real crew. What was tried on the live site is in [TEST_REPORT.md](../TEST_REPORT.md).', '',
]
for (const n of names) {
  const rows = e.rows.filter((r) => r.id.split('.')[0] === n)
  out.push('## ' + n + '. ' + rows[0].scenario, '', '| ID | Objective | Input | Expected | What happened | Result |', '|---|---|---|---|---|---|', ...rows.map((r) => '| ' + [r.id, r.objective, r.input, r.expected, r.actual, '**' + r.result + '**'].map(cell).join(' | ') + ' |'), '')
}
out.push('## Not run', '', '| ID | Objective | Why | Result |', '|---|---|---|---|',
  '| B1 | A real SMS from a real SIM card | No SIM phone is connected to the control room | **BLOCKED** |',
  '| B2 | QR between two real phones with no network | No second phone was at hand | **BLOCKED** |',
  '| B3 | A real crew account on the live site | No responder account exists yet; the same steps pass above | **BLOCKED** |', '')
writeFileSync('docs/TEST_SCENARIOS.md', out.join('\n'))
console.log(pass + ' of ' + e.rows.length + ' checks pass')
process.exit(run.status ?? 1)
