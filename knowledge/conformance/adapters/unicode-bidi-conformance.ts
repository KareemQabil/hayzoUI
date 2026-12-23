import type { StubAdapter } from '../types'

/**
 * unicode-bidi-conformance (2 cases, verified) — STUB, waiting for @hayzo/arabic/bidi and for the two files.
 *
 * Each case names one file of the Unicode Character Database 18.0.0 (BidiTest.txt, 770,241 cases;
 * BidiCharacterTest.txt, 91,707 cases) by URL and sha256, and expects `{ cases, failures: 0 }`.
 * The files are about 7 MB each and are not in this repository.
 *
 * To wire it: change `kind` to 'ready'; in `skip`, return 'not-machine-checkable' with the path that was looked
 * for when the file is absent (never download in a test); in `run`, check the file's sha256 against
 * `input.sha256` first, run every line through the resolver, and return `{ cases, failures }`.
 *
 * If the bidi module already runs these files in its own test, wire that harness here rather than a second
 * parser, so there is one count.
 */
export const adapter: StubAdapter = {
  kind: 'stub',
  set: 'unicode-bidi-conformance',
  module: 'bidi',
  from: '@hayzo/arabic/bidi',
  needs: ['a UAX #9 resolver driven by bidi classes (BidiTest.txt) and by code points (BidiCharacterTest.txt)', 'BidiTest.txt and BidiCharacterTest.txt of UCD 18.0.0 on disk, verified by sha256'],
  notes: 'Not runnable offline from the corpus alone: the expectation is a count over two external files.',
}
