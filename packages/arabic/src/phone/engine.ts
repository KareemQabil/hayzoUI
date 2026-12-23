/**
 * arabic.phone.v2 — plan-driven phone parsing. Pure: no DOM, no React, no locale data beyond the tables passed in.
 *
 * The public functions in ./index.ts bind this engine to the generated EG and SA plans. The engine itself takes the
 * plans as an argument so tests can run it against synthetic plans (for example to prove that an ambiguous reading
 * is reported and never resolved by guessing).
 */
import { normalizeDigits, stripBidiControls } from '../digits'
import type { PhoneNumberType, PhonePlan, PhoneRegion } from '../generated/phone-plans'
import { describePhoneError, type PhoneErrorContext } from './messages'
import { classifyNational, findCallingCode, nationalDigits, planOfCallingCode, type PhoneTables } from './plan'

export type PhoneStatus = 'empty' | 'valid' | 'invalid' | 'unsupported'

/**
 * The first four codes are the codes of the existing `parsePhoneEG` and mean the same thing here.
 * - `unsupported-region`: the number (or the requested region) belongs to a region without a compiled plan.
 * - `region-required`: a national number was given without `{ region }`.
 * - `ambiguous`: the digits are a valid number under more than one reading; nothing is chosen.
 */
export type PhoneParseErrorCode =
  | 'invalid-character'
  | 'too-short'
  | 'too-long'
  | 'invalid-prefix'
  | 'unsupported-region'
  | 'region-required'
  | 'ambiguous'

export interface PhoneParseError {
  code: PhoneParseErrorCode
  /** `invalid-character`: the first character that is not part of a phone number. */
  char?: string
  /** The calling code read from the input, when one was read. */
  callingCode?: string
  /** `unsupported-region`: the regions the corpus lists for the calling code, or the region that was requested. */
  regions?: readonly string[]
  /** E.164 numbers the input could have meant. Offered to the person, never applied. */
  suggestions?: readonly string[]
  /** Set when the number is valid under the full plans but excluded by `regions` / `types`. */
  recognized?: { region: PhoneRegion; type: PhoneNumberType; e164: string }
  /** What is wrong, in Arabic and English. */
  message: { ar: string; en: string }
  /** How to fix it, in Arabic and English. */
  fix: { ar: string; en: string }
}

export interface ParsedPhone {
  status: PhoneStatus
  /** Canonical value: "+" and ASCII digits. `null` unless `status` is `valid`. */
  e164: string | null
  /** The region the number belongs to (not the region that was asked for). */
  region: PhoneRegion | null
  /** Calling code read from the input or implied by the region; also set for `unsupported` when it was detected. */
  callingCode: string | null
  type: PhoneNumberType | null
  /** The number as dialled inside its country: ASCII digits, trunk prefix included where the plan writes one. */
  national: string | null
  /** How many invisible bidi controls (LRM, RLM, ALM, embeddings, isolates) were removed from the input. */
  bidiControlsRemoved: number
  error: PhoneParseError | null
}

export interface ParsePhoneOptions {
  /**
   * The region a number without "+" is read in (and whose international prefix, "00", is recognised).
   * International numbers of every supported region are accepted whatever this is. A region without a compiled
   * plan gives `unsupported` for national input.
   */
  region?: PhoneRegion | (string & {})
  /** Accept only numbers of these regions. Default: every supported region. */
  regions?: readonly PhoneRegion[]
  /** Accept only these number types. Default: every type the plan records. */
  types?: readonly PhoneNumberType[]
}

// ---------------------------------------------------------------------------------------------------------
// Cleaning
// ---------------------------------------------------------------------------------------------------------

/** Formatting characters people put in phone numbers. Same set as `parsePhoneEG` (whitespace includes U+00A0 and U+202F). */
const SEPARATORS = /[\s\-().]/g

export interface CleanedPhone {
  status: 'empty' | 'cleaned' | 'invalid'
  /** An optional leading "+" followed by ASCII digits. `null` when empty or invalid. No claim of validity. */
  text: string | null
  bidiControlsRemoved: number
  error: PhoneParseError | null
}

/**
 * Region-neutral cleaning: digits of any system become ASCII, separators and bidi controls go, a leading "+" stays.
 * It says nothing about whether the result is a real number.
 *
 * Input that holds separators or a "+" and not one digit ("-", "()", "+") is `invalid` / `too-short` with
 * `text: null`: there is nothing to hand back, and an empty string is never a value.
 */
export function cleanPhoneInput(input: string): CleanedPhone {
  const cleaned = clean(input)
  if (cleaned.status === 'cleaned' && (cleaned.text === '' || cleaned.text === '+')) {
    return { status: 'invalid', text: null, bidiControlsRemoved: cleaned.bidiControlsRemoved, error: makeError('too-short') }
  }
  return cleaned
}

