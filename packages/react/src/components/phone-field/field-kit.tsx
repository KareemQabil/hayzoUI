/**
 * Shared pieces of the contact-fields family (phone, IBAN, search, one-time code, text area). Internal: nothing here
 * is exported from the package. It lives in this folder because the family has no folder of its own; its natural
 * home is `src/internal/`.
 *
 *   useFieldSettings   locale, numerals, region and alignment from the scope, or from options when there is no scope
 *   useFieldChrome     ids, ARIA and the label / description / error / notice prop-getters
 *   useParsedText      the text of a field that parses and formats while typing, with the caret kept in place
 *   useCaret           puts the caret where the formatter says, after React has written the value
 *   FieldShell         the DOM every component of the family shares
 */
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type CompositionEvent, type ChangeEvent, type ComponentPropsWithRef, type HTMLAttributes, type ReactNode, type Ref, type RefCallback } from 'react'
import { localizeNumbers, type DisplayNumerals } from '@hayzo/arabic'
import { format } from '@hayzo/arabic/messages'
import { firstStrongDirection } from '@hayzo/arabic/text'
import { fieldControlAria, hasMessage, useFieldIds, type FieldIds } from '../../behavior/field'
import { displayNumerals, labelLanguage, type LabelLanguage } from '../../internal/locale'
import { mergeProps, mergeRefs } from '../../internal/props'
import { visuallyHiddenStyle } from '../../internal/visually-hidden'
import { useControllableState } from '../../platform/controllable'
import { useExperience, type ExperienceValue } from '../../platform/experience'

export type TextControl = HTMLInputElement | HTMLTextAreaElement

/** The library's own default experience (`<ExperienceScope>` with no props), for a hook used outside any scope. */
const DEFAULT_LOCALE = 'ar-EG'

/** The nearest experience, or null outside a scope: the hooks of this family also work on a bare `<input>`. */
export function useOptionalExperience(): ExperienceValue | null {
  try {
    // `useExperience` always calls exactly one hook (useContext) before it may throw, so the hook order is stable.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return useExperience()
  } catch {
    return null
  }
}

export interface FieldSettingsOptions {
  /** Language of the built-in strings. Default: the scope's locale, or `ar-EG` outside a scope. */
  locale?: string
  /** Digits of everything the field displays. Input accepts every system regardless. Default: the scope's; outside a scope `arab` for ar-EG and ar-SA, else `latn`. */
  numerals?: DisplayNumerals
}

export interface FieldSettings {
  locale: string
  language: LabelLanguage
  numerals: DisplayNumerals
  /** The scope's region, or undefined outside a scope. */
  region: string | undefined
  inScope: boolean
  /** Edge that content with its own direction aligns to, under the scope's mixed-script policy. */
  align: 'right' | 'left' | undefined
}

export function useFieldSettings({ locale, numerals }: FieldSettingsOptions): FieldSettings {
  const scope = useOptionalExperience()
  const resolved = locale ?? scope?.locale ?? DEFAULT_LOCALE
  return {
    locale: resolved,
    language: labelLanguage(resolved),
    numerals: numerals ?? (scope ? displayNumerals(scope) : /^ar[-_](eg|sa)$/i.test(resolved) ? 'arab' : 'latn'),
    region: scope?.region,
    inScope: scope !== null,
    align: scope?.mixedScriptAlignment === 'ui' ? (scope.direction === 'rtl' ? 'right' : 'left') : undefined,
  }
}

const warned = new Set<string>()
/** Development-time misuse: said once per message, with the fix in it. */
export function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  console.warn(message)
}

/**
 * `dir` for free text while it is typed: `auto` as soon as there is a letter, otherwise nothing, so an empty field, a
 * placeholder and a text of digits alone keep the direction of the interface (`dir="auto"` would call them LTR).
 */
export function typedDirection(text: string): 'auto' | undefined {
  return firstStrongDirection(text) === null ? undefined : 'auto'
}

