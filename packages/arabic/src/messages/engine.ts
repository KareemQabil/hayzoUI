/**
 * The message engine: whole sentences with `{name}` placeholders, plural forms chosen by CLDR rules, numbers in
 * the reader's numerals, and every inserted value isolated so it cannot scramble the sentence (rule R-CNT-005).
 * No ICU MessageFormat parser, no runtime dependency, no locale data beyond ../plural and ../list.
 */
import { localizeNumbers, normalizeDigits, toDisplayDigits, type DisplayNumerals } from '../digits'
import { formatList, type ListType } from '../list'
import { isolateValue, keepDigitGroupsInOrder, splitIsolates, stripIsolates, type IsolatedSegment } from '../list/isolate'
import { languageOf } from '../list/locale'
import { counted, pluralCategories, selectOrdinal, selectPlural, type CountedNoun, type CountedOptions, type OrdinalForms, type PluralCategory, type PluralForms } from '../plural'
import { displayWritten, readWritten } from '../plural/written'
import { MessageError } from './errors'

export type MessageLocale = 'ar' | 'en'
/** A value for a placeholder: a number (written in the display numerals) or text (inserted exactly, isolated). */
export type MessageValue = string | number
export type MessageParams = Readonly<Record<string, MessageValue>>

export interface FormatOptions {
  /** `'ar'` (default) or `'en'`; region subtags such as `'ar-EG'` are accepted. */
  locale?: string
  /** Digits for numbers and for digits written in the message text. Default `'latn'`. */
  numerals?: DisplayNumerals
  /** Wrap inserted values in FSI…PDI. Default `true`. Pass `false` only for sinks that cannot take control characters. */
  isolate?: boolean
}

/** What a message function receives next to its params. Everything here already follows the locale and numerals. */
export interface MessageTools<L extends MessageLocale = MessageLocale> {
  readonly locale: L
  readonly numerals: DisplayNumerals
  /** A value ready to sit in the sentence: numbers in the display numerals, text untouched, both isolated. */
  v(value: MessageValue): string
  /** Digits of fixed text in the display numerals, nothing else changed and nothing isolated: `n('010')` → «٠١٠». */
  n(text: string | number): string
  /** The form for a count, by the CLDR rule of this locale. Every category the locale requires must be given. */
  plural<T>(count: number | string, forms: PluralForms<L, T>): T
  /** The form for an ordinal. */
  ordinal<T>(position: number | string, forms: OrdinalForms<L, T>): T
  /** An Arabic count with its noun («3 طلبات», «طلبان»), isolated as one value. */
  counted(count: number | string, noun: CountedNoun, options?: Pick<CountedOptions, 'oneTwo'>): string
  /** Values joined as a list in this locale («أ وب وج», "a, b, or c"), each one isolated. */
  list(items: readonly MessageValue[], type?: ListType): string
}

/** A message written once per plural category: `{ plural: 'count', one: '…', other: '{count} …' }`. */
export type PluralTemplate<L extends MessageLocale = MessageLocale> = { readonly plural: string } & PluralForms<L, string>
/** A message function. `params` is `any` here on purpose: each function declares its own params and `TemplateParams` reads them back. */
export type MessageFunction<L extends MessageLocale = MessageLocale> = (params: any, tools: MessageTools<L>) => string
/** A sentence with `{name}` placeholders, a set of plural forms, or a function for anything else. */
export type MessageTemplate<L extends MessageLocale = MessageLocale> = string | PluralTemplate<L> | MessageFunction<L>

export interface MessageEntry {
  readonly ar: MessageTemplate<'ar'>
  readonly en: MessageTemplate<'en'>
}
export type MessageDefinitions = Readonly<Record<string, MessageEntry>>

/** `text` is the sentence; `value` is something inserted into it (render it in `<bdi>`). */
export type MessagePart = IsolatedSegment

