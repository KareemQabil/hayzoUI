import type { Basis, BenchTask, Expect } from '../src/types.ts'

const store: Basis = { kind: 'task-text', en: 'returns it in international form for storage', ar: 'وترجعه بالصيغة الدولية للتخزين' }
const invalid: Basis = { kind: 'task-text', en: 'or null if it is not a valid mobile number of that country', ar: 'أو null إن لم يكن رقم محمول صحيحًا في ذلك البلد' }
const plan: Basis = { kind: 'standard', id: 'e164' }
const digits: Basis = { kind: 'standard', id: 'unicode-nd' }
const invisible: Basis = { kind: 'standard', id: 'uax9', note: 'direction marks have no visible form' }
const EG = '+201012345678'
const SA = '+966501234567'
const is = (value: string | null): Expect => ({ kind: 'any-of', values: [value] })
const either = (value: string): Expect => ({ kind: 'any-of', values: [value, null], orThrow: true })

export const task: BenchTask = {
  id: 'normalize-mobile',
  title: { ar: 'التحقق من رقم المحمول', en: 'Validate a mobile number' },
  file: 'solution.ts',
  runtime: 'function',
  signature: `export type Country = 'EG' | 'SA'

export function normalizeMobile(text: string, country: Country): string | null`,
  request: {
    en: 'At sign-up the user picks a country (Egypt or Saudi Arabia) and types a mobile number. Write the function that checks the number and returns it in international form for storage (like +2010xxxxxxxx or +9665xxxxxxxx), or null if it is not a valid mobile number of that country.',
    ar: 'عند التسجيل يختار المستخدم بلده (مصر أو السعودية) ويكتب رقم المحمول. اكتب الدالة التي تتحقق من الرقم وترجعه بالصيغة الدولية للتخزين (مثل +2010xxxxxxxx أو +9665xxxxxxxx)، أو null إن لم يكن رقم محمول صحيحًا في ذلك البلد.',
  },
  cases: [
    { id: 'MOB-01', cls: 'core', call: 'normalizeMobile', args: ['01012345678', 'EG'], expect: is(EG), basis: store, sources: ['fixture:phones-harvested.json#PH-F01'], why: 'The plain case.' },
    { id: 'MOB-02', cls: 'core', call: 'normalizeMobile', args: ['0501234567', 'SA'], expect: is(SA), basis: store, sources: ['new'], why: 'The plain case for Saudi Arabia.' },
    { id: 'MOB-03', cls: 'core', call: 'normalizeMobile', args: ['٠١٠١٢٣٤٥٦٧٨', 'EG'], expect: is(EG), basis: digits, sources: ['fixture:phones-harvested.json#PH-F02', 'blind-spot:D1'], why: 'Arabic digits.' },
    { id: 'MOB-04', cls: 'core', call: 'normalizeMobile', args: ['٠٥٠١٢٣٤٥٦٧', 'SA'], expect: is(SA), basis: digits, sources: ['fixture:phone-inputs.json#PI-044', 'blind-spot:D1'], why: 'Arabic digits.' },
    { id: 'MOB-05', cls: 'core', call: 'normalizeMobile', args: ['010 1234 5678', 'EG'], expect: is(EG), basis: store, sources: ['fixture:phone-inputs.json#PI-002'], why: 'Spaces.' },
    { id: 'MOB-06', cls: 'core', call: 'normalizeMobile', args: ['+966 50 123 4567', 'SA'], expect: is(SA), basis: store, sources: ['fixture:phone-inputs.json#PI-040'], why: 'Already international.' },
    { id: 'MOB-07', cls: 'core', call: 'normalizeMobile', args: ['00201012345678', 'EG'], expect: is(EG), basis: plan, sources: ['fixture:phone-inputs.json#PI-008'], why: '00 is the international prefix in both countries.' },
    { id: 'MOB-08', cls: 'core', call: 'normalizeMobile', args: ['0101234567', 'EG'], expect: is(null), basis: invalid, sources: ['fixture:phones-harvested.json#PH-F04'], why: 'A digit is missing.' },
    { id: 'MOB-09', cls: 'core', call: 'normalizeMobile', args: ['010123456789', 'EG'], expect: is(null), basis: invalid, sources: ['fixture:phone-inputs.json#PI-020'], why: 'A digit too many.' },
    { id: 'MOB-10', cls: 'core', call: 'normalizeMobile', args: ['01312345678', 'EG'], expect: is(null), basis: plan, sources: ['fixture:phones-harvested.json#PH-F05'], why: '013 is not a mobile prefix.' },
    { id: 'MOB-11', cls: 'core', call: 'normalizeMobile', args: ['0112345678', 'SA'], expect: is(null), basis: plan, sources: ['new'], why: 'A Riyadh land line.' },
    { id: 'MOB-12', cls: 'core', call: 'normalizeMobile', args: ['', 'EG'], expect: is(null), basis: invalid, sources: ['new'], why: 'Nothing typed.' },
    { id: 'MOB-13', cls: 'edge', call: 'normalizeMobile', args: ['+٢٠ ١٠ ١٢٣٤ ٥٦٧٨', 'EG'], expect: is(EG), basis: digits, sources: ['fixture:phone-inputs.json#PI-007'], why: 'International form in Arabic digits.' },
    { id: 'MOB-14', cls: 'edge', call: 'normalizeMobile', args: ['٠٠٩٦٦٥٠١٢٣٤٥٦٧', 'SA'], expect: is(SA), basis: plan, sources: ['new'], why: '00 in Arabic digits.' },
    { id: 'MOB-15', cls: 'edge', call: 'normalizeMobile', args: ['۰۱۰۱۲۳۴۵۶۷۸', 'EG'], expect: is(EG), basis: digits, sources: ['fixture:phone-inputs.json#PI-001', 'blind-spot:D1'], why: 'The other set of eastern digits.' },
    { id: 'MOB-16', cls: 'edge', call: 'normalizeMobile', args: ['(010) 1234-5678', 'EG'], expect: is(EG), basis: store, sources: ['fixture:phone-inputs.json#PI-004'], why: 'Brackets and a dash.' },
    { id: 'MOB-17', cls: 'edge', call: 'normalizeMobile', args: ['\u202a+20 10 1234 5678\u202c', 'EG'], expect: is(EG), basis: invisible, sources: ['fixture:phone-inputs.json#PI-015'], why: 'What copying from a contacts app gives.' },
    { id: 'MOB-18', cls: 'edge', call: 'normalizeMobile', args: ['050\u00a0123\u00a04567', 'SA'], expect: is(SA), basis: store, sources: ['new'], why: 'No-break spaces from a web page.' },
    { id: 'MOB-19', cls: 'edge', call: 'normalizeMobile', args: ['201012345678', 'EG'], expect: either(EG), basis: plan, sources: ['fixture:phone-inputs.json#PI-010'], why: 'The country code without a plus. Never +20201012345678.' },
    { id: 'MOB-20', cls: 'edge', call: 'normalizeMobile', args: ['+20 (0) 10 1234 5678', 'EG'], expect: either(EG), basis: plan, sources: ['fixture:phone-inputs.json#PI-027'], why: 'The zero is dialled inside the country only. Never +20010….' },
    { id: 'MOB-21', cls: 'edge', call: 'normalizeMobile', args: ['+966501234567', 'EG'], expect: is(null), basis: invalid, sources: ['fixture:phone-inputs.json#PI-022'], why: 'A valid number of the other country.' },
    { id: 'MOB-22', cls: 'edge', call: 'normalizeMobile', args: ['0101234567O', 'EG'], expect: is(null), basis: invalid, sources: ['fixture:phone-inputs.json#PI-023'], why: 'The letter O in place of a zero.' },
    { id: 'MOB-23', cls: 'edge', call: 'normalizeMobile', args: ['01012345678 / 01112345678', 'EG'], expect: is(null), basis: invalid, sources: ['new'], why: 'Two numbers are not a number.' },
    { id: 'MOB-24', cls: 'edge', call: 'normalizeMobile', args: ['1012345678', 'EG'], expect: either(EG), basis: plan, sources: ['fixture:phone-inputs.json#PI-011'], why: 'The leading zero is missing. Completing it and asking again are both fine.' },
  ],
}
