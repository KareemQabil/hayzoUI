/**
 * useTextArea — several lines of free text in any `<textarea>`: a limit and a counter that count letters as a reader
 * does, height that follows the text, direction that follows what is typed.
 *
 *   const note = useTextArea({ maxLength: 280, autoGrow: true })
 *   <label {...note.getLabelProps()}>ملاحظة</label>
 *   <textarea {...note.getTextAreaProps()} />
 *   <p {...note.getCounterProps()}>{note.counter}</p>
 */
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type ComponentPropsWithRef, type CompositionEvent, type HTMLAttributes, type ReactNode } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { defineMessages, format } from '@hayzo/arabic/messages'
import { graphemeLength } from '@hayzo/arabic/text'
import { labelLanguage, pickLabels } from '../../internal/locale'
import { useControllableState } from '../../platform/controllable'
import { controlProps, isComposing, typedDirection, useCaret, useFieldChrome, useFieldSettings, useFormReset, useMergedRef, type FieldChromeOptions, type FieldSettingsOptions, type FieldValidation } from '../phone-field/field-kit'
import { limitEdit } from './limit'

const COUNTER = defineMessages({
  remaining: {
    ar: { plural: 'count', zero: 'لم يبقَ أي حرف', one: 'بقي حرف واحد', two: 'بقي حرفان', few: 'بقيت {count} أحرف', many: 'بقي {count} حرفًا', other: 'بقي {count} حرف' },
    en: { plural: 'count', one: '{count} character left', other: '{count} characters left' },
  },
  over: {
    ar: { plural: 'count', zero: 'النص في حدود الطول المسموح', one: 'النص أطول من المسموح بحرف واحد', two: 'النص أطول من المسموح بحرفين', few: 'النص أطول من المسموح بعدد {count} أحرف', many: 'النص أطول من المسموح بعدد {count} حرفًا', other: 'النص أطول من المسموح بعدد {count} حرف' },
    en: { plural: 'count', one: '{count} character over the limit', other: '{count} characters over the limit' },
  },
  used: {
    ar: { plural: 'count', zero: 'لا أحرف', one: 'حرف واحد', two: 'حرفان', few: '{count} أحرف', many: '{count} حرفًا', other: '{count} حرف' },
    en: { plural: 'count', one: '{count} character', other: '{count} characters' },
  },
})

export interface TextAreaLabels {
  required: string
  /** The counter when there is a limit. `remaining` is negative when a value from outside is over it. */
  remaining: (remaining: number, numerals: DisplayNumerals) => string
  /** The counter without a limit. */
  used: (count: number, numerals: DisplayNumerals) => string
}

const wording = (language: 'ar' | 'en', required: string): TextAreaLabels => ({
  required,
  remaining: (remaining, numerals) => COUNTER.format(remaining < 0 ? 'over' : 'remaining', { count: Math.abs(remaining) }, { locale: language, numerals, isolate: false }),
  used: (count, numerals) => COUNTER.format('used', { count }, { locale: language, numerals, isolate: false }),
})
export const TEXT_AREA_LABELS: { readonly ar: TextAreaLabels; readonly en: TextAreaLabels } = { ar: wording('ar', 'مطلوب'), en: wording('en', 'required') }

export interface UseTextAreaOptions extends FieldChromeOptions, FieldSettingsOptions {
  /** The text, exactly as typed; null when empty. Controlled when it is not undefined. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  /** Longest text, in letters as a reader counts them (grapheme clusters). An insertion is shortened to fit, and that is said. */
  maxLength?: number
  /** Show the counter. Default: when there is a `maxLength`. */
  counter?: boolean
  /** Height follows the text, from `rows` up to `maxRows`. */
  autoGrow?: boolean
  /** Visible lines; with `autoGrow`, the fewest. Default 3. */
  rows?: number
  /** With `autoGrow`: the most lines before the text scrolls. Default: no limit. */
  maxRows?: number
  /** `auto` (default): each paragraph takes the direction of its own text. `inherit`: always the interface's. */
  contentDirection?: 'auto' | 'inherit' | 'ltr'
  /** When the built-in message (required, too long) appears. Default `blur`. */
  validateOn?: Exclude<FieldValidation, 'change'>
  placeholder?: string
  labels?: Partial<TextAreaLabels>
}

