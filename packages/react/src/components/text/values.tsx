/**
 * Values as text: Num, AmountText, DateText, Counted. Each takes the canonical value and writes it the way the scope
 * shows values. The value never changes, and each is one isolated unit that cannot reorder with the sentence around it.
 *
 *   <Num value="1250.5" />                                 1,250.5  ·  ١ ٢٥٠٫٥
 *   <AmountText value={{ minor: 150050, currency: 'EGP' }} />   1,500.50 ج.م
 *   <DateText value="2026-12-23" />                        23 ديسمبر 2026  ·  ١٤ رجب ١٤٤٨ هـ
 *   <Counted count={3} noun={order} />                     3 طلبات
 *
 * `null` and `undefined` are "no value" and draw nothing, or `fallback`. A value that cannot be formatted is shown as
 * it came and reported once in the console with the engine's own explanation: one bad row must not blank a page.
 */
import type { ReactNode, Ref } from 'react'
import { DATE_LOCALES, formatDateParts, type CalendarId, type DateLocale, type DateStyle } from '@hayzo/arabic/date'
import { MONEY_LOCALES, formatMoney, type FormatMoneyOptions, type Money, type MoneyLocale } from '@hayzo/arabic/money'
import { NUMBER_NUMERALS, formatNumber, type DecimalInput, type FormatNumberOptions, type NumberNumerals } from '@hayzo/arabic/number'
import { counted, selectPlural, type CountedNoun } from '@hayzo/arabic/plural'
import { displayNumerals, isArabicLocale } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/text/text.css'

interface ValueOwnProps {
  /** Shown when there is no value. Default: nothing. */
  fallback?: ReactNode
}

type Written = { ok: true; content: ReactNode; dir: 'rtl' | 'ltr' } | { ok: false; content: string; dir: 'ltr' }

const reported = new Set<string>()
function attempt(component: string, value: unknown, write: () => { content: ReactNode; dir: 'rtl' | 'ltr' }): Written {
  try {
    return { ok: true, ...write() }
  } catch (error) {
    const message = `[hz] ${component} cannot format this value and shows it as it is. ${error instanceof Error ? error.message : String(error)}`
    if (!reported.has(message)) {
      reported.add(message)
      console.error(message)
    }
    return { ok: false, content: typeof value === 'object' ? JSON.stringify(value, (_, v: unknown) => (typeof v === 'bigint' ? String(v) : v)) : String(value), dir: 'ltr' }
  }
}

/** The isolates a formatter writes for plain text, as elements: the same picture, and nothing invisible is copied. */
function isolatesAsElements(text: string): ReactNode {
  const parts = text.split(/\u2066([^\u2069]*)\u2069/)
  return parts.length === 1 ? text : parts.map((part, i) => (i % 2 === 1 ? <bdi key={i} dir="ltr">{part}</bdi> : part))
}

function useNumerals(stated: NumberNumerals | undefined): NumberNumerals {
  const { numberingSystem } = useExperience()
  return stated ?? ((NUMBER_NUMERALS as readonly string[]).includes(numberingSystem) ? (numberingSystem as NumberNumerals) : 'latn')
}

// ---------------------------------------------------------------------------------------------------------------- Num

type NumFormat = Pick<FormatNumberOptions, 'grouping' | 'minFractionDigits' | 'percent' | 'signDisplay'>
interface NumOwnProps extends ValueOwnProps, NumFormat {
  /** An exact decimal: a string ("1250.50"), a number, a bigint or a Decimal. Digits are never rounded unless asked. */
  value: DecimalInput | null | undefined
  /** Needs `rounding`: the library does not choose a rounding mode for you. */
  maxFractionDigits?: number
  rounding?: FormatNumberOptions['rounding']
  /** Default: the scope's numerals. */
  numerals?: NumberNumerals
  ref?: Ref<HTMLElement>
}
export type NumProps = NumOwnProps & RootDomProps<'bdi', NumOwnProps>

