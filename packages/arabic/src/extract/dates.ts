/** Clock times (blocked, so that «الساعة ٥ ونص» is not five and a half of anything) and calendar dates. */
import { fromCalendarDate, toCalendarDate, type CalendarId } from '../date/calendar'
import { addDays, daysBetween, tryIsoDate, weekday, WEEKDAYS, type IsoDate, type Weekday } from '../date/iso'
import { monthNames, weekdayNames } from '../date/names'
import { parseDateText } from '../date/parse'
import { foldWord } from '../quantity/fold'
import { NUMBER_WORDS } from '../quantity/lexicon'
import { clauseBefore, type Context, type Hit } from './context'
import { DATE_BOUND, NEGATION, PAST_VERB, TIME_WORDS, WANT } from './lexicon'
import type { DateValue } from './types'

const PART = '(?:ص|م|صباحا|مسا|مساا|الصبح|الصباح|بالليل|بليل|ليلا|العصر|الضهر|الظهر|المغرب|العشا|الفجر|am|pm)'
const CLOCK = String.raw`\d{1,2}(?::\d{2})?`
const TIMES = [
  new RegExp(String.raw`(?<!\p{L})(?:ال)?ساعه[^\S\n]+(?:${CLOCK}|\p{L}+)(?:[^\S\n]+و?[^\S\n]*(?:نص|نصف|ربع|تلت|ثلث)(?!\p{L})|[^\S\n]+الا[^\S\n]+(?:ربع|تلت|ثلث|خمسه))?(?:[^\S\n]*${PART}(?!\p{L}))?`, 'gu'),
  new RegExp(String.raw`(?<![\d/.:])(?:من[^\S\n]+)?${CLOCK}(?:[^\S\n]*(?:ل|الي|-)[^\S\n]*${CLOCK})?[^\S\n]*${PART}(?!\p{L})`, 'gu'),
  /(?<![\d/.:])\d{1,2}:\d{2}(?::\d{2})?(?![\d:])/gu,
]

export function blockTimes(ctx: Context): void {
  for (const [i, pattern] of TIMES.entries()) {
    for (const m of ctx.text.matchAll(pattern)) {
      if (i === 0) {
        // «الساعة كام» holds no time; a word there must be a number.
        const word = m[0].split(/\s+/)[1] ?? ''
        const entry = NUMBER_WORDS.get(word)
        if (!/^\d/.test(word) && entry?.k !== 'unit' && entry?.k !== 'ten' && entry?.k !== 'teen') continue
      }
      ctx.take(m.index, m.index + m[0].length)
    }
  }
}

const MONTHS = new Map<string, { calendar: CalendarId; month: number }>()
monthNames('gregory', 'ar-EG').forEach((n, i) => MONTHS.set(foldWord(n), { calendar: 'gregory', month: i + 1 }))
monthNames('gregory', 'en-US').forEach((n, i) => MONTHS.set(n.toLowerCase(), { calendar: 'gregory', month: i + 1 }))
monthNames('gregory', 'en-US', 'abbreviated').forEach((n, i) => MONTHS.set(n.toLowerCase(), { calendar: 'gregory', month: i + 1 }))
monthNames('islamic-umalqura', 'ar-SA').forEach((n, i) => MONTHS.set(foldWord(n), { calendar: 'islamic-umalqura', month: i + 1 }))
for (const [name, month] of [['يوليه', 7], ['يونيه', 6], ['اغسطس', 8]] as const) MONTHS.set(name, { calendar: 'gregory', month })
const MONTH_NAMES = [...MONTHS.keys()].sort((a, b) => b.length - a.length).join('|')

