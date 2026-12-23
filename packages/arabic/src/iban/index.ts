/**
 * @hayzo/arabic/iban — IBAN well-formedness (ISO 13616, check digits by ISO 7064 MOD 97-10). Pure.
 *
 *   import { validateIban } from '@hayzo/arabic/iban'
 *   validateIban('SA03 8000 0000 6080 1016 7519').status // 'valid'
 *
 * `valid` means WELL-FORMED: right country code, length, character classes and check digits. It never means the
 * account exists, is open, or belongs to anyone — only a bank can say that.
 *
 * Lengths and structures come from the research corpus (../generated/iban.ts). EG and SA are the supported,
 * tested regions; the other countries of the table are checked the same way and carry the corpus confidence.
 */
import { BIDI_CONTROLS, NBSP, normalizeDigits, stripBidiControls } from '../digits'
import { IBAN_COUNTRIES, IBAN_SUPPORTED_COUNTRIES, type IbanCorpusConfidence, type IbanCountry } from '../generated/iban'

export type IbanStatus = 'empty' | 'valid' | 'invalid' | 'unsupported'

export type IbanErrorCode =
  | 'invalid-character'
  | 'invalid-country'
  | 'too-short'
  | 'too-long'
  | 'invalid-structure'
  | 'invalid-checksum'
  | 'unsupported-country'
  | 'structure-unknown'

export interface IbanError {
  code: IbanErrorCode
  /** `invalid-character`, `invalid-structure`: the offending character. */
  char?: string
  /** `invalid-structure`: 0-based offset in the electronic-format IBAN. */
  position?: number
  /** `invalid-structure`: what the position must hold — n digit, a letter, c letter or digit. */
  expected?: 'n' | 'a' | 'c'
  /** `too-short`, `too-long`: the length the country's IBAN has, and the length that was given. */
  expectedLength?: number
  actualLength?: number
  /** What is wrong, in Arabic and English. */
  message: { ar: string; en: string }
  /** How to fix it, in Arabic and English. */
  fix: { ar: string; en: string }
}

export interface IbanResult {
  /**
   * `valid`: well-formed (country, length, structure, check digits). Not a statement that the account exists.
   * `unsupported`: the country is not in the table, or its structure is not known; nothing is claimed either way.
   */
  status: IbanStatus
  /** Electronic format: upper-case, ASCII digits, no spaces. `null` unless `status` is `valid`. */
  iban: string | null
  /** The two letters the input starts with, when it starts with two letters. */
  country: string | null
  /** True when the country is a supported, tested region of this release (EG, SA). */
  supported: boolean
  /** Confidence of the corpus record the country's length and structure come from. `null`: country not in the table. */
  confidence: IbanCorpusConfidence | null
  /** Outcome of MOD 97-10 when it could be computed. Reported for `unsupported` too. */
  checksum: 'pass' | 'fail' | null
  /**
   * Parts of the BBAN, when the IBAN is valid and the corpus record of the country is `verified` and defines them.
   * `bankCode` identifies the bank inside the country; it is not a BIC and is not looked up.
   */
  bankCode: string | null
  branchCode: string | null
  accountNumber: string | null
  nationalCheckDigits: string | null
  /** How many invisible bidi controls (LRM, RLM, ALM, embeddings, isolates) were removed from the input. */
  bidiControlsRemoved: number
  error: IbanError | null
}

const LRI = '\u2066'
const FSI = '\u2068'
const PDI = '\u2069'
const ltr = (text: string) => `${LRI}${text}${PDI}`
const quoted = (text: string) => `«${FSI}${text}${PDI}»`
/**
 * Characters that cannot be seen between quotes: controls, format characters (zero-width space and joiners, soft
 * hyphen, word joiner), combining marks (tashkeel) and lone surrogates. They arrive by paste; a message that quotes
 * one shows the person nothing, so they are named by code point instead.
 */
const UNSEEN = /^[\p{C}\p{M}]$/u
function codePointName(char: string): string | null {
  if (!UNSEEN.test(char)) return null
  return `U+${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`
}
const SUPPORTED_AR = IBAN_SUPPORTED_COUNTRIES.map(ltr).join('، ')
const SUPPORTED_EN = IBAN_SUPPORTED_COUNTRIES.join(', ')