const ISOLATED = /([\u2066-\u2068][^\u2069]*\u2069)/
/** A built-in sentence in the display numerals. `keepIsolated` leaves quoted codes (an IBAN prefix) as they are. */
export function displaySentence(text: string, numerals: DisplayNumerals, { keepIsolated = false } = {}): string {
  if (!keepIsolated) return localizeNumbers(text, numerals)
  return text.split(ISOLATED).map((part) => (ISOLATED.test(part) ? part : localizeNumbers(part, numerals))).join('')
}

// ---------------------------------------------------------------------------------------------------------------
// Ids, ARIA and the getters that do not depend on what the field holds
// ---------------------------------------------------------------------------------------------------------------

export interface FieldChromeOptions {
  /** Base id. The parts are `<id>-control`, `<id>-label`, `<id>-description`, `<id>-error`. Generated when absent. */
  id?: string
  /** Help text. Pass it here as well when you render it yourself, so the control refers to it. */
  description?: ReactNode
  /** Your own error message. It replaces the built-in one and makes the field invalid. */
  error?: ReactNode
  /** Invalid without a message of its own. `error` implies it. */
  invalid?: boolean
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
}

export interface FieldChrome {
  ids: FieldIds & { notice: string; affix: string }
  /** The error to show: the caller's `error`, else the built-in one, else null. */
  errorMessage: ReactNode
  invalid: boolean
  /** id, aria-describedby, aria-invalid, required, disabled, readOnly for the control. */
  control: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true; required?: true; disabled?: true; readOnly?: true }
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getNoticeProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
}

export function useFieldChrome(options: FieldChromeOptions, builtIn: { error?: string | null; notice?: string | null; /** Something shown inside the field that describes it (a country, a counter). */ affix?: boolean } = {}): FieldChrome {
  const base = useFieldIds(options.id)
  const root = base.control.replace(/-control$/, '')
  const ids = { ...base, notice: `${root}-notice`, affix: `${root}-affix` }
  const errorMessage = hasMessage(options.error) ? options.error : (builtIn.error ?? null)
  const hasError = hasMessage(errorMessage)
  const aria = fieldControlAria({ ids, hasDescription: false, hasError: false, invalid: hasError || options.invalid === true })
  // Reason first (error or notice), then what is shown inside the field, then the help text.
  const described = [hasError && ids.error, hasMessage(builtIn.notice) && ids.notice, builtIn.affix === true && ids.affix, hasMessage(options.description) && ids.description].filter(Boolean).join(' ')
  return {
    ids,
    errorMessage,
    invalid: hasError || options.invalid === true,
    control: {
      ...aria,
      'aria-describedby': described || undefined,
      required: options.required ? true : undefined,
      disabled: options.disabled ? true : undefined,
      readOnly: options.readOnly ? true : undefined,
    },
    getLabelProps: (props) => mergeProps(props as Record<string, unknown> | undefined, { id: ids.label, htmlFor: ids.control }),
    getDescriptionProps: (props) => mergeProps(props as Record<string, unknown> | undefined, { id: ids.description }),
    getErrorProps: (props) => mergeProps(props as Record<string, unknown> | undefined, { id: ids.error }),
    getNoticeProps: (props) => mergeProps(props as Record<string, unknown> | undefined, { id: ids.notice }),
  }
}

/**
 * Caller's props under the field's own: handlers composed (caller first), `aria-describedby` appended, refs merged.
 * `defaults` are the values a caller may replace (`autoComplete`, `placeholder`, …).
 */
export function controlProps<T>(theirs: object | undefined, ours: object, refs: MergedRef, defaults: object = {}): T {
  const caller = { ...defaults, ...theirs } as Record<string, unknown>
  const own = ours as Record<string, unknown>
  const merged: Record<string, unknown> = mergeProps(caller, own)
  const described = [own['aria-describedby'], caller['aria-describedby']].filter(Boolean).join(' ')
  if (described) merged['aria-describedby'] = described
  merged.ref = refs(caller.ref as Ref<unknown> | undefined)
  return merged as T
}

