/** Reading one typed quantity, and finding every quantity inside a longer text. */
import { foldText, originalSpan, tokenize } from './fold'
import { rationalToDecimal, toRational, type Rational } from './rational'
import { Scanner, splitPrefixes, type AmbiguityReason, type Amount, type Phrase, type Reading } from './scan'
import { unitTable, type UnitDefinition, type UnitId } from './units'

export interface Quantity {
  /** Exact, in lowest terms: «ثلث» is 1/3. */
  readonly value: Rational
  /** The same value as a plain decimal string («3.5»), or null when it has no finite decimal. */
  readonly decimal: string | null
  /** A built-in {@link UnitId}, the id of a unit you passed, or null when no unit was written. */
  readonly unit: UnitId | (string & {}) | null
  /** True for «كيلو طماطم»: the number one is understood, not written. */
  readonly implied: boolean
}

export type QuantityReading = { readonly kind: 'exact'; readonly quantity: Quantity } | { readonly kind: 'range'; readonly from: Quantity; readonly to: Quantity }

export type QuantityStatus = 'empty' | 'valid' | 'range' | 'approximate' | 'ambiguous' | 'invalid'
export type QuantityErrorCode = 'no-quantity' | 'unexpected-text' | 'negative' | 'invalid-number'

export interface BilingualText {
  ar: string
  en: string
}

export interface QuantityApproximation {
  /** The word that says so («حوالي»), «كام» for a question, or `juxtaposed` for «تلاتة أربعة». */
  marker: string
  /** The figure it is about, or null for «كام كيلو». It is information, not a value to store. */
  about: QuantityReading | null
  unit: string | null
}

export interface QuantityFinding {
  status: 'valid' | 'range' | 'approximate' | 'ambiguous'
  /** The one exact value. Null unless `status` is `valid`. */
  quantity: Quantity | null
  /** Set when `status` is `range`. */
  range: { from: Quantity; to: Quantity } | null
  approximate: QuantityApproximation | null
  /** Set when `status` is `ambiguous`: every reading, the more usual one first. None is chosen. */
  candidates: QuantityReading[]
  ambiguity: { code: AmbiguityReason; message: BilingualText } | null
}

export interface QuantityMatch extends QuantityFinding {
  /** [start, end) in the original text. */
  start: number
  end: number
  text: string
}

export interface QuantityResult extends Omit<QuantityFinding, 'status'> {
  status: QuantityStatus
  input: string
  error: { code: QuantityErrorCode; start: number; end: number; message: BilingualText; fix: BilingualText } | null
}

export interface ParseQuantityOptions {
  /** Units of your own, read before the built-in ones. */
  units?: readonly UnitDefinition[]
}

const AMBIGUITY: Readonly<Record<AmbiguityReason, BilingualText>> = {
  comma: { ar: 'الفاصلة قد تكون علامة عشرية أو فاصل آلاف.', en: 'The comma can be a decimal mark or a thousands separator.' },
  'thousand-and-half': { ar: '«ألف ونص» تُقال بمعنى ألف وخمسمئة، وحرفيًّا ألف ونصف.', en: '«ألف ونص» is said for 1500 and literally means 1000.5.' },
  'fraction-or-number': { ar: '«تلت» و«تمن» قد تكون كسرًا (ثلث، ثُمن) أو عددًا (ثلاثة، ثمانية).', en: '«تلت» and «تمن» can be a fraction (a third, an eighth) or a number (three, eight).' },
  alternatives: { ar: 'كُتب أكثر من عدد ولم يُختر أحدها.', en: 'More than one number was written and none was chosen.' },
  'missing-and': { ar: 'عددان متتاليان بلا واو: قد يكونان عددًا واحدًا.', en: 'Two number words with no «و» between them: they may be one number.' },
  'descending-range': { ar: 'بداية المدى ليست أصغر من نهايته.', en: 'The range does not start below its end.' },
  'spaced-digits': { ar: 'مجموعتا أرقام بينهما مسافة: قد تكونان عددًا واحدًا.', en: 'Two groups of digits with a space between them: they may be one number.' },
}

const quantityOf = (a: Amount): Quantity => {
  const value = toRational(a.v)
  return { value, decimal: rationalToDecimal(value), unit: a.unit?.id ?? null, implied: a.implied }
}
const readingOf = (r: Reading): QuantityReading => (r.kind === 'exact' ? { kind: 'exact', quantity: quantityOf(r.amount) } : { kind: 'range', from: quantityOf(r.from), to: quantityOf(r.to) })

export function findingOf(phrase: Phrase): QuantityFinding {
  const none = { quantity: null, range: null, approximate: null, candidates: [], ambiguity: null }
  const b = phrase.body
  if (b.kind === 'exact') return { ...none, status: 'valid', quantity: quantityOf(b.amount) }
  if (b.kind === 'range') return { ...none, status: 'range', range: { from: quantityOf(b.from), to: quantityOf(b.to) } }
  if (b.kind === 'approximate') return { ...none, status: 'approximate', approximate: { marker: b.marker, about: b.about ? readingOf(b.about) : null, unit: b.unit?.id ?? null } }
  return { ...none, status: 'ambiguous', candidates: b.readings.map(readingOf), ambiguity: { code: b.reason, message: AMBIGUITY[b.reason] } }
}