export function Num({ value, fallback, grouping, minFractionDigits, maxFractionDigits, rounding, percent, signDisplay, numerals, ref, ...rest }: NumProps) {
  const { locale } = useExperience()
  const system = useNumerals(numerals)
  // The side of the sign, as the money module writes it: right of ٣, where Arabic reads it first; left of 3.
  const dir = system === 'arab' && isArabicLocale(locale) ? 'rtl' : 'ltr'
  if (value === null || value === undefined) return <>{fallback}</>
  const options = { numerals: system, grouping, minFractionDigits, maxFractionDigits, rounding, percent, signDisplay } as FormatNumberOptions
  const text = attempt('Num', value, () => ({ content: formatNumber(value, options), dir }))
  return (
    <bdi {...rest} ref={ref} dir={text.dir} data-hz="num" data-invalid={text.ok ? undefined : ''}>
      {text.content}
    </bdi>
  )
}

// --------------------------------------------------------------------------------------------------------- AmountText

interface AmountTextOwnProps extends ValueOwnProps, Pick<FormatMoneyOptions, 'accounting' | 'grouping' | 'signDisplay' | 'symbolStyle'> {
  /** Integer minor units and an ISO 4217 code: `{ minor: 150050, currency: 'EGP' }` is 1,500.50. */
  value: Money | null | undefined
  /** `symbol` (default) «ج.م», `code` EGP, `name` «جنيه مصري» in its counted form, or `none` under a column heading. */
  currencyDisplay?: FormatMoneyOptions['symbol']
  /** Default: the scope's numerals. */
  numerals?: FormatMoneyOptions['numerals']
  ref?: Ref<HTMLElement>
}
export type AmountTextProps = AmountTextOwnProps & RootDomProps<'bdi', AmountTextOwnProps>

export function AmountText({ value, fallback, currencyDisplay = 'symbol', accounting, grouping, signDisplay, symbolStyle, numerals, ref, ...rest }: AmountTextProps) {
  const context = useExperience()
  if (value === null || value === undefined) return <>{fallback}</>
  const locale: MoneyLocale = (MONEY_LOCALES as readonly string[]).includes(context.locale) ? (context.locale as MoneyLocale) : isArabicLocale(context.locale) ? 'ar-EG' : 'en-US'
  const text = attempt('AmountText', value, () => ({
    content: isolatesAsElements(formatMoney(value, { locale, numerals: numerals ?? displayNumerals(context), symbol: currencyDisplay, symbolStyle, accounting, grouping, signDisplay })),
    dir: isArabicLocale(locale) ? 'rtl' : 'ltr',
  }))
  return (
    <bdi {...rest} ref={ref} dir={text.dir} data-hz="amount-text" data-invalid={text.ok ? undefined : ''}>
      {text.content}
    </bdi>
  )
}

// ----------------------------------------------------------------------------------------------------------- DateText

interface DateTextOwnProps extends ValueOwnProps {
  /** A calendar day, `YYYY-MM-DD` (Gregorian, whatever calendar is shown). Not a timestamp. */
  value: string | null | undefined
  /** `long` (default) «23 ديسمبر 2026», `full` with the weekday, `medium` and `short` in digits. */
  format?: DateStyle
  /** Default: the scope's calendar. */
  calendar?: CalendarId
  /** Adds the same day in the other calendar between brackets. */
  showOtherCalendar?: boolean
  /** Default: the scope's numerals. */
  numerals?: NumberNumerals
  ref?: Ref<HTMLTimeElement>
}
export type DateTextProps = DateTextOwnProps & RootDomProps<'time', DateTextOwnProps>

