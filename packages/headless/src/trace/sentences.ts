/**
 * Every sentence the engine says, in Arabic and English, through the messages module: labels and values arrive
 * already formatted and are isolated on insertion. The Arabic avoids forms that depend on the reader's gender or on
 * the gender of the label («القيمة: …، حاصل جمع …»). Not reviewed by a native-language editor.
 */
import { defineMessages, type MessageTools } from '@hayzo/arabic/messages'
import type { RoundingMode } from '@hayzo/arabic/money'
import type { Voice } from './format'

interface Said {
  label: string
  value: string
}
interface Pair extends Said {
  a: string
  b: string
}
/** Puts the digits of a counted phrase in the reader's numerals when they are the extended ones. */
type Write = (text: string) => string
type Ar = MessageTools<'ar'>
type En = MessageTools<'en'>

/** «السعر (١٢٠ ج.م)»: a name and its value as one unit with the direction of the sentence around it. */
export const term = (voice: Voice, label: string, value: string): string => {
  const [open, close] = voice.language === 'ar' ? ['\u2067', '\u2069'] : ['\u2066', '\u2069']
  return `${open}\u2068${label}\u2069 (${value})${close}`
}

const MODES: Record<RoundingMode, { ar: string; en: string }> = {
  'half-up': { ar: 'إلى الأقرب، والنصف يبتعد عن الصفر', en: 'to the nearest, halves away from zero' },
  'half-even': { ar: 'إلى الأقرب، والنصف إلى المضاعف الزوجي', en: 'to the nearest, halves to the even multiple' },
  down: { ar: 'نحو الصفر', en: 'toward zero' },
  up: { ar: 'بعيدًا عن الصفر', en: 'away from zero' },
}
const item = { zero: 'صفر بنود', one: 'بند واحد', two: 'بندين', few: 'بنود', many: 'بندًا', other: 'بند' }
const share = { one: 'جزء واحد', two: 'جزأين', few: 'أجزاء', many: 'جزءًا', other: 'جزء' }

interface SourceParts {
  origin?: string
  by?: string
  at?: string
  ref?: string
}
const sourceAr = (p: SourceParts, t: Ar) => {
  const known = [p.origin && `المصدر ${t.v(p.origin)}`, p.by && `الإدخال بواسطة ${t.v(p.by)}`, p.at && `الوقت ${t.v(p.at)}`, p.ref && `المرجع ${t.v(p.ref)}`].filter(Boolean)
  return known.length > 0 ? known.join('، ') : 'والمصدر غير مسجَّل'
}
const sourceEn = (p: SourceParts, t: En) => {
  const known = [p.origin && `from ${t.v(p.origin)}`, p.by && `entered by ${t.v(p.by)}`, p.at && `on ${t.v(p.at)}`, p.ref && `reference ${t.v(p.ref)}`].filter(Boolean)
  return known.length > 0 ? known.join(', ') : 'with no recorded source'
}

export type Direction = 'up' | 'down' | 'none'
const effectAr = (direction: Direction, amount: string, t: Ar) => (direction === 'none' ? 'بلا أثر' : `${direction === 'up' ? 'زيادة' : 'نقص'} ${t.v(amount)}`)
const effectEn = (direction: Direction, amount: string, t: En) => (direction === 'none' ? 'no effect' : `${direction === 'up' ? 'up' : 'down'} ${t.v(amount)}`)

interface Effect {
  direction: Direction
  amount: string
}

