import fs from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { audit } from '../src/index.ts'
import { mulberry32, removeDir, tempProject } from './helpers.ts'

let dir = ''
afterAll(() => {
  if (dir) removeDir(dir)
})

describe('performance budget', () => {
  test('AUD-66 seed 7: 2,000 generated files are audited in each JavaScript mode within a generous 30 s budget', () => {
    const random = mulberry32(7)
    const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T
    const classes = ['flex', 'ml-2', 'ps-4', 'text-left', 'gap-2', 'rounded-md', 'items-center', 'pr-3', 'text-sm', 'font-medium']
    const decls = ['margin-left: 4px', 'padding-inline: 8px', 'color: red', 'text-align: left', 'display: flex', 'letter-spacing: .02em', 'gap: 4px']
    const files: Record<string, string> = {}
    for (let i = 0; i < 2000; i++) {
      const folder = `src/m${i % 40}/p${i % 7}`
      if (i % 4 === 0) {
        let css = ''
        for (let r = 0; r < 30; r++) css += `.c${i}-${r} { ${pick(decls)}; ${pick(decls)}; ${pick(decls)} }\n`
        files[`${folder}/s${i}.css`] = css
      } else if (i % 4 === 1) {
        files[`${folder}/u${i}.ts`] =
          `export function f${i}(rows: { price: number; name: string }[], q: string) {\n` +
          `  const total = rows.reduce((s, r) => s + r.price, 0)\n`.repeat(8) +
          `  return rows.filter((r) => r.name.toLowerCase().includes(q.toLowerCase())).map((r) => (r.price * 1.15).toFixed(2))\n}\n`
      } else {
        let jsx = `import { ChevronRight } from 'lucide-react'\nexport function C${i}({ count }: { count: number }) {\n  return (\n    <div className="${pick(classes)} ${pick(classes)}">\n`
        for (let r = 0; r < 25; r++) jsx += `      <span className="${pick(classes)} ${pick(classes)} ${pick(classes)}">{count} items</span>\n`
        jsx += `      <input type="number" onChange={(e) => parseFloat(e.target.value)} />\n      <ChevronRight />\n    </div>\n  )\n}\n`
        files[`${folder}/C${i}.tsx`] = jsx
      }
    }
    // Things that must be skipped quickly.
    files['node_modules/big/index.js'] = 'x'.repeat(200000)
    files['dist/bundle.js'] = 'x'.repeat(200000)
    dir = tempProject(files)
    expect(fs.readdirSync(path.join(dir, 'src')).length).toBe(40)

    for (const jsMode of ['ast', 'regex'] as const) {
      const started = performance.now()
      const r = audit('.', { root: dir, jsMode })
      const elapsed = performance.now() - started
      expect(r.summary.filesScanned).toBe(2000)
      expect(r.summary.total).toBeGreaterThan(20000)
      expect(r.skipped).toEqual([])
      expect(elapsed, `${jsMode}: ${Math.round(elapsed)} ms`).toBeLessThan(30000)
      console.info(`AUD-66 ${jsMode}: ${Math.round(elapsed)} ms for 2000 files, ${r.summary.total} findings`)
    }
  }, 90000)
})
