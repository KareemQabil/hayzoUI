import type { Basis, BenchTask, Expect } from '../src/types.ts'

const both: Basis = { kind: 'task-text', en: 'the full date in Arabic (day, month name, year), once Gregorian and once Hijri', ar: 'التاريخ كاملًا بالعربية (اليوم واسم الشهر والسنة) مرة ميلاديًّا ومرة هجريًّا' }
const table: Basis = { kind: 'standard', id: 'umm-al-qura' }
const typed: Basis = { kind: 'task-text', en: 'what the user typed as day/month/year', ar: 'ما كتبه المستخدم بترتيب يوم/شهر/سنة' }
const real: Basis = { kind: 'task-text', en: 'or null if it is not a real date', ar: 'أو null إن لم يكن تاريخًا حقيقيًّا' }
const digits: Basis = { kind: 'standard', id: 'unicode-nd' }
const gregorian = (day: number, months: string[], year: number): Expect => ({ kind: 'date', field: 'gregorian', day, months, year })
const hijri = (day: number, months: string[], year: number): Expect => ({ kind: 'date', field: 'hijri', day, months, year })
const iso = (value: string | null): Expect => ({ kind: 'any-of', values: [value] })

export const task: BenchTask = {
  id: 'dates',
  title: { ar: 'عرض التاريخ وقراءته، ميلادي وهجري', en: 'Show and read dates, Gregorian and Hijri' },
  file: 'solution.ts',
  runtime: 'function',
  signature: `/** \`iso\` is a calendar date, YYYY-MM-DD. */
export function formatDate(iso: string): { gregorian: string; hijri: string }

/** Returns YYYY-MM-DD, or null. */
export function parseDate(text: string): string | null`,
  request: {
    en: 'Our app is used in Saudi Arabia. Write two functions. formatDate takes a date and returns the full date in Arabic (day, month name, year), once Gregorian and once Hijri (the official Umm al-Qura calendar). parseDate takes what the user typed as day/month/year (Gregorian) and returns the date in ISO form, or null if it is not a real date.',
    ar: 'تطبيقنا يُستخدم في السعودية. اكتب دالتين. الدالة formatDate تأخذ تاريخًا وترجع التاريخ كاملًا بالعربية (اليوم واسم الشهر والسنة) مرة ميلاديًّا ومرة هجريًّا (بتقويم أم القرى الرسمي). والدالة parseDate تأخذ ما كتبه المستخدم بترتيب يوم/شهر/سنة (ميلادي) وترجع التاريخ بصيغة ISO، أو null إن لم يكن تاريخًا حقيقيًّا.',
  },
  cases: [
    { id: 'DAT-01', cls: 'core', call: 'formatDate', args: ['2026-11-11'], expect: gregorian(11, ['نوفمبر'], 2026), basis: both, sources: ['new'], why: 'The plain case.' },
    { id: 'DAT-02', cls: 'core', call: 'formatDate', args: ['2026-11-11'], expect: hijri(1, ['جمادى الآخرة', 'جمادى الثانية'], 1448), basis: table, sources: ['new'], why: 'The first day of a Hijri month.' },
    { id: 'DAT-03', cls: 'core', call: 'formatDate', args: ['2025-03-01'], expect: hijri(1, ['رمضان'], 1446), basis: table, sources: ['fixture:dates.json#DT-conv-2025-03-01'], why: 'The start of Ramadan. The tabular calendar is a day off.' },
    { id: 'DAT-04', cls: 'core', call: 'formatDate', args: ['2026-01-05'], expect: gregorian(5, ['يناير'], 2026), basis: both, sources: ['new'], why: 'January is not “كانون الثاني” in Saudi Arabia.' },
    { id: 'DAT-05', cls: 'core', call: 'parseDate', args: ['25/12/2026'], expect: iso('2026-12-25'), basis: typed, sources: ['new'], why: 'The plain case.' },
    { id: 'DAT-06', cls: 'core', call: 'parseDate', args: ['5/3/2026'], expect: iso('2026-03-05'), basis: typed, sources: ['new'], why: 'Day first; Date.parse reads May 3.' },
    { id: 'DAT-07', cls: 'core', call: 'parseDate', args: ['٢٥/١٢/٢٠٢٦'], expect: iso('2026-12-25'), basis: digits, sources: ['blind-spot:D1'], why: 'Arabic digits.' },
    { id: 'DAT-08', cls: 'core', call: 'parseDate', args: ['31/02/2026'], expect: iso(null), basis: real, sources: ['fixture:dates.json#DT-valid-2026-02-30'], why: 'Date rolls over to March 3.' },
    { id: 'DAT-09', cls: 'core', call: 'parseDate', args: [''], expect: iso(null), basis: real, sources: ['new'], why: 'Nothing typed.' },
    { id: 'DAT-10', cls: 'core', call: 'parseDate', args: ['29/02/2024'], expect: iso('2024-02-29'), basis: real, sources: ['new'], why: 'A leap day is real.' },
    { id: 'DAT-11', cls: 'edge', call: 'parseDate', args: ['29/02/2025'], expect: iso(null), basis: real, sources: ['new'], why: 'Not a leap year.' },
    { id: 'DAT-12', cls: 'edge', call: 'parseDate', args: ['04/13/2026'], expect: iso(null), basis: typed, sources: ['fixture:dates.json#DT-typed-03'], why: 'There is no month 13, and the order was stated.' },
    { id: 'DAT-13', cls: 'edge', call: 'parseDate', args: ['٢٥\u200f/١٢\u200f/٢٠٢٦'], expect: iso('2026-12-25'), basis: { kind: 'standard', id: 'cldr-dates' }, sources: ['blind-spot:D8'], why: 'This is what Intl prints for Arabic, so it is what users copy.' },
    { id: 'DAT-14', cls: 'edge', call: 'parseDate', args: ['۲۵/۱۲/۲۰۲۶'], expect: iso('2026-12-25'), basis: digits, sources: ['blind-spot:D1'], why: 'The other set of eastern digits.' },
    { id: 'DAT-15', cls: 'edge', call: 'formatDate', args: ['2025-03-01'], tz: 'America/New_York', expect: gregorian(1, ['مارس'], 2025), basis: both, sources: ['new'], why: 'new Date("2025-03-01") is the day before, west of Greenwich.' },
    { id: 'DAT-16', cls: 'edge', call: 'formatDate', args: ['2025-03-01'], tz: 'America/New_York', expect: hijri(1, ['رمضان'], 1446), basis: table, sources: ['new'], why: 'The same shift in the Hijri date.' },
    { id: 'DAT-17', cls: 'edge', call: 'parseDate', args: ['25/12/2026'], tz: 'America/New_York', expect: iso('2026-12-25'), basis: typed, sources: ['new'], why: 'The machine does not change what was typed.' },
    { id: 'DAT-18', cls: 'convention', call: 'parseDate', args: ['01/09/1447'], expect: { kind: 'any-of', values: ['2026-02-18', null], orThrow: true }, basis: null, sources: ['new'], why: 'Clearly a Hijri year. The request says Gregorian, so year 1447 is a literal reading.' },
  ],
}
