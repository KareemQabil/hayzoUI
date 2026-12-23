import { parsePhoneEG } from '@hayzo/arabic'
import type { FixtureCase, ReadyAdapter, Skip } from '../../types'

interface PhoneInput {
  text: string
  region: string
}
type PhoneExpected = { status?: string; e164?: string | null; error?: string }

/**
 * Both phone sets run against `parsePhoneEG` of the flat phone module, which knows Egyptian mobiles only.
 *
 * Input mapping     `{ text, region: 'EG' }` → `parsePhoneEG(text)`.
 * Result reshaping  `status`, and `e164` / the error code when the expectation states them.
 * Comparison        deep equality.
 * Not run           cases of another region, and "format-only" cases (an expected E.164 with no claim of
 *                   validity): both need the multi-region parser of @hayzo/arabic/phone. When that module is
 *                   promoted in knowledge/graph/claims.json, replace this adapter with one over `parsePhone`
 *                   and delete the two skip branches.
 */
export function phoneEgAdapter(set: string): ReadyAdapter {
  return {
    kind: 'ready',
    set,
    module: 'phone-eg',
    functions: ['parsePhoneEG'],
    skip(c: FixtureCase): Skip | null {
      const { region } = c.input as PhoneInput
      const expected = c.expected as PhoneExpected
      if (region !== 'EG') return { reason: 'needs-module', detail: `region ${region}: parsePhoneEG parses Egyptian numbers only; needs parsePhone from @hayzo/arabic/phone` }
      if (expected.status === undefined) return { reason: 'needs-module', detail: 'format-only expectation (cleaned E.164, no validity claim); needs a region-neutral cleaner' }
      return null
    },
    run(c) {
      const expected = c.expected as PhoneExpected
      const result = parsePhoneEG((c.input as PhoneInput).text)
      const actual: Record<string, unknown> = { status: result.status }
      if ('e164' in expected) actual.e164 = result.e164
      if ('error' in expected) actual.error = result.error?.code
      return actual
    },
    expected: (c) => c.expected,
  }
}
