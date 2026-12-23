/** Phones, emails, identity numbers and addresses, read into comparable values. Pure. */
import { normalizeDigits, stripBidiControls } from '../digits'
import { cleanPhoneInput, parsePhone, type PhoneRegion } from '../phone/index'
import { foldArabicWord } from './parts'
import { ADDRESS_NOISE, ROLE_MAILBOXES } from './rules'

export type PhoneKind = 'mobile' | 'fixed' | 'service' | 'unverified'
export interface ReadPhone {
  raw: string
  /**
   * E.164 where a numbering plan confirms the number, else the bare digits after «?». A number without a country
   * code can be valid in two regions («050 123 4567»: Mansoura, or a Saudi mobile), and then both are kept.
   */
  readings: ReadonlyArray<{ value: string; kind: PhoneKind }>
  /** The digits as written, without «+», «00» or a leading zero. */
  bare: string
}

/** «01000000000», «01111111111», «01234567890»: typed to get past a required field. «01012345678» can be real. */
function isPlaceholderDigits(digits: string): boolean {
  if (/(\d)\1{7}$/.test(digits)) return true
  const tail = digits.slice(-10)
  return tail.length >= 9 && ('01234567890123456789'.includes(tail) || '98765432109876543210'.includes(tail))
}

export function readPhone(raw: string, regions: readonly PhoneRegion[]): ReadPhone | null {
  const cleaned = cleanPhoneInput(raw)
  if (cleaned.text === null) return null
  const bare = cleaned.text.replace(/^[+0]+/, '')
  if (isPlaceholderDigits(bare)) return null
  const readings: Array<{ value: string; kind: PhoneKind }> = []
  for (const region of regions) {
    const p = parsePhone(raw, { region })
    if (p.status !== 'valid' || p.e164 === null || readings.some((r) => r.value === p.e164)) continue
    readings.push({ value: p.e164, kind: p.type === 'mobile' ? 'mobile' : p.type === 'fixedLine' ? 'fixed' : 'service' })
  }
  if (readings.length > 0) return { raw, readings, bare }
  return bare.length < 7 ? null : { raw, readings: [{ value: `?${bare}`, kind: 'unverified' }], bare }
}

/** The reading two phones have in common; a mobile one first. */
export function commonReading(p: ReadPhone, q: ReadPhone): { value: string; kind: PhoneKind } | null {
  const common = p.readings.filter((r) => q.readings.some((s) => s.value === r.value))
  return common.find((r) => r.kind === 'mobile') ?? common[0] ?? null
}

/** A number no plan confirms, written with and without its country code. */
export function sameTail(p: ReadPhone, q: ReadPhone): boolean {
  if (p.readings[0]?.kind !== 'unverified' && q.readings[0]?.kind !== 'unverified') return false
  return Math.min(p.bare.length, q.bare.length) >= 9 && (p.bare.endsWith(q.bare) || q.bare.endsWith(p.bare))
}

export function readEmail(raw: string): { value: string; role: boolean } | null {
  const text = stripBidiControls(normalizeDigits(raw).text).text.trim().toLowerCase()
  const at = text.lastIndexOf('@')
  if (at < 1 || at === text.length - 1 || /\s/.test(text)) return null
  return { value: text, role: ROLE_MAILBOXES.includes(text.slice(0, at)) }
}

export interface ReadId {
  value: string
  /** Numbers of different kinds do not contradict each other: a resident can hold two. */
  kind: 'eg' | 'sa' | 'other'
}

export function readId(raw: string): ReadId | null {
  const value = stripBidiControls(normalizeDigits(raw).text).text.replace(/[\s\-./]/g, '').toUpperCase()
  if (value.length < 6 || /^(.)\1+$/.test(value) || /^(?:0?1234567890?)/.test(value)) return null
  return { value, kind: /^[23]\d{13}$/.test(value) ? 'eg' : /^[12]\d{9}$/.test(value) ? 'sa' : 'other' }
}

/** One digit changed or two neighbours swapped: what a typing mistake looks like. */
export function isNearId(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  const at: number[] = []
  for (let i = 0; i < a.length && at.length <= 2; i++) if (a[i] !== b[i]) at.push(i)
  if (at.length === 1) return true
  const [i, j] = at
  return at.length === 2 && i !== undefined && j === i + 1 && a[i] === b[j] && a[j] === b[i]
}

export function readCode(raw: string): string | null {
  const value = stripBidiControls(normalizeDigits(raw).text).text.replace(/\s/g, '').toUpperCase()
  return value === '' ? null : value
}

const NOISE = new Set(ADDRESS_NOISE)

/** The words of an address that tell a place, sorted, or null when there are too few to compare. */
export function readAddress(raw: string): readonly string[] | null {
  const words = raw.split(/[\s,،/\-.]+/u).map(foldArabicWord).filter((w) => w !== '' && !NOISE.has(w))
  const set = [...new Set(words)].sort()
  return set.length >= 2 ? set : null
}

export function addressLikeness(a: readonly string[], b: readonly string[]): number {
  let common = 0
  for (const w of a) if (b.includes(w)) common++
  return common / (a.length + b.length - common)
}
