// What a person types and pastes into each kind of field, and whether the field kept its meaning. Pure.
import { amountReadings, asciiDigits, digitsOf, stripInvisible, toArabicIndic, toExtended } from './arabic.ts'
import type { FieldKind } from './classify.ts'

export interface Trial {
  /** Which habit this is. */
  how: 'arabic-indic' | 'extended' | 'mixed-separator' | 'pasted' | 'international'
  method: 'type' | 'paste'
  text: string
}

export interface Plan {
  /** Latin values tried in turn; the first one the field accepts is the control. */
  controls: string[]
  trials: (control: string) => Trial[]
}

const typed = (how: Trial['how'], text: string): Trial => ({ how, method: 'type', text })
const pasted = (text: string): Trial => ({ how: 'pasted', method: 'paste', text })
/** Latin number with grouping, as a spreadsheet or a chat shows it. */
const grouped = (n: string): string => {
  const [int = '', frac] = n.split('.')
  return int.replace(/\B(?=(\d{3})+$)/g, ',') + (frac === undefined ? '' : `.${frac}`)
}
/**
 * The same phone number with its country code, as contact cards and chats write it. Only for a control with the local 0:
 * a field that took the number without it may have the country code beside it already.
 */
const international = (c: string): Trial[] => {
  const [, code, n] = /^0(1\d{9})$/.test(c) ? ['', '20', c.slice(1)] : /^0(5\d{8})$/.test(c) ? ['', '966', c.slice(1)] : []
  if (!code || !n) return []
  const head = n.length - 7
  return [
    { how: 'international', method: 'type', text: `+${code}${n}` },
    { how: 'international', method: 'paste', text: `+${code} ${n.slice(0, head)} ${n.slice(head, head + 3)} ${n.slice(head + 3)}` },
  ]
}
const arabicSeparators = (s: string): string => toArabicIndic(s).replace(/,/g, '\u066c').replace(/\./g, '\u066b')

export const PLANS: Partial<Record<FieldKind, Plan>> = {
  amount: {
    controls: ['1250.5', '1250', '12.5', '12'],
    trials: (c) => [
      typed('arabic-indic', arabicSeparators(c)),
      typed('extended', toExtended(c).replace('.', '\u066b')),
      ...(c.includes('.') ? [typed('mixed-separator', toArabicIndic(c))] : []),
      pasted(arabicSeparators(grouped(c))),
      pasted(`\u200f${grouped(c)}\u00a0`),
    ],
  },
  integer: {
    controls: ['12', '3', '2'],
    trials: (c) => [typed('arabic-indic', toArabicIndic(c)), typed('extended', toExtended(c)), pasted(`\u200f${toArabicIndic(c)}\u00a0`)],
  },
  phone: {
    controls: ['01012345678', '0501234567', '1012345678', '501234567', '+201012345678', '+966501234567'],
    trials: (c) => [
      typed('arabic-indic', toArabicIndic(c)),
      typed('extended', toExtended(c)),
      // The same number as a contact card or a chat message carries it.
      pasted(`\u202a${c.startsWith('+') ? `${c.slice(0, 3)}\u00a0${c.slice(3)}` : `${c.slice(0, 3)}\u00a0${c.slice(3, 7)}\u00a0${c.slice(7)}`}\u202c`),
      ...international(c),
    ],
  },
  date: {
    controls: ['23/12/2026', '2026-12-23', '12/23/2026', '23-12-2026'],
    trials: (c) => [typed('arabic-indic', toArabicIndic(c)), typed('extended', toExtended(c)), pasted(`\u200f${toArabicIndic(c)}`)],
  },
  code: {
    controls: ['123456', '1234', '12345678901234', '1'],
    trials: (c) => [typed('arabic-indic', toArabicIndic(c)), typed('extended', toExtended(c)), pasted(`\u200e${toArabicIndic(c)}\u200e`)],
  },
  iban: {
    controls: ['EG380019000500000000263180002', 'SA0380000000608010167519'],
    trials: (c) => [
      typed('arabic-indic', c.slice(0, 2) + toArabicIndic(c.slice(2))),
      pasted(`\u200e${c.replace(/(.{4})(?=.)/g, '$1\u00a0')}\u200f`),
    ],
  },
}

export type Verdict = 'same' | 'different' | 'empty'

/** Does `got` still mean `expected`? */
export function compareValue(kind: FieldKind, got: string, expected: string): Verdict {
  const clean = asciiDigits(stripInvisible(got)).trim()
  if (clean === '' || (kind !== 'iban' && digitsOf(clean) === '')) return 'empty'
  switch (kind) {
    case 'amount':
    case 'integer':
      return amountReadings(got).includes(amountReadings(expected)[0] ?? '') ? 'same' : 'different'
    case 'phone': {
      // 0101…, +20101… and 0020101… are one number.
      const national = (s: string): string => digitsOf(s).replace(/^(?:00)?(?:20|966|971|965|974|973|968|962)(?=\d{8,})/, '').replace(/^0+/, '')
      return national(got) === national(expected) ? 'same' : 'different'
    }
    case 'date': {
      const parts = (s: string): string => (asciiDigits(stripInvisible(s)).match(/\d+/g) ?? []).map(Number).sort((a, b) => a - b).join()
      return parts(got) === parts(expected) || digitsOf(got) === digitsOf(expected) ? 'same' : 'different'
    }
    case 'iban': {
      const key = (s: string): string => asciiDigits(stripInvisible(s)).replace(/[^0-9A-Za-z]/g, '').toUpperCase()
      return key(got) === key(expected) ? 'same' : 'different'
    }
    default:
      return digitsOf(got) === digitsOf(expected) ? 'same' : 'different'
  }
}

