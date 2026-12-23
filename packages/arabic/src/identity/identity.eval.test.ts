import { describe, expect, test } from 'vitest'
import { compareIdentity, type IdentityVerdict } from './index'
import { buildPairs } from './fixtures/build'
import { DEV_ROWS } from './fixtures/pairs-dev'
import { TEST_ROWS } from './fixtures/pairs-test'

type Counts = Record<IdentityVerdict, number>
interface Outcome {
  samePerson: Counts
  different: Counts
  /** «same» on two people. */
  falseMerges: string[]
  /** «different» on one person. */
  missed: string[]
  byPhenomenon: Map<string, { people: 'one' | 'two'; counts: Counts }>
}

const zero = (): Counts => ({ same: 0, likely: 0, unsure: 0, different: 0 })

function evaluate(rows: string, seed: number): Outcome {
  const out: Outcome = { samePerson: zero(), different: zero(), falseMerges: [], missed: [], byPhenomenon: new Map() }
  for (const p of buildPairs(rows, seed)) {
    const { verdict } = compareIdentity(p.a, p.b, p.options)
    ;(p.samePerson ? out.samePerson : out.different)[verdict]++
    if (!p.samePerson && verdict === 'same') out.falseMerges.push(p.row)
    if (p.samePerson && verdict === 'different') out.missed.push(p.row)
    const key = p.phenomenon
    const row = out.byPhenomenon.get(key) ?? { people: p.samePerson ? 'one' : 'two', counts: zero() }
    row.counts[verdict]++
    out.byPhenomenon.set(key, row)
  }
  return out
}

/** The table of the README: phenomenon → same/likely/unsure/different. */
const table = (o: Outcome): Record<string, string> => Object.fromEntries([...o.byPhenomenon].map(([k, v]) => [k, `${v.people}: ${v.counts.same}/${v.counts.likely}/${v.counts.unsure}/${v.counts.different}`]))

describe('evaluation on labelled synthetic pairs', () => {
  const dev = evaluate(DEV_ROWS, 1)
  const held = evaluate(TEST_ROWS, 2)

  test('IDN-41 the set has at least 400 pairs, more hard negatives than positives, and the splits share only two bare common names', () => {
    const rows = (s: string): string[] => s.trim().split('\n').map((r) => r.split('|').slice(2, 4).join('|'))
    const all = [...rows(DEV_ROWS), ...rows(TEST_ROWS)]
    expect(all.length).toBe(490)
    for (const o of [dev, held]) expect(o.different.same + o.different.likely + o.different.unsure + o.different.different).toBeGreaterThan(o.samePerson.same + o.samePerson.likely + o.samePerson.unsure + o.samePerson.different)
    // Two bare common names are in both on purpose, with other fields.
    const inTest = new Set(rows(TEST_ROWS))
    expect([...new Set(rows(DEV_ROWS).filter((r) => inTest.has(r)))].sort()).toEqual(['أحمد علي|أحمد علي', 'محمد حسن|محمد حسن'].sort())
  })

  test('IDN-42 no false merge: two people never get «same», in either split', () => {
    expect(dev.falseMerges).toEqual([])
    expect(held.falseMerges).toEqual([])
  })

  test('IDN-43 the totals of the README', () => {
    expect({ dev: [dev.samePerson, dev.different], test: [held.samePerson, held.different] }).toMatchInlineSnapshot(`
      {
        "dev": [
          {
            "different": 0,
            "likely": 12,
            "same": 96,
            "unsure": 0,
          },
          {
            "different": 100,
            "likely": 8,
            "same": 0,
            "unsure": 29,
          },
        ],
        "test": [
          {
            "different": 0,
            "likely": 13,
            "same": 94,
            "unsure": 1,
          },
          {
            "different": 98,
            "likely": 9,
            "same": 0,
            "unsure": 30,
          },
        ],
      }
    `)
    expect([...dev.missed, ...held.missed]).toEqual([])
  })

  test('IDN-44 the table by phenomenon of the README, test split', () => {
    expect(table(held)).toMatchInlineSnapshot(`
      {
        "aal": "two: 0/0/0/4",
        "chat": "one: 5/1/0/0",
        "common-name": "two: 0/0/15/0",
        "family": "two: 0/0/0/18",
        "father": "two: 0/0/0/10",
        "gender": "two: 0/0/4/0",
        "id-conflict": "two: 0/0/5/3",
        "identifier": "one: 5/0/0/0",
        "kunya": "one: 5/0/0/0",
        "latin": "one: 21/3/0/0",
        "latin-near": "two: 0/4/0/16",
        "latlat": "one: 6/0/0/0",
        "lineage": "one: 6/0/0/0",
        "middle": "one: 8/1/0/0",
        "name-only": "one: 0/3/0/0",
        "near-name": "two: 0/0/1/34",
        "order": "one: 3/0/0/0",
        "parent": "two: 0/0/0/8",
        "placeholder": "two: 0/0/2/1",
        "role-mail": "two: 0/0/1/1",
        "space": "one: 8/2/0/0",
        "spelling": "one: 11/1/0/0",
        "tashkeel": "one: 6/0/0/0",
        "title": "one: 9/0/0/0",
        "typo": "one: 1/2/1/0",
        "uncle": "two: 0/5/0/0",
        "unrelated": "two: 0/0/2/3",
      }
    `)
  })
})
