/* eslint-disable */
/**
 * GENERATED FILE — do not edit by hand. Phone numbering plans for @hayzo/arabic/phone.
 *
 * Generator: knowledge/compile/phone.mjs
 * Corpus:    hayzo-kb @ b833d48
 * Sources (corpus path, sha256 prefix of the file read):
 *   data/phone/EG.json  967a123c214d7846
 *   data/regions/EG.json  01d7a2c4676b986c
 *   data/phone/SA.json  f2ce9a1c60bbe01b
 *   data/regions/SA.json  c9b1cfcd162c3fc7
 *   data/phone/AE.json  0041cc91f74c4baa
 *   data/phone/BH.json  cad04dcca9cd3f59
 *   data/phone/DJ.json  d13a298db39609b1
 *   data/phone/DZ.json  806531aaf56b7821
 *   data/phone/IQ.json  f903337fa99f7d11
 *   data/phone/JO.json  c850c8df8acdd214
 *   data/phone/KM.json  5dbc5f2def1226a0
 *   data/phone/KW.json  d942da06cff913b4
 *   data/phone/LB.json  ce2898e680d9bdd6
 *   data/phone/LY.json  a3561642dd30264d
 *   data/phone/MA.json  59f71a9c8267770a
 *   data/phone/MR.json  d5d4f791d1ff6b87
 *   data/phone/OM.json  1182d784a46fc3f6
 *   data/phone/PS.json  162428a778f8e642
 *   data/phone/QA.json  e81bed80b70a6a54
 *   data/phone/SD.json  bddb6f05765b1c15
 *   data/phone/SO.json  ae3b8084646ad542
 *   data/phone/SY.json  dbb9622477e75a48
 *   data/phone/TN.json  361e6889fee3ba7f
 *   data/phone/YE.json  9c939fc6f99749c1
 * Upstream, as recorded in the corpus provenance:
 *   Google libphonenumber v9.0.43 (86ea33cee5c22ab7e23b3de368e7cc7fa439a2b7) (Apache-2.0)
 *
 * libphonenumber metadata is Apache-2.0 licensed: https://www.apache.org/licenses/LICENSE-2.0
 * Regenerate: HAYZO_KB=<corpus>/data node knowledge/compile/phone.mjs
 */

/** Regions with a compiled numbering plan in this release. Every other region is reported as unsupported. */
export type PhoneRegion = 'EG' | 'SA'

/** Number types the corpus records for the supported regions (libphonenumber names). */
export type PhoneNumberType = 'mobile' | 'fixedLine' | 'tollFree' | 'premiumRate' | 'sharedCost'

/** Confidence label of the corpus record a fact was taken from. */
export type PhoneCorpusConfidence = 'verified' | 'needs-review' | 'unverified'

export interface PhoneTypePlan {
  readonly type: PhoneNumberType
  /** Regular expression source for a complete national significant number of this type. */
  readonly pattern: string
  /** Derived by the generator: matches every prefix (empty and complete included) of what `pattern` matches. */
  readonly partial: string
  /** Allowed lengths of the national significant number, ascending. */
  readonly lengths: readonly number[]
  /** The corpus example (national significant number). */
  readonly example: string
}

export interface PhoneFormatPlan {
  /** Regular expression source matched against the start of the national significant number. */
  readonly leading: string
  /** Group sizes in digits; the last group may grow up to `max - min` extra digits. */
  readonly groups: readonly number[]
  /** Shortest and longest national significant number this format applies to. */
  readonly min: number
  readonly max: number
  /** True when the national form writes the national (trunk) prefix before the first group. */
  readonly trunk: boolean
}

export interface PhonePlan {
  readonly region: PhoneRegion
  readonly name: { readonly ar: string; readonly en: string }
  readonly callingCode: string
  readonly internationalPrefix: string
  readonly nationalPrefix: string | null
  readonly confidence: PhoneCorpusConfidence
  readonly types: readonly PhoneTypePlan[]
  /** In corpus order: the first format whose `leading` matches and whose length range fits is used. */
  readonly formats: readonly PhoneFormatPlan[]
}

export interface PhoneCallingCode {
  readonly callingCode: string
  /** ISO 3166-1 alpha-2 regions the corpus lists for this calling code. */
  readonly regions: readonly string[]
  /** True when a numbering plan for the calling code is compiled above. */
  readonly supported: boolean
  readonly confidence: PhoneCorpusConfidence
}

export const PHONE_REGIONS: readonly PhoneRegion[] = ["EG","SA"]

