/**
 * What a form says: the issue type validators return, the form's own message codes, and the one function that
 * turns an issue into a sentence in the reader's language and numerals.
 *
 * Lookup order for a code: the form's `messages`, then `formMessages`, then `builtinMessages` of @hayzo/arabic.
 */
import type { DisplayNumerals } from '@hayzo/arabic'
import { builtinMessages, defineMessages, type MessageDefinitions, type MessageParams } from '@hayzo/arabic/messages'

/**
 * Why a value is not accepted.
 *   - `'required'` — a message code
 *   - `{ code: 'too-short', params: { min: 3 } }` — a code whose sentence needs values
 *   - `{ message: '…' }` — a finished sentence, for text that arrives already written (a server, a schema library)
 */
export type FormIssue = string | { readonly code: string; readonly params?: MessageParams } | { readonly message: string }

/** Issues by field path (`'name'`, `'items.0.quantity'`). A path no field is registered for becomes a form-level issue. */
export type FormErrors = Readonly<Record<string, FormIssue | null | undefined>>

/** Anything with `has` and `format`: `builtinMessages.extend({ … })`, or a catalogue of your own. */
export interface FormMessageCatalog {
  has(code: unknown): boolean
  format(code: string, params?: MessageParams | null, options?: { locale?: string; numerals?: DisplayNumerals }): string
}
/** Plain definitions (`{ 'name.duplicate': { ar, en } }`) or a ready catalogue. Define them outside the component. */
export type FormMessages = MessageDefinitions | FormMessageCatalog

/** The form's own sentences. The wording has not been reviewed by a native editor. */
export const formMessages = defineMessages({
  'form.summary': {
    ar: {
      plural: 'count',
      zero: 'لا توجد حقول تحتاج إلى تصحيح.',
      one: 'حقل واحد يحتاج إلى تصحيح.',
      two: 'حقلان يحتاجان إلى تصحيح.',
      few: '{count} حقول تحتاج إلى تصحيح.',
      many: '{count} حقلًا تحتاج إلى تصحيح.',
      other: '{count} حقل تحتاج إلى تصحيح.',
    },
    en: { plural: 'count', one: '{count} field needs correction.', other: '{count} fields need correction.' },
  },
  'form.not-submitted': { ar: 'لم يكتمل الإرسال.', en: 'The form was not submitted.' },
  'form.submit-failed': {
    ar: 'حدث خطأ أثناء الإرسال. ما كُتب باقٍ في النموذج، ويمكن إعادة المحاولة.',
    en: 'Something went wrong while submitting. What you typed is still in the form, and you can try again.',
  },
  'form.invalid': {
    ar: 'القيمة المكتوبة غير مقبولة. يمكن مراجعتها وكتابتها من جديد.',
    en: 'This value is not accepted. Check it and enter it again.',
  },
  'form.unreadable': {
    ar: 'القيمة المكتوبة غير مكتملة أو غير واضحة. يمكن إكمالها أو مسحها.',
    en: 'This value is incomplete or unclear. Complete it or clear it.',
  },
  'form.check-failed': {
    ar: 'تعذّر التحقق من هذه القيمة. يمكن إعادة المحاولة بعد قليل.',
    en: 'This value could not be checked. Try again in a moment.',
  },
  'form.row': { ar: 'السطر {row}', en: 'row {row}' },
  'form.unsaved-title': { ar: 'توجد تغييرات لم تُحفظ', en: 'You have unsaved changes' },
  'form.unsaved-description': {
    ar: 'مغادرة الصفحة الآن تُفقد ما كُتب في النموذج.',
    en: 'Leaving this page now loses what you typed in the form.',
  },
})

export interface FormLanguage {
  /** `'ar'` or `'en'`. */
  locale: 'ar' | 'en'
  numerals: DisplayNumerals
  messages?: FormMessages | undefined
}

const catalogues = new WeakMap<object, FormMessageCatalog>()
function catalogueOf(messages: FormMessages): FormMessageCatalog {
  if (typeof (messages as FormMessageCatalog).format === 'function' && typeof (messages as FormMessageCatalog).has === 'function') return messages as FormMessageCatalog
  let made = catalogues.get(messages)
  if (!made) {
    made = defineMessages(messages as MessageDefinitions) as unknown as FormMessageCatalog
    catalogues.set(messages, made)
  }
  return made
}

/** A control that says it is invalid while the form knows no issue: text typed that never became a value. */
export const UNREADABLE = 'form.unreadable'

const warned = new Set<string>()
export function warnOnce(key: string, text: string): void {
  if (warned.has(key)) return
  warned.add(key)
  console.warn(`[hayzo form] ${text}`)
}

/** The sentence for a code, or null when no catalogue has it. */
export function formSentence(code: string, params: MessageParams | undefined, { locale, numerals, messages }: FormLanguage): string | null {
  const all = [...(messages ? [catalogueOf(messages)] : []), formMessages as unknown as FormMessageCatalog, builtinMessages as unknown as FormMessageCatalog]
  const found = all.find((catalogue) => catalogue.has(code))
  return found ? found.format(code, params, { locale, numerals }) : null
}

/**
 * The sentence for an issue. A developer mistake (an unknown code, a missing param) never breaks the page and never
 * shows a raw code to the person typing: it warns once in the console and shows a general sentence.
 */
export function describeFormIssue(issue: FormIssue, language: FormLanguage): string {
  if (typeof issue === 'object' && 'message' in issue) return issue.message
  const { code, params } = typeof issue === 'string' ? { code: issue, params: undefined } : issue
  // The field already shows its own reason; the summary repeats it word for word.
  if (code === UNREADABLE && typeof params?.text === 'string') return params.text
  try {
    const text = formSentence(code, params, language)
    if (text !== null) return text
    warnOnce(code, `There is no message for the code "${code}". Add it with <Form messages={{ '${code}': { ar: '…', en: '…' } }}>, or return { message: '…' } for a finished sentence.`)
  } catch (error) {
    warnOnce(code, `The message "${code}" could not be written: ${error instanceof Error ? error.message : String(error)}`)
  }
  return formSentence('form.invalid', undefined, language)!
}

/*
 * The store in @hayzo/headless keeps an error as one string, so an issue with params travels through it encoded.
 * A plain code stays itself, which keeps the store readable on its own.
 */
const MARK = '\u0000'
export function encodeIssue(issue: FormIssue): string {
  return typeof issue === 'string' ? issue : MARK + JSON.stringify(issue)
}
export function decodeIssue(text: string): FormIssue {
  if (text === 'VALIDATION_EXCEPTION') return 'form.check-failed'
  return text.startsWith(MARK) ? (JSON.parse(text.slice(1)) as FormIssue) : text
}
