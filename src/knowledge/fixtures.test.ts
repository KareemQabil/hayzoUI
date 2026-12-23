/**
 * Runs every knowledge fixture against @hayzo/arabic. Test names start with the fixture id so the
 * evidence view can link recorded results to records. Split from the Arabic core suite when the core
 * became a package: a package test cannot import the workbench's knowledge base.
 */
import { describe, expect, test } from 'vitest'
import { FIXTURES } from './fixtures'

describe('fixtures', () => {
  for (const f of FIXTURES) {
    test(`${f.id} ${f.requirement}`, () => {
      const r = f.run()
      expect(r.actual).toBe(f.expected)
      expect(r.pass).toBe(true)
    })
  }
})