const CLASS_NAMES = {
  n: { ar: 'رقمًا', en: 'a digit' },
  a: { ar: 'حرفًا لاتينيًّا', en: 'a Latin letter' },
  c: { ar: 'حرفًا لاتينيًّا أو رقمًا', en: 'a Latin letter or a digit' },
} as const

function matchesClass(cls: string, ch: string): boolean {
  const digit = ch >= '0' && ch <= '9'
  const letter = ch >= 'A' && ch <= 'Z'
  return cls === 'n' ? digit : cls === 'a' ? letter : digit || letter
}

/** ISO 7064 MOD 97-10 over an electronic-format IBAN (letters A–Z, digits 0–9): remainder of the rearranged number. */
function mod97(iban: string): number {
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  let remainder = 0
  for (let i = 0; i < rearranged.length; i++) {
    const code = rearranged.charCodeAt(i)
    // A digit shifts the number by one decimal place; a letter stands for two digits (A = 10 … Z = 35).
    remainder = code <= 57 ? (remainder * 10 + (code - 48)) % 97 : (remainder * 100 + (code - 55)) % 97
  }
  return remainder
}

/**
 * Upper-case, ASCII digits, no whitespace, no bidi controls. Returns the first character that cannot be part of
 * an IBAN, if there is one.
 */
function clean(input: string): { compact: string; removed: number; bad: string | null } {
  const stripped = stripBidiControls(input)
  const compact = normalizeDigits(stripped.text)
    .text.replace(/\s/g, '')
    .replace(/[a-z]/g, (c) => c.toUpperCase())
  const bad = compact.match(/[^A-Z0-9]/u)
  return { compact, removed: stripped.removed, bad: bad ? bad[0] : null }
}

function checksumOf(compact: string): 'pass' | 'fail' | null {
  if (compact.length < 5 || !/^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(compact)) return null
  const digits = Number(compact.slice(2, 4))
  // 00, 01 and 99 can satisfy the remainder test but are never issued: the check digits run from 02 to 98.
  return digits >= 2 && digits <= 98 && mod97(compact) === 1 ? 'pass' : 'fail'
}

function result(status: IbanStatus, removed: number, fields: Partial<IbanResult> = {}): IbanResult {
  return {
    status,
    iban: null,
    country: null,
    supported: false,
    confidence: null,
    checksum: null,
    bankCode: null,
    branchCode: null,
    accountNumber: null,
    nationalCheckDigits: null,
    bidiControlsRemoved: removed,
    error: null,
    ...fields,
  }
}

/**
 * Checks that an IBAN is well-formed. Accepts upper or lower case, digits of any system, spaces (U+00A0 and
 * U+202F included) and pasted bidi controls, which are removed and counted.
 *
 * It does not and cannot tell whether the account exists.
 */