const NUMERIC = /(?<![\d/.-])(\d{1,4}([/.-])\d{1,2}\2\d{2,4})(?![\d/-])(?:[^\S\n]*(ه|هجري|هجريه|ميلادي|ميلاديه)(?!\p{L}))?/gu
const NAMED = new RegExp(String.raw`(?<![\d/.\p{L}-])(?:(\d{1,2})[^\S\n]*(او|ولا|والا|-|ل|الي|و)[^\S\n]*)?(\d{1,2})[^\S\n]+(?:من[^\S\n]+)?(?:شهر[^\S\n]+)?(${MONTH_NAMES})(?!\p{L})(?:[^\S\n]*,?[^\S\n]*(\d{4})(?!\d))?`, 'gu')
const NAMED_EN = /(?<!\p{L})(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)[^\S\n]+(\d{1,2})(?:st|nd|rd|th)?(?!\d)(?:[^\S\n]*,?[^\S\n]*(\d{4})(?!\d))?/gu
const SHORT = /(?<![\d/.\p{L}-])(\d{1,2})\/(\d{1,2})(?![\d/])/gu
const DAY_ONLY = /(?<!\p{L})يوم[^\S\n]+(\d{1,2})(?![\d/.:])(?![^\S\n]*(?:او|ولا)[^\S\n]*\d)/gu
/** «خلوه الأحد», «يوصل الاثنين»: said to a day even without «يوم». «خليهم الاتنين» is «make it both». */
const TO_A_DAY = /^[وفه]?(?:خل[يو]?ه|خليها|خلوها|اجلو?ه|اجلها|اجلوها|غيروه|غيروها|نأجله|ناجله|يكون|يوصل|توصل|يوصلني|توصيل|التوصيل|توصلوه|توصلونه|وصلوه|ابعتوه|ابعتوها|ابعته|ارسلوه|ارسلوها|ترسلونه|التسليم|الاستلام|موعد|الموعد|استلم|استلمه|هستلم|استلام|قبل|بعد|لحد|حتي|من)$/
const DATE_CUE = new Set(['يوم', 'بتاريخ', 'تاريخ', 'التاريخ', 'الموافق', 'موعد', 'الموعد', 'معاد', 'المعاد', 'قبل', 'حتي', 'لحد', 'التسليم', 'on', 'date', 'by', 'في'].map(foldWord))
/** «شارع ٢٦ يوليو» and «مدينة ٦ أكتوبر» are places. */
const NAMED_AFTER_A_DAY = new Set(['شارع', 'مدينه', 'حي', 'ميدان', 'كوبري', 'محور', 'مدرسه', 'مسجد', 'العنوان', 'عنوان', 'عنواني', 'ساكن', 'ساكنه', 'المدينه'])

const DAY_NAMES = new Map<string, Weekday>()
for (const locale of ['ar-EG', 'en-US'] as const) {
  const names = weekdayNames(locale)
  for (const d of WEEKDAYS) DAY_NAMES.set(foldWord(names[d]), d)
}
for (const [name, d] of [['الاتنين', 'mon'], ['التلات', 'tue'], ['الثلاثا', 'tue'], ['الاربع', 'wed'], ['الاربعا', 'wed'], ['جمعه', 'fri'], ['سبت', 'sat'], ['خميس', 'thu'], ['احد', 'sun'], ['الاثنين', 'mon']] as const) DAY_NAMES.set(name, d)
/** These are ordinary words unless «يوم» comes before them: «الاتنين» is also «both». */
const NEEDS_DAY = new Set(['الاتنين', 'التلات', 'الاربع', 'جمعه', 'سبت', 'خميس', 'احد', 'الاحد'])
const NEXT = new Set(['الجاي', 'الجايه', 'الجي', 'القادم', 'القادمه', 'المقبل', 'المقبله', 'اللي جاي', 'next'].map(foldWord))
const PREVIOUS = new Set(['الماضي', 'الماضيه', 'الفايت', 'الفايته', 'فات', 'فاتت', 'راح', 'last'].map(foldWord))

const RELATIVE = new Map<string, number>()
for (const w of ['اليوم', 'النهارده', 'النهاردا', 'انهارده', 'انهاردا', 'نهارده', 'today', 'tonight']) RELATIVE.set(w, 0)
for (const w of ['بكره', 'بكرا', 'بكرة', 'باكر', 'غدا', 'الغد', 'tomorrow', 'tmrw']) RELATIVE.set(foldWord(w), 1)
for (const w of ['امبارح', 'مبارح', 'امس', 'البارح', 'البارحه', 'yesterday']) RELATIVE.set(w, -1)