/** The cleaning step of the parser. Unlike the exported function, `text` may hold no digit ("" or "+"). */
function clean(input: string): CleanedPhone {
  const stripped = stripBidiControls(input)
  const cleaned = normalizeDigits(stripped.text).text.trim()
  if (cleaned === '') return { status: 'empty', text: null, bidiControlsRemoved: stripped.removed, error: null }
  const compact = cleaned.replace(SEPARATORS, '')
  const bad = compact.replace(/^\+/, '').match(/[^0-9]/u)
  if (bad) {
    return { status: 'invalid', text: null, bidiControlsRemoved: stripped.removed, error: makeError('invalid-character', { char: bad[0] }) }
  }
  return { status: 'cleaned', text: compact, bidiControlsRemoved: stripped.removed, error: null }
}

// ---------------------------------------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------------------------------------

function makeError(code: PhoneParseErrorCode, context: PhoneErrorContext = {}): PhoneParseError {
  const text = describePhoneError(code, context)
  const error: PhoneParseError = { code, message: text.message, fix: text.fix }
  if (context.char !== undefined) error.char = context.char
  if (context.callingCode !== undefined) error.callingCode = context.callingCode
  if (context.regions !== undefined) error.regions = context.regions
  if (context.suggestions !== undefined && context.suggestions.length > 0) error.suggestions = context.suggestions
  return error
}

interface Accept {
  regions: readonly string[] | undefined
  types: readonly PhoneNumberType[] | undefined
}

/** E.164 allows at most 15 digits after the "+". */
const E164_MAX_DIGITS = 15

export function parsePhoneWith(tables: PhoneTables, input: string, options: ParsePhoneOptions = {}): ParsedPhone {
  const cleaned = clean(input)
  const base = { e164: null, region: null, callingCode: null, type: null, national: null, bidiControlsRemoved: cleaned.bidiControlsRemoved }
  if (cleaned.status === 'empty') return { status: 'empty', ...base, error: null }
  if (cleaned.status === 'invalid' || cleaned.text === null) return { status: 'invalid', ...base, error: cleaned.error }

  const restricted = options.regions !== undefined || options.types !== undefined
  // Region codes are upper-case; a lower-case one from a locale string is the same region.
  const region = options.region?.toUpperCase()
  const result = parseDigits(tables, cleaned.text, region, { regions: options.regions, types: options.types })
  if (result.status === 'invalid' && restricted && result.error) {
    // The same digits under the full plans: lets the message say "a valid landline, but this field takes mobiles".
    const full = parseDigits(tables, cleaned.text, region, { regions: undefined, types: undefined })
    if (full.status === 'valid' && full.e164 && full.region && full.type) {
      const recognized = { region: full.region, type: full.type, e164: full.e164 }
      const text = describePhoneError(result.error.code, {
        recognized,
        acceptRegions: options.regions,
        acceptTypes: options.types,
        plans: tables.plans,
        callingCode: full.callingCode ?? undefined,
      })
      result.error = { ...result.error, recognized, message: text.message, fix: text.fix }
    }
  }
  return { ...result, bidiControlsRemoved: cleaned.bidiControlsRemoved }
}

type Draft = Omit<ParsedPhone, 'bidiControlsRemoved'> & { bidiControlsRemoved: number }

function draft(status: PhoneStatus, error: PhoneParseError | null, callingCode: string | null = null): Draft {
  return { status, e164: null, region: null, callingCode, type: null, national: null, bidiControlsRemoved: 0, error }
}

function validDraft(plan: PhonePlan, nsn: string, type: PhoneNumberType): Draft {
  return {
    status: 'valid',
    e164: `+${plan.callingCode}${nsn}`,
    region: plan.region,
    callingCode: plan.callingCode,
    type,
    national: nationalDigits(plan, nsn),
    bidiControlsRemoved: 0,
    error: null,
  }
}

function accepted(accept: Accept, plan: PhonePlan): boolean {
  return accept.regions === undefined || accept.regions.includes(plan.region)
}