export interface UseTextAreaResult {
  value: string | null
  /** Letters in the text, as a reader counts them. */
  length: number
  /** Letters left; null without a `maxLength`, negative when a value from outside is over it. */
  remaining: number | null
  /** The counter's text, or null when there is no counter. */
  counter: string | null
  /** For a polite live region: speaks near the limit and when an insertion was shortened, not on every letter. */
  announcement: string
  errorMessage: ReactNode
  invalid: boolean
  getTextAreaProps: (props?: ComponentPropsWithRef<'textarea'>) => ComponentPropsWithRef<'textarea'>
  getCounterProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getAnnouncementProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getNoticeProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
}

/** Letters left at which the counter is spoken. Between them it stays silent. */
const SPOKEN_AT = [0, 5, 20]
const spokenStep = (remaining: number) => SPOKEN_AT.find((step) => remaining <= step) ?? null

const orNull = (text: string | null | undefined) => (text === '' ? null : text)

/** Sets the height to the text's, within `maxRows`. Reads layout, so it runs only when `autoGrow` is on. */
function fit(element: HTMLTextAreaElement, maxRows: number | undefined): void {
  const style = getComputedStyle(element)
  const px = (value: string) => parseFloat(value) || 0
  const borders = px(style.borderBlockStartWidth) + px(style.borderBlockEndWidth)
  const padding = px(style.paddingBlockStart) + px(style.paddingBlockEnd)
  // `auto` first: with a height set, scrollHeight never reports less than that height. `rows` then gives the minimum.
  element.style.blockSize = 'auto'
  // scrollHeight is the text plus the padding. The size to set includes the border, or neither, by `box-sizing`.
  const frame = style.boxSizing === 'border-box' ? borders : -padding
  const content = element.scrollHeight + frame
  // `line-height: normal`, the browser's default, has no length to read: the empty height is `rows` lines.
  const line = px(style.lineHeight) || (element.clientHeight - padding) / element.rows
  const most = maxRows === undefined || !(line > 0) ? Infinity : maxRows * line + padding + frame
  element.style.blockSize = `${Math.min(content, most)}px`
  element.style.overflowY = content > most ? 'auto' : 'hidden'
}