/** «كنت عندكم الخميس», «جيتلكم يوم الاحد», «زرتكم السبت»: a visit, a purchase or a call that has been. */
const BEEN = /^[وف]?(?:كن(?:ت|ا)|جي(?:ت|نا)\p{L}{0,4}|جه|جم|زر(?:ت|نا)\p{L}{0,3}|مري(?:ت|نا)|عدي(?:ت|نا)|رح(?:ت|نا)|لقي(?:ت|نا)|ا?خد(?:ت|نا)\p{L}{0,3}|اخذ(?:ت|نا)\p{L}{0,3}|اشتري(?:ت|نا)\p{L}{0,3}|استلم(?:ت|نا)\p{L}{0,3}|طلب(?:ت|نا)\p{L}{0,3}|اتصل(?:ت|نا)|كلم(?:ت|نا)\p{L}{0,3}|دفع(?:ت|نا)|حول(?:ت|نا))$/u

export interface DateBase {
  iso: IsoDate
  /** True when it is the day the message was sent and that is not today. */
  fromHeader: boolean
}

type Conf = Hit<DateValue>['conf']
type Why = Hit<DateValue>['reason']

export function readDates(ctx: Context, today: IsoDate | null, baseAt: (a: number) => DateBase | null): Hit<DateValue>[] {
  const out: Hit<DateValue>[] = []
  const text = ctx.text
  const alt = (iso: IsoDate, a: number, b: number, reason: Why, relative = false) => ({ value: { iso, relative }, key: iso as string, a, b, reason })
  const add = (iso: IsoDate, a: number, b: number, conf: Conf, reason: Why, rank: number, alts: Hit<DateValue>['alts'] = [], relative = false): void => {
    const i = ctx.tokenAt(a)
    const prev = ctx.before(i, 1)[0] ?? ''
    ctx.take(a, b)
    // «مش هينفع بكرة»
    const unfit = /^[هبي]?ينفع$/.test(prev) && NEGATION.has(ctx.before(i, 2)[1] ?? '')
    if (NEGATION.has(prev) || prev === 'الا' || unfit) {
      ctx.reject('date', 'negated', a, b)
      return
    }
    const denied = ctx.after(ctx.tokenAt(b), 1)[0]
    const shaky = denied === 'مش' || denied === 'مو'
    // «كنت هاجي بكرة»: a plan that may not hold.
    const gone = conf === 'certain' && !relative && today !== null && daysBetween(today, iso) < 0
    // «لحد بكرة», «من بكرة», «كل سنة وانت طيب ١/١»: a bound or a greeting, not the day itself.
    const was = conf === 'certain' && ((relative && ctx.before(i, 4).some((w) => w === 'كنت' || w === 'كان')) || ctx.closeBefore(i, 2).some((w) => DATE_BOUND.has(w)) || ctx.closeBefore(i, 3).some((w) => NEGATION.has(w)) || ctx.closeBefore(i, 5).includes('سنه') || (denied !== undefined && /^بالكتير|^بالكثير|^كحد/.test(denied)))
    out.push({ ...alt(iso, a, b, shaky ? 'several-values' : gone ? 'past-day' : was ? 'open-ended' : reason, relative), conf: shaky ? 'unsure' : was || gone ? 'likely' : conf, rank, label: null, alts })
  }
  /** A day and month without a year: the occurrence from a month back to eleven months on. */
  const nearest = (calendar: CalendarId, month: number, day: number): IsoDate[] => {
    if (today === null) return []
    const now = toCalendarDate(today, calendar)
    if (!now.ok) return []
    const found: IsoDate[] = []
    for (const year of [now.value.year - 1, now.value.year, now.value.year + 1]) {
      const iso = calendar === 'gregory' ? tryIsoDate(year, month, day) : fromCalendarDate({ calendar, year, month, day })
      if (iso.ok) found.push(iso.value)
    }
    const inWindow = (d: IsoDate): boolean => daysBetween(today, d) >= -30 && daysBetween(today, d) < 335
    return [...found.filter(inWindow), ...found.filter((d) => !inWindow(d) && daysBetween(today, d) > -365)]
  }

  for (const m of text.matchAll(NUMERIC)) {
    const a = m.index
    const b = a + m[0].length
    if (ctx.isTaken(a, b)) continue
    const typed = m[1] as string
    const era = m[3]
    const year = /^\d{4}/.exec(typed)?.[0] ?? /\d{4}$/.exec(typed)?.[0] ?? ''
    const hijri = era?.startsWith('ه') || (era === undefined && Number(year) >= 1400 && Number(year) <= 1500)
    const read = (order: 'dmy' | 'mdy') => {
      const r = parseDateText(typed, { order, pivotYear: hijri ? 1499 : 2079, ...(hijri ? { calendar: 'islamic-umalqura' as const } : {}) })
      return r.ok && r.value ? r.value.iso : null
    }
    const main = read('dmy')
    const other = read('mdy')
    if (main === null && other === null) {
      if (year !== '') {
        ctx.reject('date', 'invalid-date', a, b)
        ctx.take(a, b)
      }
      continue
    }
    if (main === null) add(other as IsoDate, a, b, 'likely', 'day-month-order', 2)
    else if (other !== null && other !== main) add(main, a, b, 'likely', 'day-month-order', 2, [alt(other, a, b, 'day-month-order')])
    else if (hijri && era === undefined) add(main, a, b, 'likely', 'hijri-assumed', 2)
    else add(main, a, b, year === '' ? 'likely' : 'certain', year === '' ? 'year-assumed' : 'valid-format', 2)
  }

  const named = (a: number, b: number, day: number, name: string, year: string | undefined): void => {
    const month = MONTHS.get(name)
    if (!month || day < 1) return
    if (NAMED_AFTER_A_DAY.has(ctx.before(ctx.tokenAt(a), 1)[0] ?? '')) return
    if (year !== undefined) {
      const iso = month.calendar === 'gregory' ? tryIsoDate(Number(year), month.month, day) : fromCalendarDate({ calendar: month.calendar, year: Number(year), month: month.month, day })
      if (iso.ok) add(iso.value, a, b, 'certain', 'valid-format', 2)
      else ctx.reject('date', 'invalid-date', a, b)
      return
    }
    const [iso, next] = nearest(month.calendar, month.month, day)
    if (iso === undefined) {
      if (today === null) ctx.reject('date', 'today-not-given', a, b)
      return
    }
    // «٦ أكتوبر» is a city and «٢٦ يوليو» a street more often than they are days.
    const place = (day === 6 && month.month === 10) || (day === 26 && month.month === 7)
    add(iso, a, b, place ? 'unsure' : 'likely', place ? 'could-be-a-word' : 'year-assumed', place ? 0 : 2, next ? [alt(next, a, b, 'year-assumed')] : [])
  }
  for (const m of text.matchAll(NAMED)) {
    const a = m.index
    const b = a + m[0].length
    if (ctx.isTaken(a, b)) continue
    named(a, b, Number(m[3]), m[4] as string, m[5])
    if (m[1] !== undefined) named(a, a + m[1].length, Number(m[1]), m[4] as string, m[5])
  }
  for (const m of text.matchAll(NAMED_EN)) if (!ctx.isTaken(m.index, m.index + m[0].length)) named(m.index, m.index + m[0].length, Number(m[2]), m[1] as string, m[3])

  for (const m of text.matchAll(SHORT)) {
    const a = m.index
    const b = a + m[0].length
    const [day, month] = [Number(m[1]), Number(m[2])]
    if (ctx.isTaken(a, b) || day < 1 || day > 31 || month < 1 || month > 12) continue
    const i = ctx.tokenAt(a)
    const cue = ctx.before(i, 1).some((w) => DATE_CUE.has(w))
    if (!cue && (day < 10 || ctx.units.has(ctx.word(ctx.tokenAt(b))))) continue
    const [iso, next] = nearest('gregory', month, day)
    if (iso) add(iso, a, b, cue ? 'likely' : 'unsure', 'year-assumed', cue ? 2 : 0, next ? [alt(next, a, b, 'year-assumed')] : [])
    else if (today === null) ctx.reject('date', 'today-not-given', a, b)
  }

  for (const m of text.matchAll(DAY_ONLY)) {
    const b = m.index + m[0].length
    const a = b - (m[1] as string).length
    const day = Number(m[1])
    if (ctx.isTaken(a, b) || day < 1 || day > 31 || today === null || ctx.before(ctx.tokenAt(m.index), 1)[0] === 'كل') continue
    for (let k = 0; k < 62; k++) {
      const iso = addDays(today, k)
      if (Number(iso.slice(8)) === day) {
        add(iso, m.index, b, 'likely', 'year-assumed', 2)
        break
      }
    }
  }

  /** A past verb in the clause of the day. «كنت عايز اطلب الجمعة» is a polite wish. */
  const been = (from: number, next: number): boolean => {
    const clause = clauseBefore(ctx, from).slice(0, 6)
    for (let k = next; k < next + 2 && ctx.tokens[k]?.kind === 'word'; k++) clause.push(ctx.tokens[k]?.text ?? '')
    if (clause.some((v) => WANT.has(v.replace(/^و/, '')))) return false
    const near = ctx.before(from, 3)
    // «طلبت ٢ برجر يوصلوا الجمعة», «حولت الخميس والاستلام الجمعة»: the day belongs to the nearest word that takes one.
    if (/^و?(?:يوصل|يتسلم|هستلم|توصل)\p{L}*$|^و?(?:ال)?(?:توصيل|تسليم|استلام)$/u.test(near[0] ?? '') && !near.some((v) => /^و?كان(?:ت)?$/.test(v))) return false
    return near.some((v) => PAST_VERB.has(v)) || clause.some((v) => BEEN.test(v))
  }
  const absolute = out.filter((h) => !h.value.relative).map((h) => h.value.iso)
  for (let i = 0; i < ctx.tokens.length; i++) {
    const w = ctx.word(i)
    if (w === '') continue
    const bare = w.length > 4 && w.startsWith('و') ? w.slice(1) : w.length > 5 && w.startsWith('لل') ? `ال${w.slice(2)}` : w.length > 4 && w.startsWith('ل') && !RELATIVE.has(w) && !DAY_NAMES.has(w) ? w.slice(1) : w
    const t = ctx.tokens[i] as { a: number; b: number }
    const from = t.a + (w.startsWith('لل') && bare !== w ? 0 : w.length - bare.length)
    const prev = ctx.word(i - 1)
    const next = ctx.word(i + 1)
    const shift = RELATIVE.get(bare)
    if (shift !== undefined) {
      const original = ctx.span(from, t.b).text
      if (bare === 'غدا' && original.includes('ء')) continue
      if (bare === 'اليوم' && (prev === 'في' || prev === 'طول' || prev === 'نفس' || prev === 'هذا' || next === 'اللي' || next === 'التالي' || next === 'كله')) continue
      // «بكره الكزبرة» is «I hate coriander».
      if (bare === 'بكره' && !original.includes('ة') && next.startsWith('ال') && !TIME_WORDS.has(next) && !DAY_NAMES.has(next)) continue
      let a = from
      let days = shift
      if (shift === 1 && prev === 'بعد') {
        days = 2
        a = (ctx.tokens[i - 1] as { a: number }).a
      } else if (shift === -1 && prev === 'اول') {
        days = -2
        a = (ctx.tokens[i - 1] as { a: number }).a
      }
      resolve(a, t.b, days, bare === 'باكر' ? 'likely' : 'certain')
      continue
    }
    const day = DAY_NAMES.get(bare)
    if (day !== undefined) {
      // «الأحد الموافق 27/12», «الأحد 27/12»: the date beside it makes it a day.
      const beside = next === 'الموافق' || (absolute.length > 0 && ctx.tokens[i + 1]?.kind === 'num')
      const said = /^[لبو]?يوم$/.test(prev)
      const pointed = said || w.startsWith('ل') || (TO_A_DAY.test(prev) && !(prev === 'بعد' && i < 2)) || (/^(?:مش|مو|لا)$/.test(prev) && DAY_NAMES.has(ctx.word(i + 2)))
      if (NEEDS_DAY.has(bare) && !pointed && !beside && !NEXT.has(next) && !(next === 'اللي')) continue
      if (prev === 'كل' || (said && ctx.word(i - 2) === 'كل')) continue
      const base = baseAt(from)
      const a = said ? (ctx.tokens[i - 1] as { a: number }).a : from
      const second = ctx.word(i + 2)
      const past = PREVIOUS.has(next) || (next === 'اللي' && PREVIOUS.has(second))
      const coming = NEXT.has(next) || (next === 'اللي' && (second === 'جاي' || second === 'جايه'))
      const afterNext = next === 'اللي' && second === 'بعده'
      const b = (ctx.tokens[past || coming || afterNext ? i + (next === 'اللي' ? 2 : 1) : i] as { b: number }).b
      if (!base) {
        ctx.reject('date', 'today-not-given', a, b)
        continue
      }
      let ahead = (WEEKDAYS.indexOf(day) - WEEKDAYS.indexOf(weekday(base.iso)) + 7) % 7
      // «الأحد الموافق 27/12»: the date says which Sunday.
      if (absolute.some((d) => weekday(d) === day)) {
        ctx.take(a, b)
        continue
      }
      const sameDay = ahead === 0
      if (sameDay) ahead = 7
      if (!past && !coming && !afterNext && been(said ? i - 1 : i, i + 1)) {
        // «طلبته يوم الأحد»: most likely the one that passed.
        const ago = addDays(base.iso, sameDay ? 0 : ahead - 7)
        add(ago, a, b, 'unsure', 'past-day', 0, [alt(addDays(base.iso, ahead), a, b, 'weekday', true)], true)
      } else if (past) add(addDays(base.iso, sameDay ? -7 : ahead - 7), a, b, 'likely', 'past-day', 0, [], true)
      else if (afterNext) add(addDays(base.iso, ahead + 7), a, b, 'unsure', 'next-weekday', 1, [], true)
      else if (sameDay) add(coming ? addDays(base.iso, 7) : base.iso, a, b, coming ? 'likely' : 'unsure', 'weekday', 1, coming ? [] : [alt(addDays(base.iso, 7), a, b, 'weekday', true)], true)
      else add(addDays(base.iso, ahead), a, b, 'likely', coming ? 'next-weekday' : base.fromHeader ? 'relative-to-header' : 'weekday', 1, coming ? [alt(addDays(base.iso, ahead + 7), a, b, 'next-weekday', true)] : [], true)
      continue
    }
    if (bare === 'بعد' || bare === 'كمان') {
      const later = distance(ctx, i + 1)
      if (later) resolve(from, later.b, later.days, 'likely')
    }
  }
  return out

  function resolve(a: number, b: number, days: number, conf: Conf): void {
    const base = baseAt(a)
    if (!base) {
      ctx.reject('date', 'today-not-given', a, b)
      return
    }
    const iso = addDays(base.iso, days)
    const past = days < 0
    const alts = base.fromHeader && today !== null ? [alt(addDays(today, days), a, b, 'relative-day', true)] : []
    add(iso, a, b, base.fromHeader || past ? 'likely' : conf, base.fromHeader ? 'relative-to-header' : past ? 'past-day' : 'relative-day', past ? 0 : 1, alts, true)
  }
}

/** «يومين», «٣ أيام», «أسبوع». */
function distance(ctx: Context, i: number): { days: number; b: number } | null {
  const end = (k: number): number => (ctx.tokens[k] as { b: number }).b
  const w = ctx.word(i)
  if (w === 'يوم') return /^\d/.test(ctx.free(i + 1)?.text ?? '') ? null : { days: 1, b: end(i) }
  if (w === 'يومين') return { days: 2, b: end(i) }
  if (w === 'اسبوع') return { days: 7, b: end(i) }
  if (w === 'اسبوعين') return { days: 14, b: end(i) }
  const t = ctx.free(i)
  const unit = ctx.word(i + 1)
  if (!t || !['ايام', 'تيام', 'يوم', 'اسابيع'].includes(unit)) return null
  const n = t.kind === 'num' && /^\d{1,2}$/.test(t.text) ? Number(t.text) : (() => {
    const e = NUMBER_WORDS.get(t.text)
    return e?.k === 'unit' || e?.k === 'ten' || e?.k === 'fraction-or-unit' ? Number(e.v) : null
  })()
  return n === null ? null : { days: unit === 'اسابيع' ? n * 7 : n, b: end(i + 1) }
}
