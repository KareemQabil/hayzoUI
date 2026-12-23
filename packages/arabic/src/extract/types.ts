import type { FindingLike } from './reasons'
import type { IsoDate } from '../date/iso'
import type { PhoneNumberType, PhoneRegion } from '../generated/phone-plans'
import type { Quantity, QuantityFinding } from '../quantity/index'

/**
 * - `certain`: the message says it and offers nothing against it. Meant to be safe to prefill.
 * - `likely`: the usual reading, with something assumed (a year, a currency, whose number it is). Show it for review.
 * - `unsure`: there are real alternatives, or the evidence is thin. Ask.
 */
export type Confidence = 'certain' | 'likely' | 'unsure'

export interface Reason {
  code: ReasonCode
  ar: string
  en: string
}

export type ReasonCode = keyof typeof import('./reasons').REASONS

/** A half-open range of the ORIGINAL text; `text` is exactly `message.slice(start, end)`. */
export interface Span {
  start: number
  end: number
  text: string
}

/** Another value the message offers. */
export interface Candidate<V> extends Span {
  value: V
  reason: Reason
}

export interface ExtractedField<V> extends Candidate<V> {
  confidence: Confidence
  /** The words that said what the value is («الاسم:»), when there were any. */
  label: Span | null
  /** Other readings of the same evidence, or amounts and dates that play another part. */
  alternatives: Candidate<V>[]
  /** Different values that claim the same field (two phones, two totals). Never empty silently: it lowers the confidence. */
  conflicts: Candidate<V>[]
}

export interface PhoneValue {
  e164: string
  region: PhoneRegion
  type: PhoneNumberType
}
export type MoneyRole = 'total' | 'price' | 'shipping' | 'paid' | 'remaining' | 'discount' | 'unspecified'
export interface MoneyValue {
  /** Integer minor units, the shape of `Money` in @hayzo/arabic/money. */
  minor: number
  currency: string
  role: MoneyRole
}
export interface DateValue {
  iso: IsoDate
  /** True when the message names a day by its distance from today («بكرة», «الخميس»). */
  relative: boolean
}
export interface CodeValue {
  type: 'order' | 'invoice' | 'shipment' | 'unknown'
  code: string
}
export interface ItemValue<T> {
  /** Your catalogue entry. */
  item: T
  /** The catalogue's own name for it. */
  name: string
  /** The exact quantity, or null. It is never assumed to be one. */
  quantity: Quantity | null
  quantityStatus: 'stated' | 'missing' | 'range' | 'approximate' | 'ambiguous'
  /** What was read when the quantity is a range, an estimate or ambiguous. */
  reading: QuantityFinding | null
}

export interface CatalogueEntry {
  name: string
  aliases?: readonly string[]
}

export interface PlaceEntry {
  name: string
  aliases?: readonly string[]
}

export type TextKind = 'name' | 'street' | 'building' | 'floor' | 'apartment' | 'landmark' | 'note' | 'iban'
export type FieldKind = TextKind | 'phone' | 'money' | 'date' | 'code' | 'place' | 'items'

export interface ItemsSpec<T extends CatalogueEntry | string = CatalogueEntry | string> {
  kind: 'items'
  catalogue: readonly T[]
}
export interface PlaceSpec {
  kind: 'place'
  /** Governorates, cities or districts. The corpus has no such list, so none is built in. */
  places: readonly (string | PlaceEntry)[]
}
export type FieldSpec = Exclude<FieldKind, 'items' | 'place'> | { kind: Exclude<FieldKind, 'items' | 'place'> } | ItemsSpec | PlaceSpec
export type ExtractSchema = Readonly<Record<string, FieldSpec>>

type KindOf<S> = S extends string ? S : S extends { kind: infer K } ? K : never
export type ValueOf<S> = KindOf<S> extends infer K
  ? K extends 'phone' ? PhoneValue
    : K extends 'money' ? MoneyValue
    : K extends 'date' ? DateValue
    : K extends 'code' ? CodeValue
    : string
  : never
export type FieldOf<S> = S extends { kind: 'items'; catalogue: readonly (infer T)[] } ? ExtractedField<ItemValue<T>>[] : ExtractedField<ValueOf<S>>

export interface ExtractOptions {
  /** Where a number without «+» is dialled and what «جنيه» and «ريال» mean. EG or SA. Without it nothing national is certain. */
  region?: PhoneRegion
  /** The day the message is read, `YYYY-MM-DD`. Without it «بكرة» is reported and not resolved. */
  today?: string
  /** Currency of an amount written without one («الإجمالي ٤٥٠»). Default: the region's. Such an amount is never `certain`. */
  currency?: string
}

export type RejectedCode = 'invalid-phone' | 'unsupported-phone' | 'invalid-iban' | 'today-not-given' | 'invalid-date' | 'currency-ambiguous' | 'amount-range' | 'amount-invalid' | 'negated' | 'asked' | 'not-in-catalogue' | 'not-a-quantity'

/** Something that looked like a field and was not accepted. It stays in `leftover` too. */
export interface Rejected extends Span {
  kind: FieldKind
  code: RejectedCode
  ar: string
  en: string
}

/** A WhatsApp export header: who sent the line and when. Metadata, not a field of the order. */
export interface MessageHeader extends Span {
  sender: string
  /** Null when the export's day and month cannot be told apart. */
  date: IsoDate | null
}

export interface MultipleReport {
  of: 'people' | 'orders' | 'senders'
  /** One part per person or order: call extractFields on each. */
  parts: Span[]
}

export interface ExtractResult<S extends ExtractSchema> {
  /** One entry per schema key that has evidence. A key without evidence is absent, not null. */
  fields: { [K in keyof S]?: FieldOf<S[K]> }
  /** Every part of the message that no returned field used, in order. Lone punctuation is left out. */
  leftover: Span[]
  headers: MessageHeader[]
  /** Set when the message holds more than one person, order or sender. Every field is then `unsure`. */
  multiple: MultipleReport | null
  rejected: Rejected[]
  /** What @hayzo/arabic/security found hidden in the text. */
  security: FindingLike[]
}
