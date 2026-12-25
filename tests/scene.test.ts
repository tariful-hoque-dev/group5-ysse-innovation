import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

const read = (f: string) => readFileSync(f, 'utf8')

test('every file the offline helper keeps is really in the app, with the picture of the login page', () => {
  const files = [...read('public/sw.js').match(/const FILES = \[(.*?)\]/)![1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  expect(files).toContain('/scene-map.svg')
  expect(files).toContain('/scene-lens.svg')
  for (const f of files.filter((x) => x !== '/manifest.webmanifest')) expect(existsSync('public' + f), f).toBe(true)
})
test('the login picture is small, has no script and is called a drawing', () => {
  for (const f of ['public/scene-map.svg', 'public/scene-lens.svg']) {
    const s = read(f)
    expect(s.length).toBeLessThan(90_000)
    expect(s).not.toMatch(/<script|href=|onload/)
  }
  expect(read('src/ui/scene.tsx')).toContain('আঁকা ছবি, এখনকার খবর নয়')
})