export type MergedRef = (theirs: Ref<unknown> | undefined) => RefCallback<unknown>

/** The hook's own ref merged with whatever ref the caller gives the getter, with a stable identity while both are. */
export function useMergedRef<T>(own: Ref<T>): MergedRef {
  const cache = useRef<{ theirs: Ref<unknown> | undefined; merged: RefCallback<unknown> } | null>(null)
  return (theirs) => {
    if (cache.current === null || cache.current.theirs !== theirs) cache.current = { theirs, merged: mergeRefs(own as Ref<unknown>, theirs) }
    return cache.current.merged
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Caret, form reset, native validity
// ---------------------------------------------------------------------------------------------------------------

/** `place(element, caret)` moves the caret after the next commit, when React has written the new text. */
export function useCaret(): (element: TextControl, caret: number) => void {
  const pending = useRef<{ element: TextControl; caret: number } | null>(null)
  // Always a render: when the formatted text is the text that was already shown (a typed space that is dropped),
  // no state changes, and React would restore the value with the caret at the end.
  const [, bump] = useReducer((n: number) => n + 1, 0)
  useLayoutEffect(() => {
    const target = pending.current
    if (!target) return
    pending.current = null
    if (target.element.ownerDocument.activeElement === target.element) target.element.setSelectionRange(target.caret, target.caret)
  })
  return useCallback((element, caret) => {
    pending.current = { element, caret }
    bump()
  }, [])
}

/** Runs `reset` when the form the control belongs to is reset. */
export function useFormReset(control: { readonly current: TextControl | null }, reset: () => void): void {
  const latest = useRef(reset)
  latest.current = reset
  useEffect(() => {
    const doc = control.current?.ownerDocument
    if (!doc) return
    const onReset = (event: Event) => {
      if (!event.defaultPrevented && control.current?.form && event.target === control.current.form) latest.current()
    }
    doc.addEventListener('reset', onReset)
    return () => doc.removeEventListener('reset', onReset)
  }, [control])
}

export const isComposing = (event: { nativeEvent: Event }): boolean => (event.nativeEvent as InputEvent).isComposing === true

// ---------------------------------------------------------------------------------------------------------------
// Fields that parse what is typed: phone and IBAN
// ---------------------------------------------------------------------------------------------------------------

/** What `parsePhone` and `validateIban` have in common. */
export interface ParsedText {
  status: 'empty' | 'valid' | 'invalid' | 'unsupported'
  error: { message: { ar: string; en: string }; fix: { ar: string; en: string } } | null
}

export type FieldValidation = 'blur' | 'change' | 'none'

export interface ParsedTextOptions<R extends ParsedText> {
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null, details: R) => void
  onStatusChange?: (status: R['status'], details: R) => void
  /**
   * When the built-in message appears. `blur` (default): when the person leaves the field; it goes away as soon as
   * the text is right. `change`: from the first character. `none`: never (your form library shows errors).
   */
  validateOn?: FieldValidation
  required?: boolean
}

/** The language side of a field; pure functions from `@hayzo/arabic`. */
export interface ParsedTextEngine<R extends ParsedText> {
  parse: (text: string) => R
  /** The canonical value of a result, null unless it is valid. */
  valueOf: (result: R) => string | null
  format: (text: string, caret: number) => { text: string; caret: number }
  /** How a stored value is shown when nobody is typing. */
  display: (value: string) => string
  /** Characters the person typed, as opposed to the separators the formatter placed. */
  typed: (text: string) => string
}

export interface ParsedTextState<R extends ParsedText> {
  text: string
  value: string | null
  result: R
  /** The person has left the field (or `validateOn` is `change`) and the text was not acceptable then. */
  reveal: boolean
  controlRef: { current: HTMLInputElement | null }
  input: {
    value: string
    onChange: (event: ChangeEvent<HTMLInputElement>) => void
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void
    onBlur: () => void
  }
}

/**
 * The text a person types is a draft and is never corrected: only separators move. The draft is dropped on blur when
 * it is a valid value (the stored value is shown instead, in the display numerals) and when the value changes from
 * outside.
 */
export function useParsedText<R extends ParsedText>(options: ParsedTextOptions<R>, engine: ParsedTextEngine<R>): ParsedTextState<R> {
  const { value: valueProp, defaultValue = null, onValueChange, onStatusChange, validateOn = 'blur', required = false } = options
  const [value, setValue] = useControllableState<string | null, R>(valueProp === '' ? null : valueProp, defaultValue === '' ? null : defaultValue, onValueChange)
  const [draft, setDraft] = useState<string | null>(null)
  const [seen, setSeen] = useState(value)
  const [reveal, setReveal] = useState(false)
  const place = useCaret()
  const controlRef = useRef<HTMLInputElement | null>(null)

  let shownDraft = draft
  if (value !== seen) {
    setSeen(value)
    if (draft !== null && engine.valueOf(engine.parse(draft)) !== value) {
      shownDraft = null
      setDraft(null)
    }
  }
  const text = shownDraft ?? (value === null ? '' : engine.display(value))
  const result = engine.parse(text)

  const status = useRef(result.status)
  const notify = useRef(onStatusChange)
  notify.current = onStatusChange
  const latestResult = useRef(result)
  latestResult.current = result
  useEffect(() => {
    if (status.current === result.status) return
    status.current = result.status
    notify.current?.(result.status, latestResult.current)
  }, [result.status])

  useFormReset(controlRef, () => {
    setDraft(null)
    setReveal(false)
    const initial = defaultValue === '' ? null : defaultValue
    setValue(initial, engine.parse(initial === null ? '' : engine.display(initial)))
  })

  const accept = (next: string, final: boolean) => {
    setDraft(next)
    const parsed = engine.parse(next)
    if (parsed.status === 'valid' || parsed.status === 'empty') setReveal(false)
    else if (validateOn === 'change') {
      if (final) setReveal(true)
    } else if (text === '') setReveal(false) // «required» was answered; what is typed now is judged on leaving
    setValue(engine.valueOf(parsed), parsed)
  }

  const apply = (element: HTMLInputElement, inputType: string | undefined) => {
    let next = element.value
    let caret = element.selectionStart ?? next.length
    // Backspace or Delete next to a separator only removed the separator, which the formatter puts back: the key
    // would do nothing, for ever in the case of Delete. The person meant the character on the other side of it.
    const separatorOnly = next.length < text.length && engine.typed(next) === engine.typed(text)
    if (separatorOnly && inputType === 'deleteContentBackward' && caret > 0) {
      next = next.slice(0, caret - 1) + next.slice(caret)
      caret -= 1
    } else if (separatorOnly && inputType === 'deleteContentForward') next = next.slice(0, caret) + next.slice(caret + 1)
    const formatted = engine.format(next, caret)
    accept(formatted.text, true)
    place(element, formatted.caret)
  }

  return {
    text,
    value,
    result,
    reveal: validateOn !== 'none' && reveal,
    controlRef,
    input: {
      value: text,
      onChange: (event) => {
        // Rewriting the text of a composition repeats letters or moves the caret on Android keyboards, which compose
        // Arabic too. The draft stays raw until the composition ends.
        if (isComposing(event)) accept(event.currentTarget.value, false)
        else apply(event.currentTarget, (event.nativeEvent as InputEvent).inputType)
      },
      onCompositionEnd: (event) => apply(event.currentTarget, undefined),
      onBlur: () => {
        const acceptable = result.status === 'valid' || result.status === 'empty'
        if (acceptable && draft !== null) {
          // The draft may have become valid without an edit (another `region`): store it before it is let go.
          setValue(engine.valueOf(result), result)
          setDraft(null)
        }
        // Only what is wrong now: a later edit of a right or untouched field is not judged while it is typed.
        setReveal(!acceptable || (result.status === 'empty' && required))
      },
    },
  }
}

/** The built-in error and the built-in notice of a parsed field, and native form validity that says the same thing. */
export function useParsedMessages<R extends ParsedText>(state: ParsedTextState<R>, { required, validateOn }: { required?: boolean; validateOn?: FieldValidation }, settings: FieldSettings, keepIsolated = false): { error: string | null; notice: string | null } {
  const { result, reveal, controlRef } = state
  const { language, numerals } = settings
  const sentence = result.error ? displaySentence(`${result.error.message[language]} ${result.error.fix[language]}`, numerals, { keepIsolated }) : null
  // An incomplete number must not be submitted as an empty value: the browser stops the form and says why.
  const validity = validateOn === 'none' || sentence === null ? '' : sentence
  useEffect(() => {
    controlRef.current?.setCustomValidity(validity)
  }, [validity, controlRef])
  if (!reveal) return { error: null, notice: null }
  if (result.status === 'empty') return { error: required ? format('required', undefined, { locale: language, numerals }) : null, notice: null }
  // Outside the supported regions is not the same as wrong: it is said, and the field is not marked invalid.
  return result.status === 'unsupported' ? { error: null, notice: sentence } : { error: sentence, notice: null }
}

// ---------------------------------------------------------------------------------------------------------------
// DOM shared by the components
// ---------------------------------------------------------------------------------------------------------------

/**
 * Splits what the caller passed beyond the declared props: `className`, `style`, `hidden` and `data-*` describe the
 * root; every other attribute (`maxLength`, `pattern`, `autoFocus`, `aria-*`, `onFocus`, …) belongs on the control.
 */
export function splitRest(rest: object): { root: Record<string, unknown>; control: Record<string, unknown> } {
  const root: Record<string, unknown> = {}
  const control: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rest)) (key === 'className' || key === 'style' || key === 'hidden' || key.startsWith('data-') ? root : control)[key] = value
  return { root, control }
}

