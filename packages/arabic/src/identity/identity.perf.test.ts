import { describe, expect, test } from 'vitest'
import { generateRecords } from './fixtures/generate'
import { createIdentityIndex, findDuplicates, findSimilar } from './index'

// The budgets are wide: the file runs on shared machines. The README gives the times measured.
describe('at scale (invented records)', () => {
  for (const [id, size, families] of [['IDN-45', 30_000, 'few'], ['IDN-46', 100_000, 'many']] as const) {
    test(`${id} ${size} records, ${families} family names: within budget, every planted duplicate found, no false link (seed 7)`, { timeout: 180_000 }, () => {
      const { records, person } = generateRecords(size, 7, families)
      const start = performance.now()
      const report = findDuplicates(records)
      expect(performance.now() - start).toBeLessThan(90_000)
      expect(report.stats.compared).toBeLessThan(2_000_000)
      expect(report.stats.skippedRecords).toBe(0)

      let right = 0
      let wrong = 0
      for (const g of report.groups) for (const x of g.members) for (const y of g.members) if (x < y) person[x] === person[y] ? right++ : wrong++
      const sizes = new Map<number, number>()
      for (const p of person) sizes.set(p, (sizes.get(p) ?? 0) + 1)
      let planted = 0
      for (const n of sizes.values()) planted += (n * (n - 1)) / 2
      expect(planted).toBeGreaterThan(size / 25)
      expect({ right, wrong }).toEqual({ right: planted, wrong: 0 })
    })
  }

  test('IDN-47 findSimilar answers a key press over 50,000 records well inside 250 ms (median of 5)', { timeout: 60_000 }, () => {
    const { records } = generateRecords(50_000, 11, 'many')
    const index = createIdentityIndex(records)
    for (const name of ['م', 'محمد', 'محمد عب', 'محمد عبد الله الش', 'Mohamed Ahm', 'سارة كريم']) {
      const times: number[] = []
      for (let k = 0; k < 5; k++) {
        const start = performance.now()
        findSimilar({ name }, index)
        times.push(performance.now() - start)
      }
      times.sort((a, b) => a - b)
      expect(times[2]).toBeLessThan(250)
    }
  })
})