function parseDigits(tables: PhoneTables, text: string, region: string | undefined, accept: Accept): Draft {
  const regionPlan = region !== undefined ? (tables.plans[region] ?? null) : null
  if (text.startsWith('+')) return parseInternational(tables, text.slice(1), accept)
  if (text === '') return draft('invalid', makeError('too-short', { plan: regionPlan ?? undefined, acceptTypes: accept.types }))
  if (regionPlan && text.startsWith(regionPlan.internationalPrefix)) {
    return parseInternational(tables, text.slice(regionPlan.internationalPrefix.length), accept)
  }
  if (regionPlan) return parseNational(regionPlan, text, accept)
  if (region !== undefined) {
    // A region was named, and there is no plan for it: nothing is known about its national numbers.
    return draft('unsupported', makeError('unsupported-region', { regions: [region], plans: tables.plans }))
  }
  // A national number and no region: list what it would be in each supported region, choose none.
  const suggestions: string[] = []
  for (const plan of Object.values(tables.plans)) {
    if (!accepted(accept, plan)) continue
    const reading = parseNational(plan, text, accept)
    const found = reading.status === 'valid' && reading.e164 ? [reading.e164] : (reading.error?.code === 'ambiguous' ? (reading.error.suggestions ?? []) : [])
    for (const e164 of found) if (!suggestions.includes(e164)) suggestions.push(e164)
  }
  return draft('invalid', makeError('region-required', { suggestions, plans: tables.plans }))
}

function parseInternational(tables: PhoneTables, digits: string, accept: Accept): Draft {
  if (digits === '') return draft('invalid', makeError('too-short'))
  if (digits.length > E164_MAX_DIGITS) return draft('invalid', makeError('too-long'))
  if (digits.startsWith('0')) return draft('invalid', makeError('invalid-prefix', { leadingZeroAfterPlus: true, plans: tables.plans, acceptRegions: accept.regions }))
  const code = findCallingCode(tables, digits)
  if (!code) {
    const stillTyping = tables.callingCodes.some((c) => {
      const plan = planOfCallingCode(tables, c)
      return plan !== null && accepted(accept, plan) && c.callingCode.startsWith(digits)
    })
    if (stillTyping) return draft('invalid', makeError('too-short'))
    return draft('unsupported', makeError('unsupported-region', { plans: tables.plans }))
  }
  const plan = planOfCallingCode(tables, code)
  if (!plan) {
    return draft('unsupported', makeError('unsupported-region', { callingCode: code.callingCode, regions: code.regions, plans: tables.plans }), code.callingCode)
  }
  if (!accepted(accept, plan)) {
    return draft(
      'invalid',
      makeError('invalid-prefix', { callingCode: code.callingCode, notAccepted: plan, acceptRegions: accept.regions, plans: tables.plans }),
      code.callingCode,
    )
  }
  const nsn = digits.slice(code.callingCode.length)
  const verdict = classifyNational(plan, nsn, accept.types)
  if (verdict.valid) return validDraft(plan, nsn, verdict.type)
  // "+20 010…": the trunk zero typed after the calling code. Rejected, with the repaired number as a suggestion.
  const suggestions: string[] = []
  if (plan.nationalPrefix && nsn.startsWith(plan.nationalPrefix)) {
    const rest = nsn.slice(plan.nationalPrefix.length)
    if (classifyNational(plan, rest, accept.types).valid) suggestions.push(`+${plan.callingCode}${rest}`)
  }
  // With the trunk zero the number has one digit too many, whatever the plan's lengths say about it.
  const trunkAfterCallingCode = suggestions.length > 0
  return draft(
    'invalid',
    makeError(trunkAfterCallingCode ? 'too-long' : verdict.code, { plan, callingCode: code.callingCode, acceptTypes: accept.types, suggestions, trunkAfterCallingCode }),
    code.callingCode,
  )
}

function parseNational(plan: PhonePlan, digits: string, accept: Accept): Draft {
  if (!accepted(accept, plan)) {
    return draft('invalid', makeError('invalid-prefix', { notAccepted: plan, acceptRegions: accept.regions }), null)
  }
  const context = { plan, acceptTypes: accept.types }
  if (plan.nationalPrefix && digits.startsWith(plan.nationalPrefix)) {
    const nsn = digits.slice(plan.nationalPrefix.length)
    const verdict = classifyNational(plan, nsn, accept.types)
    return verdict.valid ? validDraft(plan, nsn, verdict.type) : draft('invalid', makeError(verdict.code, context), plan.callingCode)
  }
  // No trunk prefix: either the national number as it is, or the calling code typed without "+".
  const bare = classifyNational(plan, digits, accept.types)
  const afterCode = digits.startsWith(plan.callingCode) ? digits.slice(plan.callingCode.length) : null
  const coded = afterCode === null ? null : classifyNational(plan, afterCode, accept.types)
  if (bare.valid && coded?.valid && afterCode !== null) {
    const suggestions = [`+${plan.callingCode}${digits}`, `+${plan.callingCode}${afterCode}`]
    return draft('invalid', makeError('ambiguous', { ...context, suggestions }), plan.callingCode)
  }
  if (bare.valid) return validDraft(plan, digits, bare.type)
  if (coded?.valid && afterCode !== null) return validDraft(plan, afterCode, coded.type)
  return draft('invalid', makeError(bare.code, context), plan.callingCode)
}
