/**
 * useDateField — a date typed in three parts, for any three <input> elements.
 *
 *   const date = useDateField({ defaultValue: '2026-12-23' })
 *   <label {...date.getLabelProps()}>تاريخ الميلاد</label>
 *   <div {...date.getGroupProps()}>{date.segments.map((s) => <input key={s.segment} {...date.getInputProps(s.segment)} />)}</div>
 *
 * Contract
 *   - The value is a Gregorian ISO date or `null`, whatever calendar the parts are typed in. `null` covers both an
 *     empty field and one that does not hold a real date yet; `issue` tells the two apart.
 *   - Any digit system is accepted, also mixed. Nothing typed is corrected: 31 in a 30-day month stays 31 and is
 *     reported. A year needs its four digits; the century is never guessed.
 *   - A part counts once it is finished: when no further digit could belong to it, or when focus leaves it. So the
 *     app never receives the year 2 on the way to 2026.
 *   - A Gregorian year between 1300 and 1500 is almost always a Hijri year typed in the wrong field. It is neither
 *     converted nor stored: `question` offers both readings, and the value stays `null` until one is chosen.
 *   - A real date outside min/max, or an unavailable one, IS the value, together with an `issue`.
 */
import { useCallback, useId, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent, type FocusEvent, type KeyboardEvent, type SyntheticEvent } from 'react'
import { normalizeDigits, stripBidiControls } from '@hayzo/arabic'
import { calendarRange, dateFromSegments, dateSegmentLimits, dateSegmentOrder, dateToSegments, formatDate, isIsoDate, monthName, parseDateText, type CalendarId, type DateSegment, type DateSegments, type IsoDate } from '@hayzo/arabic/date'
import { keyInputFromEvent, listKeyAction } from '@hayzo/headless/keyboard'
import { fieldControlAria, fieldIds } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import { warnOnce } from '../../internal/warn-once'
import { useControllableState } from '../../platform/controllable'
import { dateDigits, dualDate, useDateEnvironment, type DateEnvironment, type DateEnvironmentOptions } from '../calendar/date-environment'
import { dateFieldIssue, type DateFieldIssue } from './messages'

export interface DateFieldLabels {
  day: string
  month: string
  year: string
  /** Shown in an empty part. */
  dayPlaceholder: string
  monthPlaceholder: string
  yearPlaceholder: string
  /** Said for an empty part. */
  empty: string
  required: string
  gregorian: string
  hijri: string
  /** Names of the button that shows the calendar in use and switches to the other one. */
  switchToGregorian: string
  switchToHijri: string
  /** In the dual display, when the date has no Hijri counterpart. */
  noHijri: string
}

export const DATE_FIELD_LABELS: { readonly ar: DateFieldLabels; readonly en: DateFieldLabels } = {
  ar: {
    day: 'اليوم',
    month: 'الشهر',
    year: 'السنة',
    dayPlaceholder: 'يوم',
    monthPlaceholder: 'شهر',
    yearPlaceholder: 'سنة',
    empty: 'فارغ',
    required: 'مطلوب',
    gregorian: 'ميلادي',
    hijri: 'هجري',
    switchToGregorian: 'هجري، التبديل إلى الميلادي',
    switchToHijri: 'ميلادي، التبديل إلى الهجري',
    noHijri: 'لا مقابل هجري في جدول أم القرى',
  },
  en: {
    day: 'Day',
    month: 'Month',
    year: 'Year',
    dayPlaceholder: 'dd',
    monthPlaceholder: 'mm',
    yearPlaceholder: 'yyyy',
    empty: 'Empty',
    required: 'required',
    gregorian: 'Gregorian',
    hijri: 'Hijri',
    switchToGregorian: 'Hijri, switch to Gregorian',
    switchToHijri: 'Gregorian, switch to Hijri',
    noHijri: 'no Hijri date in the Umm al-Qura table',
  },
}

/** What changed the value. */
export type DateFieldSource = 'typing' | 'step' | 'paste' | 'answer'

export interface DateFieldChangeDetails {
  source: DateFieldSource
  calendar: CalendarId
  /** Why the date is not acceptable; `null` when it is, or when the field is empty. */
  issue: DateFieldIssue | null
}

