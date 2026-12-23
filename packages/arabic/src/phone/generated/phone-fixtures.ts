/* eslint-disable */
/**
 * GENERATED FILE — do not edit by hand. Corpus phone fixtures for the tests of @hayzo/arabic/phone. Not imported by runtime code.
 *
 * Generator: knowledge/compile/phone.mjs
 * Corpus:    hayzo-kb @ b833d48
 * Sources (corpus path, sha256 prefix of the file read):
 *   data/fixtures/phones-harvested.json  c8210c2a874e0d63
 *   data/fixtures/phone-inputs.json  ef10df30ecbdd22b
 * Upstream, as recorded in the corpus provenance:
 *   Google libphonenumber v9.0.43 (86ea33cee5c22ab7e23b3de368e7cc7fa439a2b7) (Apache-2.0)
 *
 * libphonenumber metadata is Apache-2.0 licensed: https://www.apache.org/licenses/LICENSE-2.0
 * Regenerate: HAYZO_KB=<corpus>/data node knowledge/compile/phone.mjs
 */

export interface PhoneFixtureCase {
  readonly id: string
  readonly text: string
  readonly region: string
  /**
   * `valid` / `invalid`: a statement under the owner's contract arabic.phone.eg.v1 (Egyptian mobiles only).
   * `format-only`: a cleaned string with no claim of validity. `null`: the corpus has no expectation (needs-expected).
   */
  readonly expected:
    | { readonly kind: 'valid'; readonly e164: string }
    | { readonly kind: 'invalid'; readonly error: string }
    | { readonly kind: 'format-only'; readonly e164: string }
    | null
  readonly tags: readonly string[]
}

export interface PhoneFixtureSet {
  readonly id: string
  readonly confidence: 'verified' | 'needs-review' | 'unverified'
  readonly cases: readonly PhoneFixtureCase[]
}

export const PHONE_FIXTURE_SETS: readonly PhoneFixtureSet[] = [
  {
    id: "phones-harvested",
    confidence: "verified",
    cases: [
      {"id":"PH-F01","text":"01012345678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["valid","EG"]},
      {"id":"PH-F02","text":"٠١٠١٢٣٤٥٦٧٨","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["valid","EG"]},
      {"id":"PH-F03","text":"+20 10 1234 5678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["valid","EG"]},
      {"id":"PH-F04","text":"0101234567","region":"EG","expected":{"kind":"invalid","error":"too-short"},"tags":["invalid","EG"]},
      {"id":"PH-F05","text":"01312345678","region":"EG","expected":{"kind":"invalid","error":"invalid-prefix"},"tags":["invalid","EG"]},
      {"id":"PH-F06","text":"010l2345678","region":"EG","expected":{"kind":"invalid","error":"invalid-character"},"tags":["invalid","EG"]},
    ],
  },
  {
    id: "phone-inputs",
    confidence: "needs-review",
    cases: [
      {"id":"PI-001","text":"۰۱۰۱۲۳۴۵۶۷۸","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["arabext","EG"]},
      {"id":"PI-002","text":"010 1234 5678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["spaces","EG"]},
      {"id":"PI-003","text":"010-1234-5678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["dashes","EG"]},
      {"id":"PI-004","text":"(010) 1234 5678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["parentheses","EG"]},
      {"id":"PI-005","text":"010.1234.5678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["dots","EG"]},
      {"id":"PI-006","text":"+201012345678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["plus","EG"]},
      {"id":"PI-007","text":"+٢٠ ١٠ ١٢٣٤ ٥٦٧٨","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["plus","arab","spaces","EG"]},
      {"id":"PI-008","text":"00201012345678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["double-zero","EG"]},
      {"id":"PI-009","text":"٠٠٢٠١٠١٢٣٤٥٦٧٨","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["double-zero","arab","EG"]},
      {"id":"PI-010","text":"201012345678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["country-code-no-plus","EG"]},
      {"id":"PI-011","text":"1012345678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["no-leading-zero","EG"]},
      {"id":"PI-012","text":"+2001012345678","region":"EG","expected":{"kind":"invalid","error":"too-long"},"tags":["plus","trunk-zero-kept","EG"]},
      {"id":"PI-013","text":"\u200f01012345678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["bidi-control","pasted","EG"]},
      {"id":"PI-014","text":"\u200e+20 10 1234 5678\u200e","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["bidi-control","pasted","plus","EG"]},
      {"id":"PI-015","text":"\u202a+20 10 1234 5678\u202c","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["bidi-control","pasted","plus","EG"]},
      {"id":"PI-016","text":"٠١٠\u00a0١٢٣٤\u00a0٥٦٧٨","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["nbsp","arab","EG"]},
      {"id":"PI-017","text":"010\u202f1234\u202f5678","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["nnbsp","EG"]},
      {"id":"PI-018","text":" 01012345678 ","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["whitespace","EG"]},
      {"id":"PI-019","text":"0101234567٨","region":"EG","expected":{"kind":"valid","e164":"+201012345678"},"tags":["mixed-digit-systems","EG"]},
      {"id":"PI-020","text":"010123456789","region":"EG","expected":{"kind":"invalid","error":"too-long"},"tags":["length","EG"]},
      {"id":"PI-021","text":"02 2345 6789","region":"EG","expected":{"kind":"invalid","error":"too-short"},"tags":["landline","EG"]},
      {"id":"PI-022","text":"+966501234567","region":"EG","expected":{"kind":"invalid","error":"invalid-prefix"},"tags":["other-country","EG"]},
      {"id":"PI-023","text":"010-1234-567O","region":"EG","expected":{"kind":"invalid","error":"invalid-character"},"tags":["look-alike","EG"]},
      {"id":"PI-024","text":"٠١٠ ١٢٣٤ ٥٦٧٨ تحويلة 12","region":"EG","expected":{"kind":"invalid","error":"invalid-character"},"tags":["extension","EG"]},
      {"id":"PI-025","text":"++201012345678","region":"EG","expected":{"kind":"invalid","error":"invalid-character"},"tags":["plus","EG"]},
      {"id":"PI-026","text":"٠١٠/١٢٣٤/٥٦٧٨","region":"EG","expected":{"kind":"invalid","error":"invalid-character"},"tags":["slash","EG"]},
      {"id":"PI-027","text":"+20 (0) 10 1234 5678","region":"EG","expected":{"kind":"invalid","error":"too-long"},"tags":["plus","trunk-zero-kept","parentheses","EG"]},
      {"id":"PI-040","text":"+966 50 123 4567","region":"SA","expected":{"kind":"format-only","e164":"+966501234567"},"tags":["plus","spaces","format-only","SA"]},
      {"id":"PI-041","text":"+971-50-123-4567","region":"AE","expected":{"kind":"format-only","e164":"+971501234567"},"tags":["plus","dashes","format-only","AE"]},
      {"id":"PI-042","text":"+٩٦٦ ٥٠ ١٢٣ ٤٥٦٧","region":"SA","expected":{"kind":"format-only","e164":"+966501234567"},"tags":["plus","arab","format-only","SA"]},
      {"id":"PI-043","text":"00966501234567","region":"SA","expected":null,"tags":["double-zero","SA","needs-expected"]},
      {"id":"PI-044","text":"٠٥٠١٢٣٤٥٦٧","region":"SA","expected":null,"tags":["leading-zero","arab","SA","needs-expected"]},
      {"id":"PI-045","text":"0501234567","region":"AE","expected":null,"tags":["leading-zero","AE","needs-expected"]},
      {"id":"PI-046","text":"966501234567","region":"SA","expected":null,"tags":["country-code-no-plus","SA","needs-expected"]},
    ],
  },
]