type PlaceholderNames<S extends string> = string extends S
  ? never
  : S extends `${string}{${infer Name}}${infer Rest}`
    ? (Name extends `${string}${' ' | '{'}${string}` ? never : Name) | PlaceholderNames<Rest>
    : never

/** The params a template needs, read from its placeholders, its plural key, or the first parameter of its function. */
export type TemplateParams<T> = T extends string
  ? { readonly [K in PlaceholderNames<T>]: MessageValue }
  : T extends (...args: infer A) => string
    ? A extends readonly [infer P, ...unknown[]]
      ? unknown extends P
        ? MessageParams
        : P
      : unknown
    : T extends { readonly plural: infer C extends string }
      ? { readonly [K in C]: number | string } & { readonly [K in Exclude<PlaceholderNames<Extract<T[keyof T], string>>, C>]: MessageValue }
      : unknown

/** The params of one message: what its Arabic and its English text need together. */
export type ParamsOf<M extends MessageDefinitions, C extends keyof M> = TemplateParams<M[C]['ar']> & TemplateParams<M[C]['en']>

type ArgsFor<P> = {} extends P ? [params?: P | null, options?: FormatOptions] : [params: P, options?: FormatOptions]
/**
 * Arguments after the code. A literal code gets its exact params; a code only known as `string` (from a server or
 * a form engine) gets loose params and is checked at run time; a literal that is not in the catalogue does not compile.
 */
export type FormatArgs<M extends MessageDefinitions, C extends string> = string extends C
  ? [params?: MessageParams | null, options?: FormatOptions]
  : C extends keyof M
    ? ArgsFor<ParamsOf<M, C>>
    : [unknownMessageCode: never]

type Merge<M, N> = { readonly [K in keyof M | keyof N]: K extends keyof N ? N[K] : K extends keyof M ? M[K] : never }

export interface MessageCatalog<M extends MessageDefinitions> {
  /** Every code in the catalogue, in definition order. */
  readonly codes: readonly (keyof M & string)[]
  /** Whether a code (for example one received from a server) has a message here. */
  has(code: unknown): code is keyof M & string
  /** The sentence for a code: `format('too-short', { min: 3 })`. Arabic, Latin digits and isolation by default. */
  format<C extends (keyof M & string) | (string & {})>(code: C, ...args: FormatArgs<M, C>): string
  /** The same sentence as parts, for renderers that isolate values with `<bdi>` instead of control characters. */
  parts<C extends (keyof M & string) | (string & {})>(code: C, ...args: FormatArgs<M, C>): MessagePart[]
  /** A new catalogue with more messages; a code that already exists is replaced. The original is not changed. */
  extend<const N extends MessageDefinitions>(more: N): MessageCatalog<Merge<M, N> & MessageDefinitions>
}

const PLACEHOLDER = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g
const LOCALES: readonly MessageLocale[] = ['ar', 'en']

function invalidDefinition(code: string, locale: string, what: string, fix: string, ar: string): MessageError {
  return new MessageError('invalid-definition', `Message ${JSON.stringify(code)} (${locale}): ${what}`, fix, `الرسالة ${JSON.stringify(code)} (${locale}): ${ar}`)
}

function checkText(code: string, locale: MessageLocale, text: unknown, where: string): void {
  if (typeof text !== 'string' || text === '') {
    throw invalidDefinition(code, locale, `${where} is not a non-empty string.`, 'Write the whole sentence as a string.', `${where} ليس نصًّا غير فارغ. تُكتب الجملة كاملة نصًّا.`)
  }
  if (text !== text.trim()) {
    throw invalidDefinition(
      code,
      locale,
      `${where} starts or ends with a space, which means it is a fragment meant to be joined to other text.`,
      'Write a whole sentence and put the variable parts in {placeholders}; fragments joined in code break Arabic word order and agreement.',
      `${where} يبدأ أو ينتهي بمسافة، أي أنه جزء جملة يُراد ضمه إلى نص آخر. تُكتب الجملة كاملة وتوضع الأجزاء المتغيرة في {مواضع}؛ ضم الأجزاء برمجيًّا يُفسد ترتيب الكلمات والمطابقة في العربية.`,
    )
  }
}

