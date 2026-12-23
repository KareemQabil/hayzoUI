/* eslint-disable */
/**
 * GENERATED FILE — do not edit by hand. IBAN country table for @hayzo/arabic/iban.
 *
 * Generator: knowledge/compile/iban.mjs
 * Corpus:    hayzo-kb @ b833d48
 * Sources (corpus path, sha256 prefix of the file read):
 *   data/finance/iban/AE.json  55bf73fc02f25978
 *   data/finance/iban/BH.json  b99927847f2f0bf9
 *   data/finance/iban/DJ.json  969eeb2f7ef782f5
 *   data/finance/iban/DZ.json  7d9c560aa19a13bb
 *   data/finance/iban/EG.json  01a4e2b934a5ade0
 *   data/finance/iban/IQ.json  3a41e7fa3126b31f
 *   data/finance/iban/JO.json  52668ecb94736f83
 *   data/finance/iban/KM.json  d29079af39602c0b
 *   data/finance/iban/KW.json  6c8d7fe889cc6271
 *   data/finance/iban/LB.json  2518ac10cdf501f0
 *   data/finance/iban/LY.json  9ffb54b12778a3fb
 *   data/finance/iban/MA.json  af17ac2a2e3189d0
 *   data/finance/iban/MR.json  1d97c427a5497b37
 *   data/finance/iban/OM.json  6c3e4c2ff8ce771f
 *   data/finance/iban/PS.json  8f183e9a7d35d423
 *   data/finance/iban/QA.json  ffe42b8b0e210d2c
 *   data/finance/iban/SA.json  c2a5cb6715446668
 *   data/finance/iban/SD.json  6bb9656db2c93253
 *   data/finance/iban/SO.json  3b44765cf295afdf
 *   data/finance/iban/TN.json  2ca0f5ba26bd3093
 *   data/finance/iban/YE.json  82150ab99dfaa8f5
 * Upstream, as recorded in the corpus provenance (read as facts):
 *   SWIFT IBAN Registry (copy in jschaedl/iban-validation) release 96, February 2024 (repository commit af9987299645a8f85c703e36b6e7fed409a7fe84) (SWIFT publication, facts only; repository is MIT)
 *   Wikipedia: International Bank Account Number revision 1383718960 (2026-11-04) (CC-BY-SA-4.0, facts only)
 *   iban.js 0.0.14 (MIT)
 *   ibantools 4.5.4 (MIT OR MPL-2.0)
 *   php-iban registry 9dd1884d9b62235eceed0918e9538753ec5988cb (LGPL-3.0, facts only)
 *   schwifty IBAN registry d407f23eae5eac2e0acd9a9db53d13ab8c78916f (MIT)
 *
 * "verified" in the corpus means: the mechanical extract of the SWIFT registry (schwifty) agrees with an older
 * verbatim registry copy and with Wikipedia on length, character classes and segment boundaries, and the example
 * passes MOD 97-10. The SWIFT registry itself was not read directly. needs-review records stay marked below.
 * The corpus has no record for SY, so SY is absent.
 *
 * Regenerate: HAYZO_KB=<corpus>/data node knowledge/compile/iban.mjs
 */

export type IbanCorpusConfidence = 'verified' | 'needs-review' | 'unverified'

/** Parts of the BBAN. The country code (offset 0, 2 letters) and check digits (offset 2, 2 digits) are the same everywhere. */
export type IbanSegmentName = 'bankCode' | 'branchCode' | 'accountNumber' | 'nationalCheckDigits'

export interface IbanSegment {
  readonly name: IbanSegmentName
  /** 0-based offset in the electronic-format IBAN (no spaces). */
  readonly start: number
  readonly length: number
}

export interface IbanCountry {
  readonly country: string
  /** True for the regions this release supports and tests (EG, SA). */
  readonly supported: boolean
  /** Confidence of the corpus record this entry was taken from. */
  readonly confidence: IbanCorpusConfidence
  readonly swiftRegistered: boolean
  /** Total length, or null when the corpus sources disagree (see lengthClaims). */
  readonly length: number | null
  /**
   * One SWIFT class letter per position of the IBAN (n digit, a upper-case letter, c either), or null when the
   * structure is unknown.
   */
  readonly classes: string | null
  readonly segments: readonly IbanSegment[]
  /** True when the segments cover the whole BBAN without gaps. */
  readonly segmentsComplete: boolean
  /** Registry example recorded by the corpus (passes MOD 97-10). */
  readonly example: string | null
  /** Unconfirmed lengths recorded as claims. */
  readonly lengthClaims: readonly { readonly value: number; readonly confidence: IbanCorpusConfidence }[]
  /** Examples the corpus keeps only as unconfirmed claims. */
  readonly unofficialExamples: readonly { readonly value: string; readonly confidence: IbanCorpusConfidence }[]
}