export interface UseDateFieldOptions extends DateEnvironmentOptions {
  /** Gregorian ISO date, or `null` for empty. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null, details: DateFieldChangeDetails) => void
  /** The calendar the parts are typed and shown in. Controlled. Default: the scope's, else Gregorian. */
  calendar?: CalendarId
  defaultCalendar?: CalendarId
  onCalendarChange?: (calendar: CalendarId) => void
  /** Earliest and latest accepted date, ISO, included. */
  min?: string | null
  max?: string | null
  isDateUnavailable?: (date: string) => boolean
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  invalid?: boolean
  /** The app's own error message, or whether there is one. It takes the place of the field's `issue`. */
  error?: unknown
  /** Whether a description is rendered with `getDescriptionProps()`. */
  hasDescription?: boolean
  /** Base of every id: `x-control`, `x-label`, `x-description`, `x-error`. Generated when omitted. */
  id?: string
  labels?: Partial<DateFieldLabels>
}

type Texts = Readonly<Record<DateSegment, string>>

interface FieldState {
  /** What each part holds, in Latin digits. Text, not numbers: «26» in the year is not the year 26. */
  texts: Texts
  /** The part being typed: shown as typed, not judged yet. */
  drafting: DateSegment | null
  /** Focus has left the whole field since the last edit: an unfinished date may now be reported. */
  left: boolean
  /** Pasted text that could not be read as one date. */
  badPaste: boolean
  /** A year that is known to be meant as Gregorian: it came with the value, or the person said so. */
  knownYear: string
  /** The Hijri date `texts` also name, while it is not known which one is meant. */
  doubt: IsoDate | null
  /** The value and calendar `texts` stand for; when the props disagree, the props win. */
  value: string | null
  calendar: CalendarId
}

const EMPTY: Texts = { day: '', month: '', year: '' }
const LENGTH: Readonly<Record<DateSegment, number>> = { day: 2, month: 2, year: 4 }
/** Page Up / Page Down: a jump that is worth a key in each part. */
const PAGE: Readonly<Record<DateSegment, number>> = { day: 7, month: 3, year: 10 }

const pad = (segment: DateSegment, n: number) => String(n).padStart(LENGTH[segment], '0')

function textsOf(value: string | null, calendar: CalendarId): Texts {
  const parts = dateToSegments(value, calendar)
  if (!parts.ok) return EMPTY
  const { day, month, year } = parts.value
  if (day === null || month === null || year === null) return EMPTY
  return { day: pad('day', day), month: pad('month', month), year: pad('year', year) }
}

const numbersOf = (texts: Texts): DateSegments => {
  const read = (text: string) => (text === '' ? null : Number(text))
  return { day: read(texts.day), month: read(texts.month), year: read(texts.year) }
}

/** The date the parts name, or `null`. A year that is not four digits long names nothing. */
function dateOf(texts: Texts, calendar: CalendarId): IsoDate | null {
  if (texts.year.length !== LENGTH.year) return null
  const date = dateFromSegments(numbersOf(texts), calendar)
  return date.ok ? date.value : null
}

/** The same digits read as a Hijri date, when the engine says the Gregorian reading is unlikely; else `null`. */
function hijriReading(texts: Texts): IsoDate | null {
  const typed = dateOf(texts, 'gregory')
  if (typed === null) return null
  const read = parseDateText(typed, { calendar: 'gregory' })
  if (!read.ok || read.value === null || !read.value.hints.includes('year-looks-hijri')) return null
  return dateOf(texts, 'islamic-umalqura')
}

interface Limits {
  min?: string | null
  max?: string | null
  isDateUnavailable?: (date: string) => boolean
}

/** What is wrong with a stored date, or `null`: the same reasons a field gives for it. */
export function judgeIsoDate(iso: string, calendar: CalendarId, env: DateEnvironment, limits: Limits): DateFieldIssue | null {
  const shown = textsOf(iso, calendar)
  return shown === EMPTY ? judge(textsOf(iso, 'gregory'), 'gregory', env, limits) : judge(shown, calendar, env, limits)
}