function checkDefinitions(definitions: MessageDefinitions): void {
  if (definitions === null || typeof definitions !== 'object') {
    throw new MessageError('invalid-definition', 'defineMessages() needs an object of messages.', 'Pass { code: { ar, en } }.', 'تحتاج defineMessages() إلى كائن رسائل بالشكل { code: { ar, en } }.')
  }
  for (const code of Object.keys(definitions)) {
    const entry = definitions[code] as Partial<MessageEntry> | null | undefined
    for (const locale of LOCALES) {
      const template: unknown = entry === null || typeof entry !== 'object' ? undefined : entry[locale]
      if (template === undefined || template === null) {
        throw invalidDefinition(code, locale, 'the text is missing.', `Every message needs both languages: { ar: '…', en: '…' }.`, `النص ناقص. كل رسالة تحتاج اللغتين: { ar: '…', en: '…' }.`)
      }
      if (typeof template === 'function') continue
      if (typeof template === 'string') {
        checkText(code, locale, template, 'the text')
        continue
      }
      if (typeof template !== 'object') {
        throw invalidDefinition(code, locale, 'the text is not a string, a plural object or a function.', `Use '…{name}…', { plural: 'count', one: '…', other: '…' } or (params, tools) => '…'.`, `النص ليس نصًّا ولا كائن صيغ جمع ولا دالة.`)
      }
      const plural = template as Partial<Record<PluralCategory | 'plural', unknown>>
      if (typeof plural.plural !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(plural.plural)) {
        throw invalidDefinition(code, locale, '`plural` must name the param that holds the count.', `Write plural: 'count' and pass { count: 3 } when formatting.`, `الخاصية plural يجب أن تسمّي المتغير الذي يحمل العدد، مثل plural: 'count'.`)
      }
      const required = pluralCategories(locale)
      const missing = required.filter((category) => plural[category] === undefined)
      if (missing.length > 0) {
        throw invalidDefinition(
          code,
          locale,
          `plural forms missing: ${missing.join(', ')} (${locale} needs ${required.join(', ')}).`,
          `Add ${missing.map((category) => `\`${category}\``).join(', ')}. Arabic needs all six forms because the counted noun changes with the number.`,
          `صيغ الجمع الناقصة: ${missing.join('، ')}. العربية تحتاج الصيغ الست لأن المعدود يتغير بتغير العدد.`,
        )
      }
      for (const category of required) checkText(code, locale, plural[category], `the \`${category}\` form`)
    }
  }
}

function resolveLocale(locale: unknown): MessageLocale {
  const language = languageOf(locale)
  if (language === 'ar' || language === 'en') return language
  throw new MessageError(
    'unsupported-locale',
    `Messages exist in Arabic and English; ${JSON.stringify(locale)} is neither.`,
    `Pass locale: 'ar' or locale: 'en' (region subtags such as 'ar-EG' are fine).`,
    `الرسائل متاحة بالعربية والإنجليزية، و${JSON.stringify(locale)} ليست إحداهما. المقبول: 'ar' أو 'en'، ويجوز إلحاق المنطقة مثل 'ar-EG'.`,
  )
}

function resolveNumerals(numerals: unknown): DisplayNumerals {
  if (numerals === 'latn' || numerals === 'arab') return numerals
  throw new MessageError(
    'invalid-option',
    `numerals: ${JSON.stringify(numerals)} is not a display numbering system.`,
    `Use numerals: 'latn' (0–9) or numerals: 'arab' (٠–٩).`,
    `الخيار numerals: ${JSON.stringify(numerals)} ليس نظام أرقام للعرض. المتاح: 'latn' ‏(0–9) أو 'arab' ‏(٠–٩).`,
  )
}