export const IBAN_SUPPORTED_COUNTRIES: readonly string[] = ["EG","SA"]

export const IBAN_COUNTRIES: Readonly<Record<string, IbanCountry>> = {
  AE: {"country":"AE","supported":false,"confidence":"verified","swiftRegistered":true,"length":23,"classes":"aannnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":3},{"name":"accountNumber","start":7,"length":16}],"segmentsComplete":true,"example":"AE070331234567890123456","lengthClaims":[],"unofficialExamples":[]},
  BH: {"country":"BH","supported":false,"confidence":"verified","swiftRegistered":true,"length":22,"classes":"aannaaaacccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"accountNumber","start":8,"length":14}],"segmentsComplete":true,"example":"BH67BMAG00001299123456","lengthClaims":[],"unofficialExamples":[]},
  DJ: {"country":"DJ","supported":false,"confidence":"needs-review","swiftRegistered":true,"length":27,"classes":"aannnnnnnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":5},{"name":"branchCode","start":9,"length":5},{"name":"accountNumber","start":14,"length":11},{"name":"nationalCheckDigits","start":25,"length":2}],"segmentsComplete":true,"example":"DJ2100010000000154000100186","lengthClaims":[],"unofficialExamples":[]},
  DZ: {"country":"DZ","supported":false,"confidence":"needs-review","swiftRegistered":false,"length":null,"classes":null,"segments":[],"segmentsComplete":false,"example":null,"lengthClaims":[{"value":24,"confidence":"needs-review"},{"value":26,"confidence":"needs-review"}],"unofficialExamples":[{"value":"DZ3512341234123412341234","confidence":"needs-review"},{"value":"DZ8612345678901234567890","confidence":"needs-review"}]},
  EG: {"country":"EG","supported":true,"confidence":"verified","swiftRegistered":true,"length":29,"classes":"aannnnnnnnnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":4},{"name":"branchCode","start":8,"length":4},{"name":"accountNumber","start":12,"length":17}],"segmentsComplete":true,"example":"EG380019000500000000263180002","lengthClaims":[],"unofficialExamples":[]},
  IQ: {"country":"IQ","supported":false,"confidence":"verified","swiftRegistered":true,"length":23,"classes":"aannaaaannnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":4},{"name":"branchCode","start":8,"length":3},{"name":"accountNumber","start":11,"length":12}],"segmentsComplete":true,"example":"IQ98NBIQ850123456789012","lengthClaims":[],"unofficialExamples":[]},
  JO: {"country":"JO","supported":false,"confidence":"needs-review","swiftRegistered":true,"length":30,"classes":"aannaaaannnncccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"branchCode","start":8,"length":4},{"name":"accountNumber","start":12,"length":18}],"segmentsComplete":true,"example":"JO94CBJO0010000000000131000302","lengthClaims":[],"unofficialExamples":[]},
  KM: {"country":"KM","supported":false,"confidence":"needs-review","swiftRegistered":false,"length":27,"classes":"aannnnnnnnnnnnnnnnnnnnnnnnn","segments":[],"segmentsComplete":false,"example":null,"lengthClaims":[],"unofficialExamples":[{"value":"KM4600005000010010904400137","confidence":"needs-review"}]},
  KW: {"country":"KW","supported":false,"confidence":"verified","swiftRegistered":true,"length":30,"classes":"aannaaaacccccccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"accountNumber","start":8,"length":22}],"segmentsComplete":true,"example":"KW81CBKU0000000000001234560101","lengthClaims":[],"unofficialExamples":[]},
  LB: {"country":"LB","supported":false,"confidence":"verified","swiftRegistered":true,"length":28,"classes":"aannnnnncccccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"accountNumber","start":8,"length":20}],"segmentsComplete":true,"example":"LB62099900000001001901229114","lengthClaims":[],"unofficialExamples":[]},
  LY: {"country":"LY","supported":false,"confidence":"verified","swiftRegistered":true,"length":25,"classes":"aannnnnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":3},{"name":"branchCode","start":7,"length":3},{"name":"accountNumber","start":10,"length":15}],"segmentsComplete":true,"example":"LY83002048000020100120361","lengthClaims":[],"unofficialExamples":[]},
  MA: {"country":"MA","supported":false,"confidence":"needs-review","swiftRegistered":false,"length":28,"classes":"aannnnnnnnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":5},{"name":"branchCode","start":9,"length":5},{"name":"accountNumber","start":14,"length":12},{"name":"nationalCheckDigits","start":26,"length":2}],"segmentsComplete":true,"example":null,"lengthClaims":[],"unofficialExamples":[{"value":"MA64011519000001205000534921","confidence":"needs-review"}]},
  MR: {"country":"MR","supported":false,"confidence":"verified","swiftRegistered":true,"length":27,"classes":"aannnnnnnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":5},{"name":"branchCode","start":9,"length":5},{"name":"accountNumber","start":14,"length":11},{"name":"nationalCheckDigits","start":25,"length":2}],"segmentsComplete":true,"example":"MR1300020001010000123456753","lengthClaims":[],"unofficialExamples":[]},
  OM: {"country":"OM","supported":false,"confidence":"verified","swiftRegistered":true,"length":23,"classes":"aannnnncccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":3},{"name":"accountNumber","start":7,"length":16}],"segmentsComplete":true,"example":"OM810180000001299123456","lengthClaims":[],"unofficialExamples":[]},
  PS: {"country":"PS","supported":false,"confidence":"verified","swiftRegistered":true,"length":29,"classes":"aannaaaaccccccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"accountNumber","start":8,"length":21}],"segmentsComplete":true,"example":"PS92PALS000000000400123456702","lengthClaims":[],"unofficialExamples":[]},
  QA: {"country":"QA","supported":false,"confidence":"verified","swiftRegistered":true,"length":29,"classes":"aannaaaaccccccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"accountNumber","start":8,"length":21}],"segmentsComplete":true,"example":"QA58DOHB00001234567890ABCDEFG","lengthClaims":[],"unofficialExamples":[]},
  SA: {"country":"SA","supported":true,"confidence":"verified","swiftRegistered":true,"length":24,"classes":"aannnncccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":2},{"name":"accountNumber","start":6,"length":18}],"segmentsComplete":true,"example":"SA0380000000608010167519","lengthClaims":[],"unofficialExamples":[]},
  SD: {"country":"SD","supported":false,"confidence":"verified","swiftRegistered":true,"length":18,"classes":"aannnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":2},{"name":"accountNumber","start":6,"length":12}],"segmentsComplete":true,"example":"SD2129010501234001","lengthClaims":[],"unofficialExamples":[]},
  SO: {"country":"SO","supported":false,"confidence":"verified","swiftRegistered":true,"length":23,"classes":"aannnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":4},{"name":"branchCode","start":8,"length":3},{"name":"accountNumber","start":11,"length":12}],"segmentsComplete":true,"example":"SO211000001001000100141","lengthClaims":[],"unofficialExamples":[]},
  TN: {"country":"TN","supported":false,"confidence":"needs-review","swiftRegistered":true,"length":24,"classes":"aannnnnnnnnnnnnnnnnnnnnn","segments":[{"name":"bankCode","start":4,"length":2},{"name":"branchCode","start":6,"length":3},{"name":"accountNumber","start":9,"length":13},{"name":"nationalCheckDigits","start":22,"length":2}],"segmentsComplete":true,"example":"TN5910006035183598478831","lengthClaims":[],"unofficialExamples":[]},
  YE: {"country":"YE","supported":false,"confidence":"verified","swiftRegistered":true,"length":30,"classes":"aannaaaannnncccccccccccccccccc","segments":[{"name":"bankCode","start":4,"length":4},{"name":"branchCode","start":8,"length":4},{"name":"accountNumber","start":12,"length":18}],"segmentsComplete":true,"example":"YE15CBYE0001018861234567891234","lengthClaims":[],"unofficialExamples":[]},
}