export function useTextArea(options: UseTextAreaOptions = {}): UseTextAreaResult {
  const { value: valueProp, defaultValue, onValueChange, maxLength, autoGrow = false, rows = 3, maxRows, contentDirection = 'auto', validateOn = 'blur' } = options
  const settings = useFieldSettings(options)
  const { numerals } = settings
  const labels = { ...pickLabels<TextAreaLabels>(settings.locale, TEXT_AREA_LABELS), ...options.labels }
  const initial = orNull(defaultValue) ?? null
  const [value, setValue] = useControllableState<string | null>(orNull(valueProp), initial, onValueChange ? (next) => onValueChange(next) : undefined)
  const text = value ?? ''
  const length = graphemeLength(text)
  const remaining = maxLength === undefined ? null : maxLength - length

  const [reveal, setReveal] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const areaRef = useRef<HTMLTextAreaElement | null>(null)
  const refs = useMergedRef(areaRef)
  const place = useCaret()
  /** The text before the composition in progress began: the limit is applied to the whole of it, at its end. */
  const beforeComposition = useRef<string | null>(null)

  const language = labelLanguage(settings.locale)
  const say = (code: 'required' | 'too-long') =>
    code === 'required' ? format('required', undefined, { locale: language, numerals }) : format('too-long', { max: maxLength ?? 0 }, { locale: language, numerals })
  const problem = options.required && value === null ? say('required') : remaining !== null && remaining < 0 ? say('too-long') : null
  const counter = (options.counter ?? maxLength !== undefined) ? (remaining === null ? labels.used(length, numerals) : labels.remaining(remaining, numerals)) : null
  const chrome = useFieldChrome(options, { error: reveal && validateOn === 'blur' ? problem : null, affix: counter !== null })

  useEffect(() => {
    // `required` is the browser's own check; the limit is ours, because its `maxlength` counts UTF-16 units.
    areaRef.current?.setCustomValidity(validateOn === 'blur' && remaining !== null && remaining < 0 ? say('too-long') : '')
  })
  useFormReset(areaRef, () => {
    setValue(initial, undefined)
    setReveal(false)
    setAnnouncement('')
  })

  /** The last text that came from an edit; any other came from outside and has nothing to say about an edit. */
  const committed = useRef(value)
  useEffect(() => {
    if (value === committed.current) return
    committed.current = value
    if (value === null || remaining === null || spokenStep(remaining) === null) setAnnouncement('')
  }, [value, remaining])

  useLayoutEffect(() => {
    if (autoGrow && areaRef.current) fit(areaRef.current, maxRows)
  }, [autoGrow, maxRows, rows, text])
  useEffect(() => {
    const element = areaRef.current
    if (!autoGrow || !element) return
    // A web font that arrives after the first paint has other letter widths and breaks the lines elsewhere.
    const fonts = element.ownerDocument.fonts as FontFaceSet | undefined
    const refit = () => fit(element, maxRows)
    fonts?.addEventListener?.('loadingdone', refit)
    // So does a new width. Only the width: the height is what `fit` itself changes.
    let width = element.clientWidth
    const observer = typeof ResizeObserver !== 'function' ? null : new ResizeObserver(() => {
      if (element.clientWidth === width) return
      width = element.clientWidth
      refit()
    })
    observer?.observe(element)
    return () => {
      fonts?.removeEventListener?.('loadingdone', refit)
      observer?.disconnect()
    }
  }, [autoGrow, maxRows])

  const commit = (next: string, cut: boolean) => {
    const left = maxLength === undefined ? null : maxLength - graphemeLength(next)
    if (cut) setAnnouncement(say('too-long'))
    else if (left !== null && remaining !== null) {
      const step = spokenStep(left)
      if (step === null) setAnnouncement('')
      else if (step !== spokenStep(remaining)) setAnnouncement(labels.remaining(left, numerals))
    }
    if (next !== '' && (left === null || left >= 0)) setReveal(false)
    committed.current = orNull(next) ?? null
    setValue(committed.current, undefined)
  }
  const apply = (element: HTMLTextAreaElement, before: string) => {
    if (maxLength === undefined) return commit(element.value, false)
    const edit = limitEdit(before, element.value, element.selectionStart, maxLength)
    commit(edit.text, edit.cut)
    if (edit.cut) place(element, edit.caret)
  }

  return {
    value,
    length,
    remaining,
    counter,
    announcement,
    errorMessage: chrome.errorMessage,
    invalid: chrome.invalid,
    getTextAreaProps: (props) => {
      const direction = contentDirection === 'inherit' ? undefined : contentDirection === 'ltr' ? 'ltr' : typedDirection(text)
      return controlProps(props, {
        ...chrome.control,
        // `dir="auto"` on a textarea also gives every paragraph its own direction (the platform's `plaintext`).
        dir: direction,
        'data-align': direction ? settings.align : undefined,
        rows,
        value: text,
        onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
          if (isComposing(event)) commit(event.currentTarget.value, false)
          else apply(event.currentTarget, text)
        },
        onCompositionStart: () => void (beforeComposition.current = text),
        onCompositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => {
          apply(event.currentTarget, beforeComposition.current ?? text)
          beforeComposition.current = null
        },
        onBlur: () => setReveal(problem !== null),
      }, refs, { placeholder: options.placeholder })
    },
    getCounterProps: (props) => ({ ...props, id: chrome.ids.affix }),
    getAnnouncementProps: (props) => ({ ...props, role: 'status', 'aria-live': 'polite', 'aria-atomic': true }),
    getLabelProps: chrome.getLabelProps,
    getDescriptionProps: chrome.getDescriptionProps,
    getErrorProps: chrome.getErrorProps,
    getNoticeProps: chrome.getNoticeProps,
  }
}