export function DateText({ value, fallback, format = 'long', calendar, showOtherCalendar = false, numerals, ref, ...rest }: DateTextProps) {
  const context = useExperience()
  const system = useNumerals(numerals)
  if (value === null || value === undefined) return <>{fallback}</>
  const locale: DateLocale = (DATE_LOCALES as readonly string[]).includes(context.locale) ? (context.locale as DateLocale) : isArabicLocale(context.locale) ? 'ar-EG' : 'en-US'
  const chosen = calendar ?? (context.calendar === 'islamic-umalqura' ? 'islamic-umalqura' : 'gregory')

  /** Null when the calendar has no data for the day (Umm al-Qura covers 1300–1600 AH). Any other error is thrown. */
  const write = (id: CalendarId, style: DateStyle): string | null => {
    const parts = formatDateParts(value, { calendar: id, locale, numerals: system, style })
    if (parts.ok) return parts.value.map((part) => part.value).join('')
    if (parts.error.code === 'out-of-range' && id !== 'gregory') return null
    throw new Error(`${parts.error.message.en} ${parts.error.fix.en}`)
  }
  const text = attempt('DateText', value, () => {
    const main = write(chosen, format)
    // Outside the Hijri table the Gregorian day is shown and named as such, never an approximation.
    const shown = main ?? `${write('gregory', format)} ${isArabicLocale(locale) ? 'م' : 'AD'}`
    const other = showOtherCalendar && main !== null ? write(chosen === 'gregory' ? 'islamic-umalqura' : 'gregory', format === 'full' ? 'long' : format) : null
    // The second date is isolated: two groups of Arabic-Indic digits with only « (» between them would swap places.
    return { content: other === null ? shown : <>{shown} (<bdi>{other}</bdi>)</>, dir: isArabicLocale(locale) ? 'rtl' : 'ltr' }
  })
  return (
    <time {...rest} ref={ref} dateTime={text.ok ? value : undefined} dir={text.dir} data-hz="date-text" data-invalid={text.ok ? undefined : ''}>
      {text.content}
    </time>
  )
}

// ------------------------------------------------------------------------------------------------------------ Counted

/** English needs two forms: `{ one: 'order', other: 'orders' }`. `zero` is a whole phrase, "No orders". */
export interface CountedEnglishNoun {
  one: string
  other: string
  zero?: string
}

interface CountedOwnProps extends ValueOwnProps {
  /** Zero or more. A decimal string keeps the digits that are visible: "2.50". */
  count: number | string | null | undefined
  /** The Arabic forms, or `{ ar, en }` in a product with both languages. Nothing is derived: plurals are written by people. */
  noun: CountedNoun | { ar: CountedNoun; en: CountedEnglishNoun }
  /** `numeral` keeps the digit for one and two («2 طلب») in tables and badges. Default `words`: «طلبان». */
  oneTwo?: 'words' | 'numeral'
  /** Default: the scope's numerals. */
  numerals?: 'latn' | 'arab'
  ref?: Ref<HTMLElement>
}
export type CountedProps = CountedOwnProps & RootDomProps<'bdi', CountedOwnProps>

export function Counted({ count, noun, fallback, oneTwo = 'words', numerals, ref, ...rest }: CountedProps) {
  const context = useExperience()
  if (count === null || count === undefined) return <>{fallback}</>
  const system = numerals ?? displayNumerals(context)
  const text = attempt('Counted', count, () => {
    const both = 'ar' in noun
    if (both && !isArabicLocale(context.locale)) {
      const { one, other, zero } = noun.en
      // The Arabic engine refuses these itself; both languages must agree on what a count is.
      if (/^\s*-/.test(String(count))) throw new Error('A count is zero or more. Pass the absolute value and say the direction in the sentence.')
      const content = zero !== undefined && Number(count) === 0 ? zero : `${formatNumber(count, { numerals: system })} ${selectPlural(count, { one, other }, 'en')}`
      return { content, dir: 'ltr' }
    }
    return { content: counted(count, both ? noun.ar : noun, { numerals: system, oneTwo, isolate: false }), dir: 'rtl' }
  })
  return (
    <bdi {...rest} ref={ref} dir={text.dir} data-hz="counted" data-invalid={text.ok ? undefined : ''}>
      {text.content}
    </bdi>
  )
}