export function validateIban(input: string): IbanResult {
  const { compact, removed, bad } = clean(input)
  if (compact === '') return result('empty', removed)
  if (bad !== null) {
    const unseen = codePointName(bad)
    return result('invalid', removed, {
      error: {
        code: 'invalid-character',
        char: bad,
        message:
          unseen !== null
            ? { ar: `في الآيبان حرف لا يظهر على الشاشة (${ltr(unseen)}).`, en: `The IBAN holds a character that is not visible (${unseen}).` }
            : { ar: `${quoted(bad)} لا يُكتب في الآيبان.`, en: `"${bad}" cannot appear in an IBAN.` },
        fix:
          unseen !== null
            ? { ar: 'الغالب أنه لُصق مع الآيبان. امسح الحقل واكتبه من جديد.', en: 'It was probably pasted along with the IBAN. Clear the field and type it again.' }
            : { ar: 'الآيبان حروف لاتينية وأرقام فقط، والمسافات بين المجموعات مسموحة.', en: 'An IBAN holds Latin letters and digits only; spaces between groups are allowed.' },
      },
    })
  }
  const head = compact.slice(0, 2)
  if (!/^[A-Z]{1,2}$/.test(head) || compact.startsWith('IBAN')) {
    const labelled = compact.startsWith('IBAN')
    return result('invalid', removed, {
      error: {
        code: 'invalid-country',
        message: labelled
          ? { ar: `كلمة ${ltr('IBAN')} ليست جزءًا من الرقم.`, en: 'The word "IBAN" is not part of the number.' }
          : { ar: 'الآيبان يبدأ بحرفين لاتينيين هما رمز الدولة.', en: 'An IBAN starts with two Latin letters, the country code.' },
        fix: {
          ar: `${labelled ? 'احذفها وابدأ' : 'ابدأ'} برمز الدولة، مثل ${ltr('SA')} أو ${ltr('EG')}.`,
          en: `${labelled ? 'Remove it and start' : 'Start'} with the country code, for example SA or EG.`,
        },
      },
    })
  }
  if (head.length < 2) return result('invalid', removed, { error: lengthError('too-short', null, compact.length, null) })

  const spec: IbanCountry | undefined = Object.prototype.hasOwnProperty.call(IBAN_COUNTRIES, head) ? IBAN_COUNTRIES[head] : undefined
  const checksum = checksumOf(compact)
  if (!spec) {
    return result('unsupported', removed, {
      country: head,
      checksum,
      error: {
        code: 'unsupported-country',
        message: {
          ar: `رمز الدولة ${ltr(head)} ليس في جدول هذه المكتبة، فلم يُفحص طول الآيبان ولا تركيبه.`,
          en: `Country code ${head} is not in this library's table, so the length and structure were not checked.`,
        },
        fix: { ar: `عامِله على أنه غير مُتحقَّق منه. المناطق المدعومة: ${SUPPORTED_AR}.`, en: `Treat it as unverified. Supported regions: ${SUPPORTED_EN}.` },
      },
    })
  }
  const common = { country: head, supported: spec.supported, confidence: spec.confidence }
  if (spec.length === null || spec.classes === null) {
    return result('unsupported', removed, {
      ...common,
      checksum,
      error: {
        code: 'structure-unknown',
        message: {
          ar: `طول آيبان ${ltr(head)} وتركيبه غير مؤكَّدين في المصادر، فلم يُفحصا.`,
          en: `The length and structure of ${head} IBANs are not settled in the sources, so they were not checked.`,
        },
        fix: { ar: `عامِله على أنه غير مُتحقَّق منه. المناطق المدعومة: ${SUPPORTED_AR}.`, en: `Treat it as unverified. Supported regions: ${SUPPORTED_EN}.` },
      },
    })
  }

  if (compact.length !== spec.length) {
    const code = compact.length < spec.length ? 'too-short' : 'too-long'
    return result('invalid', removed, { ...common, error: lengthError(code, head, compact.length, spec.length) })
  }
  for (let position = 2; position < compact.length; position++) {
    const cls = spec.classes[position] as 'n' | 'a' | 'c'
    const ch = compact[position] as string
    if (matchesClass(cls, ch)) continue
    return result('invalid', removed, {
      ...common,
      error: {
        code: 'invalid-structure',
        char: ch,
        position,
        expected: cls,
        message: {
          ar: `الخانة ${position + 1} في آيبان ${ltr(head)} يجب أن تكون ${CLASS_NAMES[cls].ar}.`,
          en: `Position ${position + 1} of a ${head} IBAN must be ${CLASS_NAMES[cls].en}.`,
        },
        fix: { ar: `راجع الخانة ${position + 1}: المكتوب فيها ${quoted(ch)}.`, en: `Check position ${position + 1}: it holds "${ch}".` },
      },
    })
  }
  if (checksum !== 'pass') {
    return result('invalid', removed, {
      ...common,
      checksum: 'fail',
      error: {
        code: 'invalid-checksum',
        message: { ar: 'رقما التحقق لا يطابقان باقي الآيبان.', en: 'The check digits do not match the rest of the IBAN.' },
        fix: {
          ar: 'قارنه بالمصدر خانةً خانة؛ الغالب أن خانة واحدة خطأ، أو أن خانتين متجاورتين تبادلتا موضعيهما.',
          en: 'Compare it with the source character by character; usually one character is wrong or two neighbours are swapped.',
        },
      },
    })
  }

  const parts: Pick<IbanResult, 'bankCode' | 'branchCode' | 'accountNumber' | 'nationalCheckDigits'> = {
    bankCode: null,
    branchCode: null,
    accountNumber: null,
    nationalCheckDigits: null,
  }
  // Segment boundaries are given only where the corpus record is verified; needs-review boundaries are not handed out.
  if (spec.confidence === 'verified' && spec.segmentsComplete) {
    for (const segment of spec.segments) parts[segment.name] = compact.slice(segment.start, segment.start + segment.length)
  }
  return result('valid', removed, { ...common, iban: compact, checksum: 'pass', ...parts })
}