/** What is wrong with a finished set of parts. Pure, so the value and its reason are always computed together. */
function judge(texts: Texts, calendar: CalendarId, env: DateEnvironment, { min, max, isDateUnavailable }: Limits): DateFieldIssue | null {
  const options = { locale: env.locale, numerals: env.numerals }
  const issue = (code: DateFieldIssue['code'], params: Record<string, string | number> = {}) => dateFieldIssue(code, params, options)
  const { day, month, year } = numbersOf(texts)
  const range = calendarRange(calendar)
  if (month !== null && (month < 1 || month > 12)) return issue('date-invalid-month', { min: 1, max: 12 })
  if (day !== null) {
    const widest = dateSegmentLimits('day', {}, calendar).max
    if (day < 1 || day > widest) return issue('date-invalid-day', { min: 1, max: widest })
  }
  if (texts.year !== '' && texts.year.length !== LENGTH.year) {
    const now = dateToSegments(env.today, calendar)
    return issue('date-short-year', { example: dateDigits((now.ok && now.value.year) || range.firstYear, env) })
  }
  if (year !== null && (year < range.firstYear || year > range.lastYear)) return issue('date-out-of-range', { min: dateDigits(range.firstYear, env), max: dateDigits(range.lastYear, env) })
  if (day !== null && month !== null) {
    const longest = dateSegmentLimits('day', { year, month }, calendar).max
    if (day > longest) {
      const name = monthName(month, calendar, env.locale)
      return issue('date-day-out-of-month', { day, month: year === null ? name : `${name} ${dateDigits(year, env)}`, max: longest })
    }
  }
  if (day === null || month === null || year === null) return day === null && month === null && year === null ? null : issue('date-incomplete')
  const iso = dateOf(texts, calendar)
  if (iso === null) return issue('invalid-date')
  const limit = (date: string) => formatDate(date, { locale: env.locale, numerals: env.numerals, isolate: false, calendar: dateToSegments(date, calendar).ok ? calendar : 'gregory' })
  if (isIsoDate(min) && iso < min) return issue('date-before-min', { min: limit(min) })
  if (isIsoDate(max) && iso > max) return issue('date-after-max', { max: limit(max) })
  if (isDateUnavailable?.(iso)) return issue('date-unavailable')
  return null
}

export interface DateFieldSegment {
  segment: DateSegment
  label: string
  placeholder: string
  /** What the part shows, in the display digits; empty string when empty. */
  text: string
}