export interface FieldShellProps {
  name: string
  id: string | undefined
  chrome: Pick<FieldChrome, 'invalid' | 'errorMessage' | 'getLabelProps' | 'getErrorProps' | 'getNoticeProps' | 'getDescriptionProps'>
  label: ReactNode
  /** The word shown beside a required label. */
  requiredLabel: string
  hideLabel?: boolean
  description: ReactNode
  notice?: ReactNode
  options: FieldChromeOptions
  root: Record<string, unknown>
  /** More `data-*` hooks for the root. */
  hooks?: Record<`data-${string}`, string | undefined>
  /** The control row. */
  children: ReactNode
  /** Between the control row and the messages. */
  footer?: ReactNode
}

export function FieldShell({ name, id, chrome, label, requiredLabel, hideLabel = false, description, notice, options, root, hooks, children, footer }: FieldShellProps) {
  return (
    <div
      {...root}
      id={id}
      data-hz={name}
      data-invalid={chrome.invalid ? '' : undefined}
      data-disabled={options.disabled ? '' : undefined}
      data-readonly={options.readOnly ? '' : undefined}
      {...hooks}
    >
      <label {...chrome.getLabelProps()} data-slot="label" style={hideLabel ? visuallyHiddenStyle : undefined}>
        {label}
        {options.required ? <span data-slot="required">({requiredLabel})</span> : null}
      </label>
      {children}
      {footer}
      {hasMessage(chrome.errorMessage) ? (
        <p {...chrome.getErrorProps()} data-slot="error">
          <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{chrome.errorMessage}</span>
        </p>
      ) : null}
      {hasMessage(notice) ? <p {...chrome.getNoticeProps()} data-slot="notice">{notice}</p> : null}
      {hasMessage(description) ? <p {...chrome.getDescriptionProps()} data-slot="description">{description}</p> : null}
    </div>
  )
}
