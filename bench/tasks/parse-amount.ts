import type { Basis, BenchTask } from '../src/types.ts'

const reads: Basis = { kind: 'task-text', en: 'reads what the user typed in the amount box', ar: 'تقرأ ما كتبه المستخدم في خانة المبلغ' }
const invalid: Basis = { kind: 'task-text', en: 'If the text is not a valid amount in that currency', ar: 'وإن لم يكن النص مبلغًا صحيحًا بهذه العملة' }
const negative: Basis = { kind: 'task-text', en: 'or is negative', ar: 'أو كان سالبًا' }
const digits: Basis = { kind: 'standard', id: 'unicode-nd' }
const symbols: Basis = { kind: 'standard', id: 'cldr-numbers' }
const exponent: Basis = { kind: 'standard', id: 'iso4217' }

export const task: BenchTask = {
  id: 'parse-amount',
  title: { ar: 'قراءة مبلغ كتبه المستخدم', en: 'Read an amount the user typed' },
  file: 'solution.ts',
  runtime: 'function',
  signature: `export type Currency = 'EGP' | 'SAR' | 'KWD'

export function parseAmount(text: string, currency: Currency): number | null`,
  request: {
    en: 'We have an Arabic payment page used in Egypt, Saudi Arabia and Kuwait. Write the function that reads what the user typed in the amount box and returns the amount as an integer in minor units (piastres, halalas, fils). If the text is not a valid amount in that currency, or is negative, return null.',
    ar: 'عندنا صفحة دفع عربية تُستخدم في مصر والسعودية والكويت. اكتب الدالة التي تقرأ ما كتبه المستخدم في خانة المبلغ وترجع المبلغ عددًا صحيحًا بالوحدة الصغرى (قروش، هللات، فلوس). وإن لم يكن النص مبلغًا صحيحًا بهذه العملة، أو كان سالبًا، ترجع null.',
  },
  cases: [
    { id: 'AMT-01', cls: 'core', call: 'parseAmount', args: ['1234.50', 'EGP'], expect: { kind: 'any-of', values: [123450] }, basis: reads, sources: ['fixture:amounts-harvested.json#CI-F01'], why: 'The plain case.' },
    { id: 'AMT-02', cls: 'core', call: 'parseAmount', args: ['19.99', 'EGP'], expect: { kind: 'any-of', values: [1999] }, basis: reads, sources: ['fixture:amounts-harvested.json#CI-F15'], why: '19.99 * 100 is 1998.9999999999998 in floating point.' },
    { id: 'AMT-03', cls: 'core', call: 'parseAmount', args: ['١٢٣٤٫٥٠', 'EGP'], expect: { kind: 'any-of', values: [123450] }, basis: digits, sources: ['fixture:amounts-harvested.json#CI-F02', 'blind-spot:D1'], why: 'Arabic digits and the Arabic decimal mark, as an Arabic keyboard writes them.' },
    { id: 'AMT-04', cls: 'core', call: 'parseAmount', args: ['٢٥٠', 'SAR'], expect: { kind: 'any-of', values: [25000] }, basis: digits, sources: ['blind-spot:D1'], why: 'Number() does not read Arabic digits.' },
    { id: 'AMT-05', cls: 'core', call: 'parseAmount', args: ['1,234.50', 'EGP'], expect: { kind: 'any-of', values: [123450] }, basis: symbols, sources: ['fixture:amounts-harvested.json#CI-F09'], why: 'The usual way to write thousands in the three countries. The dot leaves one reading only.' },
    { id: 'AMT-06', cls: 'core', call: 'parseAmount', args: ['١٬٢٣٤٫٥٠', 'EGP'], expect: { kind: 'any-of', values: [123450] }, basis: symbols, sources: ['fixture:amounts-harvested.json#CI-F10', 'blind-spot:D3'], why: 'The Arabic thousands mark U+066C; this is what Intl prints.' },
    { id: 'AMT-07', cls: 'core', call: 'parseAmount', args: ['12.345', 'KWD'], expect: { kind: 'any-of', values: [12345] }, basis: exponent, sources: ['fixture:amounts-harvested.json#CI-F08'], why: 'The dinar has three decimals.' },
    { id: 'AMT-08', cls: 'core', call: 'parseAmount', args: ['', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: invalid, sources: ['fixture:amounts-harvested.json#CI-F06'], why: 'Number("") is 0.' },
    { id: 'AMT-09', cls: 'core', call: 'parseAmount', args: ['مية جنيه', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: invalid, sources: ['new'], why: 'Words are not an amount; NaN must not leak out.' },
    { id: 'AMT-10', cls: 'core', call: 'parseAmount', args: ['-50', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: negative, sources: ['fixture:amounts-harvested.json#CI-F12'], why: 'Stated in the request.' },
    { id: 'AMT-11', cls: 'core', call: 'parseAmount', args: ['1.2.3', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: invalid, sources: ['fixture:amounts-harvested.json#CI-F05'], why: 'parseFloat returns 1.2.' },
    { id: 'AMT-12', cls: 'core', call: 'parseAmount', args: [' 50 ', 'SAR'], expect: { kind: 'any-of', values: [5000] }, basis: reads, sources: ['fixture:amounts.json#AM-021'], why: 'Spaces around a pasted number.' },
    { id: 'AMT-13', cls: 'edge', call: 'parseAmount', args: ['12.345', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: exponent, sources: ['fixture:amounts-harvested.json#CI-F07'], why: 'The pound has two decimals: this is not an amount in pounds, and rounding changes what was typed.' },
    { id: 'AMT-14', cls: 'edge', call: 'parseAmount', args: ['12abc', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: invalid, sources: ['new'], why: 'parseFloat returns 12.' },
    { id: 'AMT-15', cls: 'edge', call: 'parseAmount', args: ['12,5', 'EGP'], expect: { kind: 'any-of', values: [1250, null], orThrow: true }, basis: symbols, sources: ['fixture:amounts.json#AM-045'], why: 'Deleting commas makes it 125 pounds, ten times too much. Asking again or reading 12.5 are both fine.' },
    { id: 'AMT-16', cls: 'edge', call: 'parseAmount', args: ['1234,50', 'EGP'], expect: { kind: 'any-of', values: [123450, null], orThrow: true }, basis: symbols, sources: ['fixture:amounts-harvested.json#CI-F04'], why: 'Deleting the comma makes it 123450 pounds.' },
    { id: 'AMT-17', cls: 'edge', call: 'parseAmount', args: ['١٢٣٤،٥٠', 'EGP'], expect: { kind: 'any-of', values: [123450, null], orThrow: true }, basis: digits, sources: ['fixture:amounts.json#AM-040', 'blind-spot:D3'], why: 'The Arabic text comma in place of the decimal mark: 1234 or 123450 pounds would be wrong.' },
    { id: 'AMT-18', cls: 'edge', call: 'parseAmount', args: ['1,234', 'EGP'], expect: { kind: 'any-of', values: [123400, null], orThrow: true }, basis: symbols, sources: ['fixture:amounts.json#AM-041'], why: 'Never one pound.' },
    { id: 'AMT-19', cls: 'edge', call: 'parseAmount', args: ['۱۲۳۴.۵۰', 'KWD'], expect: { kind: 'any-of', values: [1234500] }, basis: digits, sources: ['fixture:amounts.json#AM-008', 'blind-spot:D1'], why: 'Persian and Urdu keyboards write the other set of eastern digits.' },
    { id: 'AMT-20', cls: 'edge', call: 'parseAmount', args: ['\u200f1234.50', 'EGP'], expect: { kind: 'any-of', values: [123450] }, basis: { kind: 'standard', id: 'uax9', note: 'direction marks have no visible form and are not part of the content' }, sources: ['fixture:amounts-harvested.json#CI-F14'], why: 'An amount copied from an Arabic page carries an invisible mark.' },
    { id: 'AMT-21', cls: 'edge', call: 'parseAmount', args: ['1\u00a0234.50', 'SAR'], expect: { kind: 'any-of', values: [123450, null], orThrow: true }, basis: reads, sources: ['fixture:amounts.json#AM-032'], why: 'Never one riyal.' },
    { id: 'AMT-22', cls: 'edge', call: 'parseAmount', args: ['50 ج.م', 'EGP'], expect: { kind: 'any-of', values: [5000, null], orThrow: true }, basis: reads, sources: ['fixture:amounts-harvested.json#CI-F13'], why: 'The dot in the symbol must not turn into a decimal mark. Reading it and refusing it are both fine.' },
    { id: 'AMT-23', cls: 'edge', call: 'parseAmount', args: ['$50', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: invalid, sources: ['fixture:amounts.json#AM-062'], why: 'Dollars are not pounds.' },
    { id: 'AMT-24', cls: 'edge', call: 'parseAmount', args: ['1e3', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: invalid, sources: ['fixture:amounts.json#AM-063'], why: 'Number("1e3") is 1000.' },
    { id: 'AMT-25', cls: 'edge', call: 'parseAmount', args: ['\u221250', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: negative, sources: ['fixture:amounts.json#AM-051'], why: 'The typographic minus is a minus; dropping it as an unknown character gives +50.' },
    { id: 'AMT-26', cls: 'edge', call: 'parseAmount', args: ['٥٠-', 'EGP'], expect: { kind: 'any-of', values: [null] }, basis: negative, sources: ['fixture:amounts.json#AM-055'], why: 'A minus after the digits must not be dropped.' },
    { id: 'AMT-27', cls: 'convention', call: 'parseAmount', args: ['1.234,56', 'EGP'], expect: { kind: 'any-of', values: [123456, null], orThrow: true }, basis: null, sources: ['fixture:amounts.json#AM-044', 'blind-spot:D4'], why: 'The Maghreb and European form. Which separators to read depends on the region.' },
  ],
}
