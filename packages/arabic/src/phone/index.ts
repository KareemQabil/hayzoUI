/**
 * @hayzo/arabic/phone — plan-driven phone numbers for Egypt and Saudi Arabia (arabic.phone.v2).
 *
 *   import { parsePhone } from '@hayzo/arabic/phone'
 *   parsePhone('٠١٠ ١٢٣٤ ٥٦٧٨', { region: 'EG' }).e164 // '+201012345678'
 *
 * The numbering plans are generated from the research corpus (../generated/phone-plans.ts). The older
 * `parsePhoneEG` / `formatPhoneEG` (../phone.ts, Egyptian mobiles only) are unchanged; see README.md for how the
 * two relate.
 */
import { PHONE_CALLING_CODES, PHONE_PLANS } from '../generated/phone-plans'
import { parsePhoneWith, type ParsedPhone, type ParsePhoneOptions } from './engine'
import { formatPartialWith, formatPhoneWith, type FormatPartialOptions, type FormatPhoneOptions, type PartialPhone } from './format'
import type { PhoneTables } from './plan'

const TABLES: PhoneTables = { plans: PHONE_PLANS, callingCodes: PHONE_CALLING_CODES }

/**
 * Reads a phone number as people write it and returns its canonical E.164 value.
 *
 * Accepts Latin, Arabic-Indic and Extended Arabic-Indic digits, spaces (including U+00A0 and U+202F), dashes,
 * dots and parentheses, "+", "00", the national trunk "0" or its absence, and pasted bidi controls (removed and
 * counted in `bidiControlsRemoved`).
 *
 * `status` is `valid` only for a number that matches a compiled numbering plan (EG, SA). A number with the
 * calling code of another region is `unsupported`, with the calling code when the corpus knows it: it is never
 * called invalid and never guessed at.
 */
export function parsePhone(input: string, options?: ParsePhoneOptions): ParsedPhone {
  return parsePhoneWith(TABLES, input, options)
}

/**
 * Formats a stored E.164 number for display, groups joined with U+00A0.
 * `formatPhone('+201012345678')` → "+20 10 12345678"; `{ style: 'national' }` → "010 12345678".
 * A value that is not a valid EG or SA number is returned unchanged.
 */
export function formatPhone(e164: string, options?: FormatPhoneOptions): string {
  return formatPhoneWith(TABLES, e164, options)
}

/**
 * As-you-type formatting: pass what the field holds and the region; get the text to show and the caret position.
 * `formatPhonePartial('0101234', 'EG').text` → "010 1234".
 */
export function formatPhonePartial(input: string, region?: ParsePhoneOptions['region'], options?: FormatPartialOptions): PartialPhone {
  return formatPartialWith(TABLES, input, region, options)
}

/** Short name of `formatPhonePartial`. */
export const formatPartial = formatPhonePartial

export { cleanPhoneInput } from './engine'
export type { CleanedPhone, ParsedPhone, ParsePhoneOptions, PhoneParseError, PhoneParseErrorCode, PhoneStatus } from './engine'
export { mapPhoneCaret, toPhoneNumerals } from './format'
export type { FormatPartialOptions, FormatPhoneOptions, PartialPhone, PhoneNumerals } from './format'
export { phoneTypeName } from './messages'
export { PHONE_CALLING_CODES, PHONE_PLANS, PHONE_REGIONS } from '../generated/phone-plans'
export type { PhoneCallingCode, PhoneCorpusConfidence, PhoneFormatPlan, PhoneNumberType, PhonePlan, PhoneRegion, PhoneTypePlan } from '../generated/phone-plans'