export const PHONE_PLANS: Readonly<Record<PhoneRegion, PhonePlan>> = {
  EG: {
    region: "EG",
    name: {"ar":"مصر","en":"Egypt"},
    callingCode: "20",
    internationalPrefix: "00",
    nationalPrefix: "0",
    confidence: "verified",
    types: [
      {"type":"mobile","pattern":"1[0-25]\\d{8}","partial":"(?:1?|1(?:[0-25]?|[0-25]\\d{0,8}))","lengths":[10],"example":"1001234567"},
      {"type":"fixedLine","pattern":"13[23]\\d{6}|(?:15|57)\\d{6,7}|(?:2\\d|3|4[05-8]|5[05]|6[24-689]|8[2468]|9[235-7])\\d{7}","partial":"(?:(?:1?|1(?:3?|3(?:[23]?|[23]\\d{0,6})))|(?:(?:(?:1?|15?)|(?:5?|57?))|(?:15|57)\\d{0,7})|(?:(?:(?:2?|2\\d?)|3?|(?:4?|4[05-8]?)|(?:5?|5[05]?)|(?:6?|6[24-689]?)|(?:8?|8[2468]?)|(?:9?|9[235-7]?))|(?:2\\d|3|4[05-8]|5[05]|6[24-689]|8[2468]|9[235-7])\\d{0,7}))","lengths":[8,9],"example":"234567890"},
      {"type":"tollFree","pattern":"800\\d{7}","partial":"(?:8?|8(?:0?|0(?:0?|0\\d{0,7})))","lengths":[10],"example":"8001234567"},
      {"type":"premiumRate","pattern":"900\\d{7}","partial":"(?:9?|9(?:0?|0(?:0?|0\\d{0,7})))","lengths":[10],"example":"9001234567"},
    ],
    formats: [
      {"leading":"[23]","groups":[1,7],"min":8,"max":9,"trunk":true},
      {"leading":"1[35]|[4-6]|8[2468]|9[235-7]","groups":[2,6],"min":8,"max":9,"trunk":true},
      {"leading":"[89]","groups":[3,3,4],"min":10,"max":10,"trunk":true},
      {"leading":"1","groups":[2,8],"min":10,"max":10,"trunk":true},
    ],
  },
  SA: {
    region: "SA",
    name: {"ar":"المملكة العربية السعودية","en":"Saudi Arabia"},
    callingCode: "966",
    internationalPrefix: "00",
    nationalPrefix: "0",
    confidence: "verified",
    types: [
      {"type":"mobile","pattern":"579[0-8]\\d{5}|5(?:[013-689]\\d|7[0-8])\\d{6}","partial":"(?:(?:5?|5(?:7?|7(?:9?|9(?:[0-8]?|[0-8]\\d{0,5}))))|(?:5?|5(?:(?:(?:[013-689]?|[013-689]\\d?)|(?:7?|7[0-8]?))|(?:[013-689]\\d|7[0-8])\\d{0,6})))","lengths":[9],"example":"512345678"},
      {"type":"fixedLine","pattern":"1(?:1\\d|2[24-8]|3[35-8]|4[3-68]|6[2-5]|7[235-7])\\d{6}","partial":"(?:1?|1(?:(?:(?:1?|1\\d?)|(?:2?|2[24-8]?)|(?:3?|3[35-8]?)|(?:4?|4[3-68]?)|(?:6?|6[2-5]?)|(?:7?|7[235-7]?))|(?:1\\d|2[24-8]|3[35-8]|4[3-68]|6[2-5]|7[235-7])\\d{0,6}))","lengths":[9],"example":"112345678"},
      {"type":"tollFree","pattern":"800\\d{7}","partial":"(?:8?|8(?:0?|0(?:0?|0\\d{0,7})))","lengths":[10],"example":"8001234567"},
      {"type":"premiumRate","pattern":"925\\d{6}","partial":"(?:9?|9(?:2?|2(?:5?|5\\d{0,6})))","lengths":[9],"example":"925012345"},
      {"type":"sharedCost","pattern":"920\\d{6}","partial":"(?:9?|9(?:2?|2(?:0?|0\\d{0,6})))","lengths":[9],"example":"920012345"},
    ],
    formats: [
      {"leading":"9","groups":[4,5],"min":9,"max":9,"trunk":false},
      {"leading":"1","groups":[2,3,4],"min":9,"max":9,"trunk":true},
      {"leading":"5","groups":[2,3,4],"min":9,"max":9,"trunk":true},
      {"leading":"8","groups":[3,3,4],"min":10,"max":10,"trunk":false},
    ],
  },
}

/**
 * Calling codes of the regions the corpus has a phone record for (prefix-free, checked by the generator).
 * A calling code that is not listed here is unknown to this package.
 */
export const PHONE_CALLING_CODES: readonly PhoneCallingCode[] = [
  {"callingCode":"20","regions":["EG"],"supported":true,"confidence":"verified"},
  {"callingCode":"212","regions":["MA","EH"],"supported":false,"confidence":"verified"},
  {"callingCode":"213","regions":["DZ"],"supported":false,"confidence":"verified"},
  {"callingCode":"216","regions":["TN"],"supported":false,"confidence":"verified"},
  {"callingCode":"218","regions":["LY"],"supported":false,"confidence":"verified"},
  {"callingCode":"222","regions":["MR"],"supported":false,"confidence":"verified"},
  {"callingCode":"249","regions":["SD"],"supported":false,"confidence":"verified"},
  {"callingCode":"252","regions":["SO"],"supported":false,"confidence":"verified"},
  {"callingCode":"253","regions":["DJ"],"supported":false,"confidence":"verified"},
  {"callingCode":"269","regions":["KM"],"supported":false,"confidence":"verified"},
  {"callingCode":"961","regions":["LB"],"supported":false,"confidence":"verified"},
  {"callingCode":"962","regions":["JO"],"supported":false,"confidence":"verified"},
  {"callingCode":"963","regions":["SY"],"supported":false,"confidence":"verified"},
  {"callingCode":"964","regions":["IQ"],"supported":false,"confidence":"verified"},
  {"callingCode":"965","regions":["KW"],"supported":false,"confidence":"verified"},
  {"callingCode":"966","regions":["SA"],"supported":true,"confidence":"verified"},
  {"callingCode":"967","regions":["YE"],"supported":false,"confidence":"verified"},
  {"callingCode":"968","regions":["OM"],"supported":false,"confidence":"verified"},
  {"callingCode":"970","regions":["PS"],"supported":false,"confidence":"verified"},
  {"callingCode":"971","regions":["AE"],"supported":false,"confidence":"verified"},
  {"callingCode":"973","regions":["BH"],"supported":false,"confidence":"verified"},
  {"callingCode":"974","regions":["QA"],"supported":false,"confidence":"verified"},
]