function invalidParam(what: string, value: unknown): MessageError {
  const shown = typeof value === 'number' ? String(value) : value === null ? 'null' : typeof value
  return new MessageError(
    'invalid-param',
    `${what} is ${shown}; a message value is a string or a finite number.`,
    'Format dates, amounts and other objects first, and pass the result as a string.',
    `${what} قيمته ${shown}، وقيمة الرسالة نص أو رقم محدود. تُنسَّق التواريخ والمبالغ وغيرها أولًا ثم تُمرَّر نصًّا.`,
  )
}

function showNumber(value: number | string, numerals: DisplayNumerals, what: string): string {
  const written = readWritten(value)
  if (written === null) throw invalidParam(what, value)
  return displayWritten(written, numerals)
}

function makeTools<L extends MessageLocale>(locale: L, numerals: DisplayNumerals): MessageTools<L> {
  const v = (value: MessageValue): string => {
    if (typeof value === 'number') return isolateValue(showNumber(value, numerals, 'A value'))
    if (typeof value === 'string') return isolateValue(keepDigitGroupsInOrder(value))
    throw invalidParam('A value', value)
  }
  return {
    locale,
    numerals,
    v,
    n: (text) => toDisplayDigits(normalizeDigits(String(text)).text, numerals),
    plural: (count, forms) => selectPlural(count, forms as PluralForms<string, never>, locale as string),
    ordinal: (position, forms) => selectOrdinal(position, forms as OrdinalForms<string, never>, locale as string),
    counted: (count, noun, options) => counted(count, noun, { numerals, oneTwo: options?.oneTwo }),
    list: (items, type = 'conjunction') =>
      formatList(
        items.map((item) => (typeof item === 'number' ? showNumber(item, numerals, 'A list item') : keepDigitGroupsInOrder(String(item)))),
        { locale, type },
      ),
  }
}

/**
 * Digits written in the sentence itself, in the display numerals. Arabic text uses `localizeNumbers` as it is:
 * a number right after a Latin word belongs to that word («React 18») and keeps its digits. In an English
 * sentence every word is Latin, so that rule would exempt every number; there each word is judged on its own
 * and only digits inside a word with letters («UTF-8», «16px») are left alone.
 */
function literal(text: string, tools: MessageTools): string {
  if (tools.locale === 'ar') return localizeNumbers(text, tools.numerals)
  return keepDigitGroupsInOrder(text)
    .split(/(\s+)/)
    .map((word) => localizeNumbers(word, tools.numerals))
    .join('')
}

function fill(code: string, template: string, params: Readonly<Record<string, unknown>>, tools: MessageTools, countName: string | null): string {
  let out = ''
  let last = 0
  for (const match of template.matchAll(PLACEHOLDER)) {
    const name = match[1] as string
    const at = match.index
    out += literal(template.slice(last, at), tools)
    last = at + match[0].length
    const value = params[name]
    if (value === undefined || value === null) {
      throw new MessageError(
        'missing-param',
        `Message ${JSON.stringify(code)} needs a value for {${name}} and got none.`,
        `Call format(${JSON.stringify(code)}, { ${name}: … }). An empty value is a different message, not an empty placeholder.`,
        `الرسالة ${JSON.stringify(code)} تحتاج قيمة للموضع {${name}} ولم تُمرَّر. الاستدعاء الصحيح: format(${JSON.stringify(code)}, { ${name}: … }). القيمة الفارغة تستحق رسالة أخرى، لا موضعًا فارغًا.`,
      )
    }
    if (typeof value !== 'string' && typeof value !== 'number') throw invalidParam(`{${name}} in ${JSON.stringify(code)}`, value)
    // The count of a plural message is always written as a number, even when it was passed as "1.0".
    out += name === countName ? isolateValue(showNumber(value, tools.numerals, `{${name}} in ${JSON.stringify(code)}`)) : tools.v(value)
  }
  return out + literal(template.slice(last), tools)
}

