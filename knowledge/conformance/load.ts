import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { FixtureCase, FixtureSet } from './types'

const FIXTURES = fileURLToPath(new URL('../data/fixtures/', import.meta.url))

interface FixtureDocument {
  id: string
  provenance: { confidence: FixtureSet['confidence']; method: string }
  data: { rules?: string[]; cases: FixtureCase[]; shared?: unknown }
}

/** Every fixture set of the imported corpus, in file-name order. Read from knowledge/data/fixtures, never changed. */
export function loadFixtureSets(): FixtureSet[] {
  return fs
    .readdirSync(FIXTURES)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const doc = JSON.parse(fs.readFileSync(FIXTURES + file, 'utf8')) as FixtureDocument
      return {
        id: doc.id,
        confidence: doc.provenance.confidence,
        method: doc.provenance.method,
        rules: doc.data.rules ?? [],
        cases: doc.data.cases,
        shared: doc.data.shared ?? null,
      }
    })
}