export const sentences = defineMessages({
  input: {
    ar: (p: Said & SourceParts, t) => `${t.v(p.label)}: ${t.v(p.value)}، مُدخل، ${sourceAr(p, t)}.`,
    en: (p: Said & SourceParts, t) => `${t.v(p.label)}: ${t.v(p.value)}, an input, ${sourceEn(p, t)}.`,
  },
  sum: {
    ar: (p: Said & { count: number; write: Write; items: string[]; more: boolean }, t) =>
      p.count === 0 ? `${t.v(p.label)}: ${t.v(p.value)}، إذ لا توجد بنود.` : `${t.v(p.label)}: ${t.v(p.value)}، حاصل جمع ${p.write(t.counted(p.count, item))}: ${p.more ? `${p.items.map((x) => t.v(x)).join('، ')}، وغيرها` : t.list(p.items)}.`,
    en: (p: Said & { count: number; write: Write; items: string[]; more: boolean }, t) =>
      p.count === 0 ? `${t.v(p.label)}: ${t.v(p.value)}, because there are no items.` : `${t.v(p.label)}: ${t.v(p.value)}, the sum of ${p.write(t.v(p.count))} ${t.plural(p.count, { one: 'item', other: 'items' })}: ${p.more ? `${p.items.map((x) => t.v(x)).join(', ')} and others` : t.list(p.items)}.`,
  },
  subtract: {
    ar: (p: Pair, t) => `${t.v(p.label)}: ${t.v(p.value)}، الباقي من ${t.v(p.a)} بعد طرح ${t.v(p.b)}.`,
    en: (p: Pair, t) => `${t.v(p.label)}: ${t.v(p.value)}, what is left of ${t.v(p.a)} after taking off ${t.v(p.b)}.`,
  },
  multiply: {
    ar: (p: Pair, t) => `${t.v(p.label)}: ${t.v(p.value)}، حاصل ضرب ${t.v(p.a)} في ${t.v(p.b)}.`,
    en: (p: Pair, t) => `${t.v(p.label)}: ${t.v(p.value)}, ${t.v(p.a)} times ${t.v(p.b)}.`,
  },
  percent: {
    ar: (p: Pair, t) => `${t.v(p.label)}: ${t.v(p.value)}، بتطبيق ${t.v(p.b)} على ${t.v(p.a)}.`,
    en: (p: Pair, t) => `${t.v(p.label)}: ${t.v(p.value)}, at ${t.v(p.b)} of ${t.v(p.a)}.`,
  },
  'percent-included': {
    ar: (p: Pair & { rate: string; whole: string }, t) => `${t.v(p.label)}: ${t.v(p.value)}، الجزء المتضمَّن في ${t.v(p.a)} بتطبيق ${t.v(p.b)}، أي ${t.v(p.rate)} من كل ${t.v(p.whole)}.`,
    en: (p: Pair & { rate: string; whole: string }, t) => `${t.v(p.label)}: ${t.v(p.value)}, the part already included in ${t.v(p.a)} at ${t.v(p.b)}, that is ${t.v(p.rate)} of every ${t.v(p.whole)}.`,
  },
  round: {
    ar: (p: Said & { a: string; to: string; mode: RoundingMode } & Effect, t) =>
      p.direction === 'none' ? `${t.v(p.label)}: ${t.v(p.value)}، ولم يغيّر التقريب شيئًا في ${t.v(p.a)}.` : `${t.v(p.label)}: ${t.v(p.value)}، بعد تقريب ${t.v(p.a)} إلى مضاعفات ${t.v(p.to)} (${MODES[p.mode].ar})، وفرق التقريب ${effectAr(p.direction, p.amount, t)}.`,
    en: (p: Said & { a: string; to: string; mode: RoundingMode } & Effect, t) =>
      p.direction === 'none' ? `${t.v(p.label)}: ${t.v(p.value)}; rounding changed nothing in ${t.v(p.a)}.` : `${t.v(p.label)}: ${t.v(p.value)}, after rounding ${t.v(p.a)} to multiples of ${t.v(p.to)} (${MODES[p.mode].en}); the rounding difference is ${effectEn(p.direction, p.amount, t)}.`,
  },
  allocate: {
    ar: (p: Said & { a: string; count: number; write: Write }, t) => `${t.v(p.label)}: توزيع ${t.v(p.a)} على ${p.write(t.counted(p.count, share))} بحسب الأوزان، ومجموع الأجزاء هو المبلغ كاملًا.`,
    en: (p: Said & { a: string; count: number; write: Write }, t) => `${t.v(p.label)}: ${t.v(p.a)} split into ${p.write(t.v(p.count))} ${t.plural(p.count, { one: 'share', other: 'shares' })} by weight; the shares add up to the whole amount.`,
  },
  part: {
    ar: (p: Said & { a: string; weight: string }, t) => `${t.v(p.label)}: ${t.v(p.value)}، النصيب من ${t.v(p.a)} المقابل لوزن ${t.v(p.weight)}.`,
    en: (p: Said & { a: string; weight: string }, t) => `${t.v(p.label)}: ${t.v(p.value)}, the share of ${t.v(p.a)} that goes with ${t.v(p.weight)}.`,
  },
  min: {
    ar: (p: Said & { items: string[]; more: boolean }, t) => `${t.v(p.label)}: ${t.v(p.value)}، الأقل من بين ${p.more ? `${p.items.map((x) => t.v(x)).join('، ')}، وغيرها` : t.list(p.items)}.`,
    en: (p: Said & { items: string[]; more: boolean }, t) => `${t.v(p.label)}: ${t.v(p.value)}, the smallest of ${p.more ? `${p.items.map((x) => t.v(x)).join(', ')} and others` : t.list(p.items)}.`,
  },
  max: {
    ar: (p: Said & { items: string[]; more: boolean }, t) => `${t.v(p.label)}: ${t.v(p.value)}، الأكبر من بين ${p.more ? `${p.items.map((x) => t.v(x)).join('، ')}، وغيرها` : t.list(p.items)}.`,
    en: (p: Said & { items: string[]; more: boolean }, t) => `${t.v(p.label)}: ${t.v(p.value)}, the largest of ${p.more ? `${p.items.map((x) => t.v(x)).join(', ')} and others` : t.list(p.items)}.`,
  },
  variance: {
    ar: (p: Pair & { size: string; direction: Direction }, t) =>
      p.direction === 'none' ? `${t.v(p.label)}: لا فرق، ${t.v(p.a)} يطابق ${t.v(p.b)}.` : `${t.v(p.label)}: ${p.direction === 'down' ? 'عجز' : 'زيادة'} ${t.v(p.size)}، إذ إن ${t.v(p.a)} ${p.direction === 'down' ? 'أقل' : 'أكبر'} من ${t.v(p.b)}.`,
    en: (p: Pair & { size: string; direction: Direction }, t) =>
      p.direction === 'none' ? `${t.v(p.label)}: no difference; ${t.v(p.a)} matches ${t.v(p.b)}.` : `${t.v(p.label)}: ${p.direction === 'down' ? 'short by' : 'over by'} ${t.v(p.size)}, ${t.v(p.a)} against the expected ${t.v(p.b)}.`,
  },

  'diff.total': {
    ar: (p: { label: string; from: string; to: string } & Effect, t) => (p.direction === 'none' ? `${t.v(p.label)}: ${t.v(p.to)} قبل التغيير وبعده.` : `${t.v(p.label)}: من ${t.v(p.from)} إلى ${t.v(p.to)}، أي ${effectAr(p.direction, p.amount, t)}.`),
    en: (p: { label: string; from: string; to: string } & Effect, t) => (p.direction === 'none' ? `${t.v(p.label)}: ${t.v(p.to)} before and after.` : `${t.v(p.label)}: from ${t.v(p.from)} to ${t.v(p.to)}, ${effectEn(p.direction, p.amount, t)}.`),
  },
  'diff.input': {
    ar: (p: { label: string; from: string; to: string } & Effect & SourceParts, t) => `تغيير ${t.v(p.label)} من ${t.v(p.from)} إلى ${t.v(p.to)}: ${effectAr(p.direction, p.amount, t)} (${sourceAr(p, t).replace(/^و/, '')}).`,
    en: (p: { label: string; from: string; to: string } & Effect & SourceParts, t) => `Changing ${t.v(p.label)} from ${t.v(p.from)} to ${t.v(p.to)}: ${effectEn(p.direction, p.amount, t)} (${sourceEn(p, t).replace(/^with /, '')}).`,
  },
  'diff.added': {
    ar: (p: { label: string } & Effect, t) => `إضافة ${t.v(p.label)}: ${effectAr(p.direction, p.amount, t)}.`,
    en: (p: { label: string } & Effect, t) => `Adding ${t.v(p.label)}: ${effectEn(p.direction, p.amount, t)}.`,
  },
  'diff.removed': {
    ar: (p: { label: string } & Effect, t) => `حذف ${t.v(p.label)}: ${effectAr(p.direction, p.amount, t)}.`,
    en: (p: { label: string } & Effect, t) => `Removing ${t.v(p.label)}: ${effectEn(p.direction, p.amount, t)}.`,
  },
  'diff.rule': {
    ar: (p: { label: string } & Effect, t) => `تغيير طريقة حساب ${t.v(p.label)}: ${effectAr(p.direction, p.amount, t)}.`,
    en: (p: { label: string } & Effect, t) => `Calculating ${t.v(p.label)} differently: ${effectEn(p.direction, p.amount, t)}.`,
  },
  'diff.together': {
    ar: (p: { labels: string[] } & Effect, t) => `تغييرات لا تُحسب إلا معًا (${t.list(p.labels)}): ${effectAr(p.direction, p.amount, t)}.`,
    en: (p: { labels: string[] } & Effect, t) => `Changes that only work together (${t.list(p.labels)}): ${effectEn(p.direction, p.amount, t)}.`,
  },
  'diff.order': {
    ar: 'الأنصبة محسوبة بتطبيق التغييرات واحدًا بعد الآخر بهذا الترتيب، ولبعضها أثر مختلف لو حدث وحده.',
    en: 'The shares come from applying the changes one after the other in this order; some would have a different effect alone.',
  },

  'check.adds-up': {
    ar: (p: { label: string; total: string; parts: string; size: string; direction: Direction }, t) => `${t.v(p.label)}: ${t.v(p.total)} لا يساوي مجموع أجزائه ${t.v(p.parts)}، والفرق ${t.v(p.size)}.`,
    en: (p: { label: string; total: string; parts: string; size: string; direction: Direction }, t) => `${t.v(p.label)}: ${t.v(p.total)} is not the sum of its parts, ${t.v(p.parts)}; the difference is ${t.v(p.size)}.`,
  },
  'check.all-parts': {
    ar: (p: { label: string; size: string }, t) => `${t.v(p.label)}: أجزاء التوزيع غير مستعملة كلها مرة واحدة، والفرق ${t.v(p.size)}.`,
    en: (p: { label: string; size: string }, t) => `${t.v(p.label)}: the shares of the split are not each used exactly once; the difference is ${t.v(p.size)}.`,
  },
  'check.whole-units': {
    ar: (p: { items: string[] }, t) => `قيم فيها كسر من الوحدة الصغرى بلا خطوة تقريب: ${t.list(p.items)}.`,
    en: (p: { items: string[] }, t) => `Values that still hold a fraction of a minor unit, with no rounding step: ${t.list(p.items)}.`,
  },
})

export function say<C extends (typeof sentences.codes)[number]>(voice: Voice, code: C, params: object = {}): string {
  return (sentences.format as (code: string, params: object, options: object) => string)(code, params, { locale: voice.language, numerals: voice.numerals === 'latn' ? 'latn' : 'arab', isolate: voice.isolate })
}