/**
 * Defines a catalogue: `defineMessages({ 'cart.empty': { ar: 'السلة فارغة.', en: 'Your cart is empty.' } })`.
 * Every message needs both languages. Definitions are checked here, once, so a missing plural form or a sentence
 * fragment fails when the module loads, not when a reader meets it.
 */
export function defineMessages<const M extends MessageDefinitions>(definitions: M): MessageCatalog<M> {
  checkDefinitions(definitions)
  const table = new Map<string, MessageEntry>(Object.entries(definitions))
  const codes = Object.freeze([...table.keys()]) as readonly (keyof M & string)[]

  const render = (code: string, params: Readonly<Record<string, unknown>> | null | undefined, options: FormatOptions | undefined): string => {
    const entry = typeof code === 'string' ? table.get(code) : undefined
    if (!entry) {
      throw new MessageError(
        'unknown-message',
        `There is no message with the code ${JSON.stringify(code)}.`,
        'Check the spelling against catalogue.codes, guard server codes with catalogue.has(code), or add the message with catalogue.extend({ … }).',
        `لا توجد رسالة بالرمز ${JSON.stringify(code)}. يُراجَع الرمز في catalogue.codes، وتُفحص رموز الخادم بـ catalogue.has(code)، أو تُضاف الرسالة بـ catalogue.extend({ … }).`,
      )
    }
    const locale = resolveLocale(options?.locale ?? 'ar')
    const tools = makeTools(locale, resolveNumerals(options?.numerals ?? 'latn'))
    const values = params ?? {}
    const template: MessageTemplate<'ar'> | MessageTemplate<'en'> = entry[locale]
    if (typeof template === 'function') {
      const text: unknown = template(values, tools as never)
      if (typeof text !== 'string') {
        throw invalidDefinition(code, locale, 'the message function did not return a string.', 'Return the whole sentence as a string.', 'دالة الرسالة لم تُرجع نصًّا. تُرجَع الجملة كاملة نصًّا.')
      }
      return text
    }
    if (typeof template === 'string') return fill(code, template, values, tools, null)
    const count = values[template.plural]
    // '' is no count (it was the plural module's `invalid-number` before); other text that is not a number still is.
    if ((typeof count !== 'number' && typeof count !== 'string') || count === '') {
      throw new MessageError(
        'missing-param',
        `Message ${JSON.stringify(code)} chooses its form by {${template.plural}} and got no number for it.`,
        `Call format(${JSON.stringify(code)}, { ${template.plural}: 3 }).`,
        `الرسالة ${JSON.stringify(code)} تختار صيغتها بحسب {${template.plural}} ولم يُمرَّر له رقم. الاستدعاء الصحيح: format(${JSON.stringify(code)}, { ${template.plural}: 3 }).`,
      )
    }
    return fill(code, selectPlural(count, template as PluralForms<string, string>, locale as string), values, tools, template.plural)
  }

  const catalogue: MessageCatalog<M> = {
    codes,
    has: (code): code is keyof M & string => typeof code === 'string' && table.has(code),
    format: (code: string, ...args: unknown[]) => {
      const [params, options] = args as [MessageParams | null | undefined, FormatOptions | undefined]
      const text = render(code, params, options)
      // Every isolate control goes, nested ones too (a list or a counted phrase passed as a value carries its own):
      // the option exists for sinks that cannot take these characters at all.
      return options?.isolate === false ? stripIsolates(text) : text
    },
    parts: (code: string, ...args: unknown[]) => {
      const [params, options] = args as [MessageParams | null | undefined, FormatOptions | undefined]
      return splitIsolates(render(code, params, options))
    },
    extend: (more) => defineMessages({ ...definitions, ...more }) as never,
  }
  return Object.freeze(catalogue)
}