/** Is `held` what remains of `entered` when its first grouping comma is read as the decimal mark? 1,250.5 → 1.25 */
export function commaAsDecimal(entered: string, held: string): boolean {
  const m = /^(\d{1,3})[,\u066c]([\d.,\u066b\u066c]+)$/u.exec(asciiDigits(stripInvisible(entered)).trim())
  const got = /^(\d+)[.\u066b](\d+)$/u.exec(asciiDigits(stripInvisible(held)).trim())
  if (!m || !got || !/^\d{3}(?!\d)/.test(m[2]!)) return false
  // Reading stops at the next mark, or skips it; either way decimals may be cut or padded.
  const bare = (s: string): string => s.replace(/0+$/, '')
  const decimals = [m[2]!.slice(0, 3), m[2]!.replace(/\D/g, '')]
  return got[1] === m[1] && decimals.some((d) => bare(d) === bare(got[2]!) || d.startsWith(got[2]!))
}

/** Still written in Arabic digits or carrying invisible marks: the meaning is there, but only for a reader. */
export const isRaw = (value: string): boolean => /[\u0660-\u0669\u06f0-\u06f9\u066b\u066c]/u.test(value) || stripInvisible(value) !== value

const TECHNICAL = /\b(?:NaN|undefined|null|TypeError|SyntaxError|Exception|invalid_\w+|ERR_\w+|too_small|too_big|regex|\w+\.\w+\.\w+)\b|\[object Object\]/

/** Why a reader of an Arabic page could not use this message, or null. */
export function errorTextProblem(message: string): 'technical' | 'english' | null {
  if (TECHNICAL.test(message)) return 'technical'
  if (!/\p{Script=Arabic}/u.test(message.replace(/\P{L}/gu, '')) && (message.match(/[A-Za-z]{2,}/g) ?? []).length >= 2) return 'english'
  return null
}

export interface SearchVariant {
  rule: string
  query: string
  what: 'hamza' | 'yaa' | 'taa' | 'tashkeel' | 'tatweel' | 'digits'
}

/** Other spellings of one word that a person would expect to find it. */
export function searchVariants(word: string): SearchVariant[] {
  const out: SearchVariant[] = []
  const add = (rule: string, what: SearchVariant['what'], query: string): void => {
    if (query !== word && !out.some((v) => v.query === query)) out.push({ rule, what, query })
  }
  add('HZP-SEA-001', 'hamza', word.replace(/[أإآٱ]/g, 'ا'))
  add('HZP-SEA-002', 'yaa', word.replace(/ى$/u, 'ي'))
  add('HZP-SEA-002', 'yaa', word.replace(/ي$/u, 'ى'))
  add('HZP-SEA-003', 'taa', word.replace(/ة$/u, 'ه'))
  const plain = word.replace(/[\u064b-\u0652]/g, '')
  if (plain !== word) add('HZP-SEA-004', 'tashkeel', plain)
  else if (/^\p{Script=Arabic}{3,}$/u.test(word)) add('HZP-SEA-004', 'tashkeel', `${word.slice(0, 1)}\u064e${word.slice(1)}`)
  const stretch = /[بتثجحخسشصضطظعغفقكلمنهي](?=[بتثجحخدذرزسشصضطظعغفقكلمنهوي])/u.exec(plain)
  if (stretch) add('HZP-SEA-005', 'tatweel', `${plain.slice(0, stretch.index + 1)}\u0640\u0640${plain.slice(stretch.index + 1)}`)
  if (/[0-9]/.test(word)) add('HZP-SEA-006', 'digits', toArabicIndic(word))
  else if (/[\u0660-\u0669\u06f0-\u06f9]/u.test(word)) add('HZP-SEA-006', 'digits', asciiDigits(word))
  return out
}

const DANGEROUS =
  /save|submit|pay|buy|purchase|order now|checkout|place order|delete|remove|discard|clear|reset|send|publish|post\b|confirm|approve|transfer|withdraw|log ?out|sign ?out|unsubscribe|cancel|archive|invite|upload|download|install|حفظ|احفظ|إرسال|ارسال|أرسل|ارسل|إلغاء|الغاء|حذف|احذف|إزالة|ازالة|أزل|مسح|امسح|دفع|ادفع|شراء|اشتر|إتمام|اتمام|أكمل|تأكيد|تاكيد|أكد|نشر|انشر|تحويل|حوّل|حول|سحب|خروج|تسجيل الخروج|اعتماد|رفض|موافق|أرشف|دعوة|رفع|تحميل|تنزيل|إعادة ضبط/iu

/** Buttons the probe never presses, whatever the mode. An unlabelled control counts as one. */
export const looksDangerous = (label: string): boolean => label.trim() === '' || DANGEROUS.test(label.replace(/[\u064b-\u0652\u0640]/g, ''))

/** Links the probe never follows: a GET link can still end a session or delete something. */
export const isDangerousLink = (href: string, label: string): boolean =>
  /log-?out|sign-?out|delete|remove|unsubscribe|cancel|confirm|download/i.test(href) || (label.trim() !== '' && looksDangerous(label))