export function useDateField(options: UseDateFieldOptions = {}) {
  const env = useDateEnvironment(options)
  const auto = useId().replace(/:/g, '')
  const ids = fieldIds(options.id ?? `hz-${auto}`)
  const { disabled = false, readOnly = false, required = false, invalid = false, hasDescription = false, error } = options
  const labels: DateFieldLabels = { ...pickLabels(env.locale, DATE_FIELD_LABELS), ...options.labels }
  const order = dateSegmentOrder(env.locale)

  const [calendar, setCalendar] = useControllableState<CalendarId>(options.calendar, options.defaultCalendar ?? env.calendar, options.onCalendarChange && ((next) => options.onCalendarChange?.(next)))
  const [raw, setValue] = useControllableState<string | null, DateFieldChangeDetails>(options.value, options.defaultValue ?? null, options.onValueChange)
  const value = raw === null || isIsoDate(raw) ? raw : null
  if (value !== raw) warnOnce(`[hz] DateField: ${JSON.stringify(raw)} is not a date in the form YYYY-MM-DD, so the field is shown empty. Pass a real Gregorian date such as "2026-12-23", or null. | القيمة ليست تاريخًا بالصيغة YYYY-MM-DD، فيظهر الحقل فارغًا.`)

  for (const name of ['min', 'max'] as const) {
    const limit = options[name]
    if (limit !== null && limit !== undefined && !isIsoDate(limit)) warnOnce(`[hz] DateField: ${name}=${JSON.stringify(limit)} is not a date in the form YYYY-MM-DD, so it is ignored. Pass a real Gregorian date such as "2026-12-23". | الحد ${name} ليس تاريخًا بالصيغة YYYY-MM-DD، فلا يُطبَّق.`)
  }

  const stated = (): FieldState => {
    const texts = textsOf(value, calendar)
    return { texts, drafting: null, left: false, badPaste: false, knownYear: texts.year, doubt: null, value, calendar }
  }
  const [stored, setStored] = useState<FieldState>(stated)
  let state = stored
  if (stored.value !== value || stored.calendar !== calendar) {
    // The app set a value (or refused ours), or the calendar changed: the parts are rewritten from the value.
    state = stated()
    setStored(state)
  }
  // Moving focus inside a handler fires the blur of the previous part before React renders, so handlers read the
  // state they just wrote from here and not from their closure.
  const latest = useRef(state)
  latest.current = state
  const write = (next: FieldState): void => {
    latest.current = next
    setStored(next)
  }

  const unclear = (texts: Texts): DateFieldIssue => dateFieldIssue('date-year-looks-hijri', { year: dateDigits(texts.year, env) }, { locale: env.locale, numerals: env.numerals })

  /** Takes a finished set of parts as the content of the field, and tells the app when the value changed. */
  const commit = (texts: Texts, source: DateFieldSource, left = latest.current.left, knownYear = latest.current.knownYear): void => {
    // The arrows count from a year that is already there: they raise no doubt, and settle none.
    const asked = calendar === 'gregory' && texts.year !== knownYear && (source !== 'step' || latest.current.doubt !== null)
    const doubt = asked ? hijriReading(texts) : null
    const next = doubt === null ? dateOf(texts, calendar) : null
    write({ texts, drafting: null, left, badPaste: false, knownYear, doubt, value: next, calendar })
    if (next !== raw) setValue(next, { source, calendar, issue: doubt === null ? judge(texts, calendar, env, options) : unclear(texts) })
  }

  const inputs = useRef<Partial<Record<DateSegment, HTMLInputElement | null>>>({})
  const refs = useMemo(() => {
    const keep = (segment: DateSegment) => (node: HTMLInputElement | null) => void (inputs.current[segment] = node)
    return { day: keep('day'), month: keep('month'), year: keep('year') }
  }, [])
  const neighbour = (segment: DateSegment, by: 1 | -1): HTMLInputElement | null => {
    const next = order[order.indexOf(segment) + by]
    return next === undefined ? null : (inputs.current[next] ?? null)
  }

  const type = (segment: DateSegment, input: HTMLInputElement): void => {
    const now = latest.current
    const typed = normalizeDigits(input.value).text
    const shown = now.texts[segment]
    const finished = now.drafting !== segment && shown !== ''
    let digits = typed.replace(/\D/g, '')
    const separator = /[/\-.\u060c,\s]/.test(typed)
    // «/» in a filled part, with the part still selected: the digits were replaced by the separator. Keep them.
    if (digits === '' && separator) digits = shown
    // A digit added to a finished part (no selection on some touch keyboards) starts the part again.
    else if (finished && digits.length > shown.length && digits.startsWith(shown)) digits = digits.slice(shown.length)
    // More digits than the part has (a year pasted into the day): reported, never cut to the ones that fit.
    if (digits.length > LENGTH[segment]) return write({ ...now, badPaste: true })
    // A stray letter, over the selected digits or after them, is not typing: keep the part and stay in it.
    if (!separator && /\D/.test(typed) && (digits === '' || digits === shown)) {
      queueMicrotask(() => document.activeElement === input && input.select())
      return
    }

    const texts = { ...now.texts, [segment]: digits }
    if (digits === '') return commit(texts, 'typing')
    const limit = segment === 'day' ? dateSegmentLimits('day', {}, calendar).max : 12
    const full = segment === 'year' ? digits.length === LENGTH.year : digits.length === LENGTH[segment] || Number(digits) * 10 > limit
    if (!full && !separator) return write({ ...now, texts, drafting: segment, left: false, badPaste: false })
    commit(finishText(texts, segment), 'typing', false)
    const wrong = segment !== 'year' && (Number(digits) < 1 || Number(digits) > limit)
    const next = wrong ? null : neighbour(segment, 1)
    if (next) next.focus()
    // Nowhere to go (or a number to fix): select, so the next digit starts the part again.
    else queueMicrotask(() => document.activeElement === input && input.select())
  }

  /** «5» becomes «05» once the part is finished; a short year stays as typed. */
  const finishText = (texts: Texts, segment: DateSegment): Texts => ({ ...texts, [segment]: segment === 'year' || texts[segment] === '' ? texts[segment] : pad(segment, Number(texts[segment])) })
  const finishDraft = (left: boolean): void => {
    const now = latest.current
    if (now.drafting !== null) commit(finishText(now.texts, now.drafting), 'typing', left)
    else if (now.left !== left && left) write({ ...now, left })
  }

  const step = (segment: DateSegment, move: number | 'min' | 'max'): void => {
    const { texts } = latest.current
    const known = numbersOf(texts)
    const { min, max } = dateSegmentLimits(segment, { year: texts.year.length === LENGTH.year ? known.year : null, month: known.month }, calendar)
    const current = known[segment]
    let next: number
    if (move === 'min') next = min
    else if (move === 'max') next = max
    else if (current === null || (segment === 'year' && texts.year.length !== LENGTH.year)) {
      // The first press shows today's part; there is nothing to count from yet.
      const today = dateToSegments(env.today, calendar)
      next = (today.ok && today.value[segment]) || min
    } else if (current > max || current < min) next = move < 0 ? max : min // «31» in a shorter month: its last day, or its first
    else if (segment === 'year') next = Math.min(max, Math.max(min, current + move))
    else next = ((((current - min + move) % (max - min + 1)) + (max - min + 1)) % (max - min + 1)) + min
    commit({ ...texts, [segment]: pad(segment, next) }, 'step', false)
  }

  const paste = (text: string): void => {
    let read = parseDateText(text, { locale: env.locale, calendar })
    // The text names its own calendar («هـ», AD): it is read in that one. The value is the same day either way.
    if (!read.ok && read.error.code === 'calendar-mismatch') read = parseDateText(text, { locale: env.locale })
    if (!read.ok || read.value === null) return write({ ...latest.current, badPaste: true })
    const texts = textsOf(read.value.iso, calendar)
    // A real date that this calendar cannot show: reported, never approximated.
    if (texts === EMPTY) return write({ ...latest.current, badPaste: true })
    commit(texts, 'paste', false, read.value.hints.includes('year-looks-hijri') ? undefined : texts.year)
  }

  // ---- what is wrong, if anything ----
  const say = { locale: env.locale, numerals: env.numerals }
  const isEmpty = state.texts.day === '' && state.texts.month === '' && state.texts.year === ''
  let issue: DateFieldIssue | null = null
  if (state.badPaste || value !== raw) issue = dateFieldIssue('invalid-date', {}, say)
  else if (isEmpty && value !== null) issue = dateFieldIssue('date-not-in-calendar', { date: formatDate(value, { ...say, isolate: false }) }, say)
  else if (state.doubt !== null && state.drafting === null) issue = unclear(state.texts)
  else if (state.drafting === null) {
    issue = judge(state.texts, calendar, env, options)
    if ((issue?.code === 'date-incomplete' || issue?.code === 'date-short-year') && !state.left) issue = null
  }
  const ownError = error !== undefined && error !== null && error !== false && error !== ''
  const hasError = ownError || issue !== null
  const { id: control, ...aria } = fieldControlAria({ ids, hasDescription, hasError, invalid })
  const lead = order[0] as DateSegment

  const segments: DateFieldSegment[] = order.map((segment) => ({
    segment,
    label: labels[segment],
    placeholder: labels[`${segment}Placeholder`],
    text: dateDigits(state.texts[segment], env),
  }))

  const spoken = (segment: DateSegment): string => {
    const text = state.texts[segment]
    if (text === '') return labels.empty
    const n = Number(text)
    if (segment === 'month' && state.drafting !== 'month' && n >= 1 && n <= 12) return `${dateDigits(n, env)} ${monthName(n, calendar, env.locale)}`
    return dateDigits(n, env)
  }

  const { doubt, texts: shown } = state
  const typedDate = doubt === null ? null : dateOf(shown, 'gregory')
  const question: DateFieldQuestion | null = doubt === null || typedDate === null || state.drafting !== null ? null : {
    text: unclear(shown).message,
    answers: ([['islamic-umalqura', doubt], ['gregory', typedDate]] as const).map(([meant, iso]) => ({ calendar: meant, date: iso, text: dualDate(iso, meant, env).primary ?? iso })),
    answer: (meant) => {
      if (disabled || readOnly) return
      const texts = meant === 'gregory' ? shown : textsOf(doubt, calendar)
      commit(texts, 'answer', false, texts.year)
      // The buttons go away with the question: the focus goes back to the last part, where the typing ended.
      inputs.current[order[order.length - 1] as DateSegment]?.focus()
    },
  }

  const focusFirst = useCallback(() => inputs.current[lead]?.focus(), [lead])

  return {
    /** Gregorian ISO, or `null`. */
    value,
    calendar,
    setCalendar: (next: CalendarId) => setCalendar(next, undefined),
    /** The three parts in the reading order of the locale. */
    segments,
    /** Why the content is not an acceptable date, or `null`. Not said while a part is still being typed. */
    issue: ownError ? null : issue,
    invalid: hasError || invalid,
    /** The two dates the typed year can mean, while it is not known which: show `text` and a button for each answer. */
    question,
    ids,
    labels,
    environment: env,
    /** The value in both calendars, or `null` while there is none. */
    dualDate: value === null ? null : dualDate(value, calendar, env),
    /** Focus the first part. */
    focus: focusFirst,

    /** For a <label>: a click on it focuses the first part. */
    getLabelProps: () => ({ id: ids.label, htmlFor: control }),
    /** For the element around the three inputs. */
    getGroupProps: () => ({
      role: 'group' as const,
      'aria-labelledby': ids.label,
      'aria-describedby': aria['aria-describedby'],
      onBlur: (event: FocusEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) finishDraft(true)
      },
    }),
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
    /** For a hidden input that submits the ISO date with a form. */
    getHiddenInputProps: (name: string) => ({ type: 'hidden' as const, name, value: value ?? '', disabled }),

    /** For one of the three inputs. Works on any <input>; nothing else is assumed about it. */
    getInputProps: (segment: DateSegment) => {
      const known = numbersOf(state.texts)
      const limits = dateSegmentLimits(segment, known, calendar)
      const first = segment === lead
      return {
        ref: refs[segment],
        id: first ? control : `${control}-${segment}`,
        type: 'text' as const,
        role: 'spinbutton' as const,
        inputMode: 'numeric' as const,
        autoComplete: 'off',
        autoCorrect: 'off',
        spellCheck: false,
        enterKeyHint: segment === order[order.length - 1] ? ('done' as const) : ('next' as const),
        'data-segment': segment,
        'aria-label': labels[segment],
        // The group already carries the description; repeating it on every part would be read three times.
        'aria-describedby': first ? aria['aria-describedby'] : undefined,
        'aria-invalid': aria['aria-invalid'],
        'aria-valuemin': limits.min,
        'aria-valuemax': limits.max,
        'aria-valuenow': known[segment] ?? undefined,
        'aria-valuetext': spoken(segment),
        value: dateDigits(state.texts[segment], env),
        placeholder: labels[`${segment}Placeholder`],
        required,
        disabled,
        readOnly,
        onChange: (event: ChangeEvent<HTMLInputElement>) => {
          if (!disabled && !readOnly) type(segment, event.currentTarget)
        },
        onFocus: (event: FocusEvent<HTMLInputElement>) => event.currentTarget.select(),
        onClick: (event: SyntheticEvent<HTMLInputElement>) => {
          if (latest.current.drafting !== segment) event.currentTarget.select()
        },
        onBlur: () => finishDraft(false),
        onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
          if (disabled || readOnly || event.defaultPrevented) return
          const text = event.clipboardData.getData('text')
          if (/^\s*\d{1,4}\s*$/.test(normalizeDigits(stripBidiControls(text).text).text)) return // one part, not a date
          event.preventDefault()
          paste(text)
        },
        onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
          if (event.defaultPrevented || event.nativeEvent.isComposing) return
          const key = keyInputFromEvent(event)
          const across = listKeyAction(key, { orientation: 'horizontal', dir: env.direction })
          const down = listKeyAction(key, { orientation: 'vertical', dir: env.direction })
          if (key.key === 'Enter') return finishDraft(false)
          if (key.key === 'Backspace' && state.texts[segment] === '' && !key.ctrl && !key.meta && !key.alt) {
            const previous = neighbour(segment, -1)
            if (previous === null) return
            event.preventDefault()
            return previous.focus()
          }
          if (key.shift || (across === null && down === null)) return
          event.preventDefault()
          if (key.key.startsWith('Arrow') && across !== null) return neighbour(segment, across === 'next' ? 1 : -1)?.focus()
          if (disabled || readOnly) return
          if (down === 'prev') step(segment, 1)
          else if (down === 'next') step(segment, -1)
          else if (down === 'pagePrev') step(segment, PAGE[segment])
          else if (down === 'pageNext') step(segment, -PAGE[segment])
          else step(segment, down === 'first' ? 'min' : 'max')
        },
      }
    },
  }
}

export interface DateFieldQuestion {
  text: string
  /** The Hijri reading, then the Gregorian one. `text` has the era written: «١ رمضان ١٤٤٧ هـ». */
  answers: readonly { calendar: CalendarId; date: string; text: string }[]
  answer: (calendar: CalendarId) => void
}

export type UseDateFieldReturn = ReturnType<typeof useDateField>
