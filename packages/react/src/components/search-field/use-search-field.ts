/**
 * useSearchField — a search query in any `<input>`: clear, Escape, a debounced search and a spoken result count.
 *
 *   const search = useSearchField({ onSearch: run, resultCount: rows.length })
 *   <label {...search.getLabelProps()}>بحث</label>
 *   <input {...search.getInputProps()} />
 *   {search.canClear && <button {...search.getClearButtonProps()}>×</button>}
 *   <p {...search.getStatusProps()}>{search.status}</p>
 *
 * The query is handed over exactly as typed. Matching that forgives hamza, tashkeel and digit systems is
 * `@hayzo/arabic/search`, applied by whoever searches.
 */
import { useCallback, useEffect, useRef, useState, type ComponentPropsWithRef, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { counted, selectPlural } from '@hayzo/arabic/plural'
import { formatNumber } from '@hayzo/arabic/number'
import { pickLabels } from '../../internal/locale'
import { useControllableState } from '../../platform/controllable'
import { controlProps, isComposing, typedDirection, useFieldChrome, useFieldSettings, useFormReset, useMergedRef, type FieldChromeOptions, type FieldSettingsOptions } from '../../internal/field-kit'

export interface SearchFieldLabels {
  required: string
  /** Name of the clear button. */
  clear: string
  /** Status while `loading`. */
  searching: string
  /** Status for a number of results. */
  results: (count: number, numerals: DisplayNumerals) => string
}

const RESULTS_AR = { zero: 'لا نتائج', one: 'نتيجة واحدة', two: 'نتيجتان', few: 'نتائج', many: 'نتيجة', other: 'نتيجة' }

export const SEARCH_FIELD_LABELS: { readonly ar: SearchFieldLabels; readonly en: SearchFieldLabels } = {
  ar: { required: 'مطلوب', clear: 'مسح البحث', searching: 'جارٍ البحث', results: (count, numerals) => counted(count, RESULTS_AR, { numerals, isolate: false }) },
  en: { required: 'required', clear: 'Clear search', searching: 'Searching', results: (count, numerals) => (count === 0 ? 'No results' : `${formatNumber(count, { numerals })} ${selectPlural(count, { one: 'result', other: 'results' }, 'en')}`) },
}

/** Why the value changed or the search ran. */
export type SearchFieldReason = 'input' | 'clear' | 'escape' | 'submit' | 'reset'

/** The timer behind the debounce. Pass your own to test without waiting, or to share a scheduler. */
export interface SearchFieldScheduler {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

const BROWSER_SCHEDULER: SearchFieldScheduler = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
}

export interface UseSearchFieldOptions extends FieldChromeOptions, FieldSettingsOptions {
  /** The query, exactly as typed; null when empty. Controlled when it is not undefined. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null, details: { reason: SearchFieldReason }) => void
  /** The query once typing pauses for `searchDelay`; at once on Enter, clear and Escape. */
  onSearch?: (query: string | null, details: { reason: SearchFieldReason }) => void
  /** Milliseconds without typing before `onSearch`. Default 300. */
  searchDelay?: number
  scheduler?: SearchFieldScheduler
  /** How many results the current query has; null or undefined while unknown. Announced politely. */
  resultCount?: number | null
  /** A search is running: announced politely instead of the count. */
  loading?: boolean
  placeholder?: string
  labels?: Partial<SearchFieldLabels>
}

export interface UseSearchFieldResult {
  value: string | null
  /** There is a query and it may be cleared: render the clear button. */
  canClear: boolean
  /** What the status region says: the result count, «جارٍ البحث», or an empty string. It changes when typing pauses. */
  status: string
  errorMessage: ReactNode
  invalid: boolean
  clear: () => void
  getInputProps: (props?: ComponentPropsWithRef<'input'>) => ComponentPropsWithRef<'input'>
  getClearButtonProps: (props?: ComponentPropsWithRef<'button'>) => ComponentPropsWithRef<'button'>
  /** Keep the element mounted while the text is empty: a live region has to exist before it changes. */
  getStatusProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getNoticeProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
}

const orNull = (text: string | null | undefined) => (text === '' ? null : text)

export function useSearchField(options: UseSearchFieldOptions = {}): UseSearchFieldResult {
  const { value: valueProp, defaultValue, onValueChange, searchDelay = 300, scheduler = BROWSER_SCHEDULER, resultCount, loading = false } = options
  const settings = useFieldSettings(options)
  const text = { ...pickLabels<SearchFieldLabels>(settings.locale, SEARCH_FIELD_LABELS), ...options.labels }
  const initial = orNull(defaultValue) ?? null
  const [value, setValue] = useControllableState<string | null, { reason: SearchFieldReason }>(orNull(valueProp), initial, onValueChange)
  const chrome = useFieldChrome(options)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const refs = useMergedRef(inputRef)

  const onSearch = useRef(options.onSearch)
  onSearch.current = options.onSearch
  /** The last query handed to `onSearch`; a pause that lands on the same query is not a new search. */
  const [searched] = useState<{ query: string | null }>(() => ({ query: value }))
  const pending = useRef<(() => void) | null>(null)
  /** The query as it is now, for a timer set before it changed. */
  const latest = useRef(value)
  latest.current = value
  /** The last value this field gave out; any other came from outside. */
  const emitted = useRef(value)
  /** The status as it was when typing began: it is held until the pause, so it is not said again with every letter. */
  const [held, setHeld] = useState<string | null>(null)
  const cancel = useCallback(() => {
    pending.current?.()
    pending.current = null
  }, [])
  useEffect(() => cancel, [cancel])
  useEffect(() => {
    // Replaced from outside: whoever replaced it knows, and the query searched before may be asked for again.
    if (value !== emitted.current && pending.current === null) searched.query = value
    emitted.current = value
  }, [value, searched])

  const run = (query: string | null, reason: SearchFieldReason) => {
    cancel()
    setHeld(null)
    if (reason !== 'submit' && query === searched.query) return
    searched.query = query
    onSearch.current?.(query, { reason })
  }
  const change = (next: string | null, reason: SearchFieldReason) => {
    emitted.current = next
    latest.current = next
    setValue(next, { reason })
    cancel()
    if (reason !== 'input') return run(next, reason)
    setHeld(status)
    const handle = scheduler.setTimeout(() => run(latest.current, reason), searchDelay)
    pending.current = () => scheduler.clearTimeout(handle)
  }
  const status = held ?? (loading ? text.searching : resultCount === null || resultCount === undefined ? '' : text.results(resultCount, settings.numerals))
  const editable = !options.disabled && !options.readOnly
  const clear = (reason: SearchFieldReason = 'clear') => {
    change(null, reason)
    inputRef.current?.focus()
  }
  useFormReset(inputRef, () => change(initial, 'reset'))

  const direction = typedDirection(value ?? '')

  return {
    value,
    canClear: value !== null && editable,
    status,
    errorMessage: chrome.errorMessage,
    invalid: chrome.invalid,
    clear: () => clear(),
    getInputProps: (props) =>
      controlProps(props, {
        ...chrome.control,
        type: 'search',
        // The direction of what is typed, once it has a letter; until then the interface's own, placeholder included.
        dir: direction,
        'data-align': direction ? settings.align : undefined,
        value: value ?? '',
        onChange: (event: { currentTarget: HTMLInputElement }) => change(orNull(event.currentTarget.value) ?? null, 'input'),
        onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
          if (isComposing(event)) return
          if (event.key === 'Enter') run(value, 'submit')
          if (event.key !== 'Escape' || value === null || !editable) return
          // Handled here: a dialog or popover around the field must not close on the Escape that cleared it.
          event.preventDefault()
          event.stopPropagation()
          clear('escape')
        },
      }, refs, { autoComplete: 'off', enterKeyHint: 'search', placeholder: options.placeholder }),
    getClearButtonProps: (props) => {
      const { ref, ...rest } = props ?? {}
      return {
        type: 'button',
        'aria-label': text.clear,
        'aria-controls': chrome.ids.control,
        ...rest,
        ref,
        // The press must not take focus from the input: on a phone that closes the keyboard.
        onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
          rest.onPointerDown?.(event)
          event.preventDefault()
        },
        onClick: (event) => {
          rest.onClick?.(event)
          if (!event.defaultPrevented && editable) clear()
        },
      }
    },
    getStatusProps: (props) => ({ ...props, role: 'status', 'aria-live': 'polite', 'aria-atomic': true }),
    getLabelProps: chrome.getLabelProps,
    getDescriptionProps: chrome.getDescriptionProps,
    getErrorProps: chrome.getErrorProps,
    getNoticeProps: chrome.getNoticeProps,
  }
}