function lengthError(code: 'too-short' | 'too-long', country: string | null, actual: number, expected: number | null): IbanError {
  const error: IbanError = {
    code,
    actualLength: actual,
    message: code === 'too-short' ? { ar: 'الآيبان ناقص.', en: 'The IBAN is too short.' } : { ar: 'الآيبان أطول من اللازم.', en: 'The IBAN is too long.' },
    fix:
      expected === null || country === null
        ? { ar: 'أكمل الآيبان: رمز الدولة ثم رقما التحقق ثم رقم الحساب.', en: 'Complete the IBAN: country code, two check digits, then the account part.' }
        : {
            ar: `آيبان ${ltr(country)} طوله ${expected} خانة، والمكتوب ${actual}.`,
            en: `A ${country} IBAN has ${expected} characters; this one has ${actual}.`,
          },
  }
  if (expected !== null) error.expectedLength = expected
  return error
}

export interface FormatIbanOptions {
  /**
   * Wrap the result in U+2066 … U+2069 so it stays one left-to-right unit inside Arabic text. Default true.
   * Pass false for `<input>` values, clipboard text, and elements that are already `dir="ltr"`.
   */
  isolate?: boolean
}

function grouped(compact: string): string {
  return compact.replace(/(.{4})(?=.)/g, `$1${NBSP}`)
}

/**
 * Print format: groups of four joined with U+00A0, upper-case, ASCII digits, isolated left-to-right.
 * It formats whatever letters and digits it is given (complete or not) and validates nothing; text that holds any
 * other character is returned unchanged.
 */
export function formatIban(input: string, options: FormatIbanOptions = {}): string {
  const { compact, bad } = clean(input)
  if (bad !== null) return input
  if (compact === '') return ''
  const text = grouped(compact)
  return options.isolate === false ? text : `${LRI}${text}${PDI}`
}

export interface PartialIban {
  /** What the field should show: upper-case, ASCII digits, groups of four joined with U+00A0. No bidi controls. */
  text: string
  /** Where the caret belongs in `text`: after the same number of typed characters as before. */
  caret: number
  /** The typed characters in electronic format. `null` when nothing was typed or the input could not be read. */
  value: string | null
  /** False when the input holds a character that cannot be part of an IBAN; `text` is then the input unchanged. */
  formatted: boolean
}

const BIDI_CONTROL = new RegExp(BIDI_CONTROLS.source)

/** As-you-type formatting for an IBAN field: pass what the field holds and the caret; get the text and caret to set. */
export function formatIbanPartial(input: string, options: { caret?: number } = {}): PartialIban {
  const caretIn = Math.max(0, Math.min(input.length, options.caret ?? input.length))
  let value = ''
  let before = 0
  for (let index = 0; index < input.length; index++) {
    const ch = input[index] as string
    if (/\s/.test(ch) || BIDI_CONTROL.test(ch)) continue
    // ASCII letters only: «ı» or «ſ» must not turn into I or S on the way.
    const canonical = normalizeDigits(ch).text.replace(/[a-z]/, (c) => c.toUpperCase())
    if (!/^[A-Z0-9]$/.test(canonical)) return { text: input, caret: caretIn, value: null, formatted: false }
    value += canonical
    if (index < caretIn) before++
  }
  const text = grouped(value)
  // Each group of four typed characters is followed by one separator.
  const caret = before === 0 ? 0 : before + Math.floor((before - 1) / 4)
  return { text, caret, value: value === '' ? null : value, formatted: true }
}

/**
 * The two check digits for a country code and BBAN ("98 minus the remainder with the check digits set to 00").
 * For building test data and fixtures. Returns null when the arguments are not two letters and letters/digits.
 */
export function ibanCheckDigits(country: string, bban: string): string | null {
  if (!/^[A-Z]{2}$/.test(country) || !/^[A-Z0-9]+$/.test(bban)) return null
  return String(98 - mod97(`${country}00${bban}`)).padStart(2, '0')
}

export { IBAN_COUNTRIES, IBAN_SUPPORTED_COUNTRIES } from '../generated/iban'
export type { IbanCorpusConfidence, IbanCountry, IbanSegment, IbanSegmentName } from '../generated/iban'