const ERRORS: Readonly<Record<QuantityErrorCode, { message: BilingualText; fix: BilingualText }>> = {
  'no-quantity': { message: { ar: 'لا توجد كمية في النص.', en: 'There is no quantity in the text.' }, fix: { ar: 'اكتب عددًا بالأرقام أو بالكلام، مثل «٣ كيلو» أو «خمسة ونص».', en: 'Write a number in digits or words, such as «٣ كيلو» or «خمسة ونص».' } },
  'unexpected-text': { message: { ar: 'في النص كلام غير الكمية.', en: 'The text holds something besides the quantity.' }, fix: { ar: 'اكتب الكمية وحدها، أو استعمل findQuantities لنص أطول.', en: 'Give the quantity alone, or call findQuantities for a longer text.' } },
  negative: { message: { ar: 'الكمية لا تكون سالبة.', en: 'A quantity cannot be negative.' }, fix: { ar: 'احذف علامة السالب.', en: 'Remove the minus sign.' } },
  'invalid-number': { message: { ar: 'الرقم مكتوب بصيغة غير مفهومة.', en: 'The number is not written in a readable form.' }, fix: { ar: 'اكتبه برقم واحد وعلامة عشرية واحدة، مثل 3.5.', en: 'Write one number with one decimal mark, such as 3.5.' } },
}

/**
 * Reads a text that is a quantity and nothing else.
 *
 *   parseQuantity('خمسة ونص كيلو').quantity   // { value: { num: '11', den: '2' }, decimal: '5.5', unit: 'kg', … }
 *   parseQuantity('ألف ونص').candidates       // 1500 and 1000.5: said both ways, so not chosen
 *
 * Never throws on user text and never picks a reading: a range, an estimate and an ambiguity are results of their own.
 */
export function parseQuantity(input: string | null | undefined, options: ParseQuantityOptions = {}): QuantityResult {
  const raw = input ?? ''
  const folded = foldText(raw)
  const units = unitTable(options.units)
  const tokens = splitPrefixes(tokenize(folded), units)
  const none = { quantity: null, range: null, approximate: null, candidates: [], ambiguity: null }
  const fail = (code: QuantityErrorCode, a: number, b: number, candidates: QuantityReading[] = []): QuantityResult => {
    const [start, end] = originalSpan(folded, a, b)
    return { ...none, candidates, status: 'invalid', input: raw, error: { code, start, end, ...ERRORS[code] } }
  }
  const first = tokens[0]
  if (!first) return { ...none, status: 'empty', input: raw, error: null }
  const scanner = new Scanner(folded, tokens, units)
  if (first.text === '-' && tokens[1]?.kind === 'num') return fail('negative', first.a, first.b)
  const phrase = scanner.phrase(0)
  if (!phrase) {
    if (first.kind === 'num') return fail('invalid-number', first.a, first.b)
    for (let i = 1; i < tokens.length; i++) {
      const later = scanner.phrase(i)
      if (later) return fail('unexpected-text', first.a, (tokens[i - 1] ?? first).b, readingsIn(findingOf(later)))
    }
    return fail('no-quantity', first.a, tokens[tokens.length - 1]?.b ?? first.b)
  }
  const finding = findingOf(phrase)
  const extra = tokens[phrase.end]
  if (extra) return fail('unexpected-text', extra.a, tokens[tokens.length - 1]?.b ?? extra.b, readingsIn(finding))
  return { ...finding, input: raw, error: null }
}

function readingsIn(f: QuantityFinding): QuantityReading[] {
  if (f.quantity) return [{ kind: 'exact', quantity: f.quantity }]
  if (f.range) return [{ kind: 'range', ...f.range }]
  return f.candidates
}

/**
 * Every quantity in a longer text, in order, with its exact place in the original.
 * Any number counts, so a street number or a phone comes back too: `@hayzo/arabic/extract` is what tells them apart.
 */
export function findQuantities(text: string, options: ParseQuantityOptions = {}): QuantityMatch[] {
  const folded = foldText(text)
  const units = unitTable(options.units)
  const tokens = splitPrefixes(tokenize(folded), units)
  const scanner = new Scanner(folded, tokens, units)
  const out: QuantityMatch[] = []
  for (let i = 0; i < tokens.length; ) {
    const phrase = scanner.phrase(i)
    if (!phrase) {
      i++
      continue
    }
    const [start, end] = originalSpan(folded, (tokens[phrase.start] as { a: number }).a, (tokens[phrase.end - 1] as { b: number }).b)
    out.push({ ...findingOf(phrase), start, end, text: text.slice(start, end) })
    i = phrase.end
  }
  return out
}

/** Converts exactly between units of one dimension, or returns null («كرتونة» has no known content). */
export { convertValue } from './units'
