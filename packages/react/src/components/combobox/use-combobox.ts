/**
 * useCombobox — the whole combobox as prop-getters for any `<input>` and any list markup.
 *
 *   const city = useCombobox({ options: ['القاهرة', 'الإسكندرية', 'أسوان'] })
 *   <input {...city.getInputProps()} />
 *
 * Behaviour is the engine in `@hayzo/headless/combobox` (one pure reducer); matching is `@hayzo/arabic` (through
 * ./options.ts). This file binds them to React: controlled props, DOM events, requests with a delay, ARIA and focus.
 * It needs no <ExperienceScope>: inside one it follows the scope, outside one it is Arabic with Latin digits.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentPropsWithRef, type CompositionEvent, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type Ref, type SyntheticEvent } from 'react'
import { localizeNumbers, type DisplayNumerals } from '@hayzo/arabic'
import { detectReorderedDigitGroups } from '@hayzo/arabic/bidi'
import { detectDirection } from '@hayzo/arabic/text'
import {
  COMBOBOX_CREATE_KEY,
  comboboxReducer,
  comboboxView,
  createComboboxState,
  isCurrentRequest,
  type ComboboxContext,
  type ComboboxEffect,
  type ComboboxEvent,
  type ComboboxState,
  type ComboboxStatus,
  type ComboboxValue,
} from '@hayzo/headless/combobox'
import { fieldControlAria, hasMessage, useFieldIds, type FieldIds } from '../../behavior/field'
import { displayNumerals, isArabicLocale } from '../../internal/locale'
import { mergeProps, mergeRefs } from '../../internal/props'
import { warnOnce } from '../../internal/warn-once'
import { useOptionalExperience } from '../../platform/experience'
import { comboboxLabels, type ComboboxLabels } from './labels'
import { comboboxTextParts, createOptionList, normalizeOptions, sameOptions, type ComboboxFilter, type ComboboxOption, type ComboboxOptionInput, type ComboboxOptionList, type ComboboxTextPart } from './options'

export type ComboboxChangeReason = 'enter' | 'press' | 'blur' | 'clear' | 'escape' | 'create'
export type ComboboxOpenChangeReason = 'input' | 'arrow' | 'toggle' | 'focus' | 'escape' | 'commit' | 'blur' | 'outside' | 'alt-arrow' | 'programmatic'
export type ComboboxTextReason = 'input' | 'commit' | 'revert' | 'clear'

export interface ComboboxChangeDetails {
  reason: ComboboxChangeReason
  /** The chosen option; null when the field was cleared or the value is free text. */
  option: ComboboxOption | null
  /** The text of the value; '' when cleared. */
  text: string
}

export interface UseComboboxOptions {
  /** Strings, or `{ value, label, description?, keywords?, group?, disabled? }`. */
  options?: readonly ComboboxOptionInput[]
  /**
   * Fetch the options for what was typed. Late answers are dropped and their `signal` is aborted. The answer is shown
   * as it comes (your server filters); matches are still highlighted.
   */
  loadOptions?: (query: string, request: { signal: AbortSignal }) => Promise<readonly ComboboxOptionInput[]>
  /** Milliseconds to wait after the last keystroke before calling `loadOptions`. Default 250. The first list never waits. */
  loadDelay?: number
  /** The option of the current value when it is not in `options` (yet), so its label can be shown. */
  selectedOption?: ComboboxOption | null

  /** Value of the chosen option (or the free text); null is empty and is a controlled value. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null, details: ComboboxChangeDetails) => void
  onInputValueChange?: (text: string, details: { reason: ComboboxTextReason }) => void
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: { reason: ComboboxOpenChangeReason }) => void

  /** Default `'arabic'`. Not used with `loadOptions`. */
  filter?: ComboboxFilter
  /** Text that matches no option may be the value. Default false. */
  allowCustomValue?: boolean
  /**
   * Adds a «create» row for text no option equals. Return the new option (or a promise of it) to select it; return
   * nothing if you add it and set `value` yourself.
   */
  onCreate?: (text: string) => ComboboxOption | void | Promise<ComboboxOption | void>
  /** The value may be emptied. Default true. */
  clearable?: boolean
  /** Text left in the field on blur: back to the value (`'revert'`) or taken (`'commit'`). Default: commit with `allowCustomValue`, else revert. */
  blurBehavior?: 'commit' | 'revert'
  /** Highlight the first match while typing, so Enter takes it. Default: true unless `allowCustomValue`. */
  autoHighlight?: boolean
  openOnFocus?: boolean

  disabled?: boolean
  readOnly?: boolean
  required?: boolean
  /** Invalid without a message of its own. `error` implies it. */
  invalid?: boolean
  error?: ReactNode
  description?: ReactNode
  /** Your own loading state, when you fetch outside `loadOptions`. */
  loading?: boolean
  /** Form field name; see `getHiddenInputProps`. */
  name?: string
  /** Base of the generated ids: `x` gives `x-control`, `x-label`, `x-listbox`… */
  id?: string
  labels?: Partial<ComboboxLabels>

  /** Default: the scope's, else `ar-EG`. */
  locale?: string
  /** Interface direction. Default: the scope's, else the locale's. */
  direction?: 'rtl' | 'ltr'
  /** Digits of descriptions and counts. Default: the scope's, else `latn`. Input accepts every system regardless. */
  numerals?: DisplayNumerals
}

export interface ComboboxGroupRow {
  kind: 'group'
  id: string
  label: string
}
export interface ComboboxOptionRow {
  kind: 'option'
  id: string
  value: string
  option: ComboboxOption
  group: string | null
  labelParts: readonly ComboboxTextPart[]
  /** The description in display numerals; null without one. */
  description: string | null
  descriptionParts: readonly ComboboxTextPart[]
  active: boolean
  selected: boolean
  disabled: boolean
}
export interface ComboboxCreateRow {
  kind: 'create'
  id: string
  /** What was typed. */
  text: string
  active: boolean
}
export type ComboboxRow = ComboboxGroupRow | ComboboxOptionRow | ComboboxCreateRow

export interface ComboboxIds extends FieldIds {
  listbox: string
  trigger: string
  clear: string
}

type InputProps = ComponentPropsWithRef<'input'>
type ButtonProps = ComponentPropsWithRef<'button'>
type ElementProps = ComponentPropsWithRef<'div'>

export interface UseComboboxResult {
  value: string | null
  /** The option of the value; null when empty or free text. */
  selectedOption: ComboboxOption | null
  inputValue: string
  open: boolean
  /** Visible rows in order: group headings, options, then the create row. */
  rows: readonly ComboboxRow[]
  /** `'ready'` when there are rows; otherwise why there are none. */
  status: ComboboxStatus
  /** What to show when `status` is not `'ready'`; null when it is. */
  statusMessage: string | null
  /** A request, a creation or your own `loading` is in progress. */
  loading: boolean
  /** The last request failed (older rows may still be shown). */
  loadError: boolean
  /** The clear button has something to do. */
  canClear: boolean
  invalid: boolean
  ids: ComboboxIds
  labels: ComboboxLabels
  direction: 'rtl' | 'ltr'
  /** `reason` is what `onOpenChange` reports for a close you handle yourself. Default `'programmatic'`. */
  setOpen: (open: boolean, reason?: 'escape' | 'outside') => void
  clear: () => void
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getInputProps: (props?: InputProps) => InputProps
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getTriggerProps: (props?: ButtonProps) => ButtonProps
  getClearProps: (props?: ButtonProps) => ButtonProps
  getListProps: (props?: ElementProps) => ElementProps
  getOptionProps: (row: ComboboxOptionRow | ComboboxCreateRow, props?: ElementProps) => ElementProps
  /** Props of a visually hidden element that announces result counts, loading and errors. */
  getStatusProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  /** `<input type="hidden">` carrying the value (not the visible text) under `name`. */
  getHiddenInputProps: () => InputProps
}

/** What names the list: the ids of the field's own label, or a text when the label cannot be pointed at. */
type ListName = { 'aria-labelledby': string } | { 'aria-label': string }

/**
 * The list has the name of the field, wherever the application took it from: a hook cannot know whether its label was
 * rendered with `getLabelProps`, and an id that is not on the page names nothing.
 */
function nameOfField(input: HTMLInputElement | null, labelId: string, fallback: string): ListName {
  const byId = (ids: string | null | undefined) => (ids && ids.split(/\s+/).some((id) => input?.ownerDocument.getElementById(id)) ? ids : null)
  const label = input?.labels?.[0]
  const ids = byId(input?.getAttribute('aria-labelledby')) ?? byId(labelId)
  if (ids !== null) return { 'aria-labelledby': ids }
  const text = input?.getAttribute('aria-label')?.trim()
  if (text) return { 'aria-label': text }
  if (label?.id) return { 'aria-labelledby': label.id }
  return { 'aria-label': label?.textContent?.trim() || fallback }
}

/** Part of the list is dropped, so it is an error and not advice. */
const reportOption = (message: string): void => warnOnce(message, { level: 'error' })

/** The last options that were really different, so inline arrays keep one identity. */
function useStableOptions(options: readonly ComboboxOptionInput[] | undefined): readonly ComboboxOptionInput[] | undefined {
  const [kept, setKept] = useState(options)
  if (kept === options || sameOptions(kept, options)) return kept
  setKept(options)
  return options
}

/** Results are announced once typing pauses: a polite region that changes on every key talks over the typing echo. */
const ANNOUNCE_DELAY = 500
const NONE: readonly ComboboxOptionInput[] = []
const publicValue = (value: ComboboxValue | null): string | null => (value === null ? null : (value.key ?? value.text))

/**
 * Direction of what is typed: its own when it has letters; left-to-right for a phone number or code whose digit
 * groups would be drawn in reverse order (or its «+» at the wrong end) on a right-to-left line; else the interface's.
 */
function contentDirection(text: string, direction: 'rtl' | 'ltr'): 'rtl' | 'ltr' | undefined {
  if (text === '') return undefined
  const own = detectDirection(text)
  if (own !== null || direction === 'ltr') return own ?? undefined
  return /^\s*\+/.test(text) || detectReorderedDigitGroups(text, 'rtl', { separators: 'any' }).length > 0 ? 'ltr' : undefined
}

/** The hook's own ref merged with the caller's, with one identity while both stay the same (so callback refs do not re-run). */
function useMergedOwn<T>(own: Ref<T>): (theirs: Ref<T> | undefined) => Ref<T> {
  const cache = useRef<{ theirs: Ref<T>; merged: Ref<T> } | null>(null)
  return (theirs) => {
    if (!theirs) return own
    if (cache.current?.theirs !== theirs) cache.current = { theirs, merged: mergeRefs<T>(theirs, own) }
    return cache.current!.merged
  }
}

/** `mergeProps` with the caller's type: their handlers first, our ids, roles, ARIA and state attributes last. */
const merge = <T extends object>(own: T | undefined, ours: object): T => mergeProps(own as Record<string, unknown> | undefined, ours as Record<string, unknown>) as unknown as T

const isThenable = <T>(answer: T | Promise<T>): answer is Promise<T> => typeof (answer as { then?: unknown } | undefined | null)?.then === 'function'

const keepFocus = (event: MouseEvent) => event.preventDefault()

export function useCombobox(props: UseComboboxOptions = {}): UseComboboxResult {
  const { loadOptions, loadDelay = 250, selectedOption, value, defaultValue = null, open, defaultOpen = false, filter = 'arabic', allowCustomValue = false, onCreate, clearable = true, blurBehavior, autoHighlight, openOnFocus = false, disabled = false, readOnly = false, required = false, invalid = false, error, description, loading: hostLoading = false, name, id } = props

  // --- Environment: explicit options, then the scope, then Arabic ---
  const scope = useOptionalExperience()
  const locale = props.locale ?? scope?.locale ?? 'ar-EG'
  const direction = props.direction ?? (props.locale === undefined ? scope?.direction : undefined) ?? (isArabicLocale(locale) ? 'rtl' : 'ltr')
  const numerals = props.numerals ?? (scope ? displayNumerals(scope) : 'latn')
  const alignToInterface = scope?.mixedScriptAlignment !== 'content'
  const labels = comboboxLabels(locale, props.labels)
  const fieldIds = useFieldIds(id)
  const base = fieldIds.control.slice(0, -'-control'.length)
  const ids = useMemo<ComboboxIds>(() => ({ control: `${base}-control`, label: `${base}-label`, description: `${base}-description`, error: `${base}-error`, listbox: `${base}-listbox`, trigger: `${base}-trigger`, clear: `${base}-clear` }), [base])

  // --- Options ---
  const remote = loadOptions !== undefined
  const inputs = useStableOptions(props.options)
  const listFilter: ComboboxFilter = remote ? 'none' : filter
  const given = useMemo(() => createOptionList(normalizeOptions(inputs ?? NONE, reportOption), listFilter), [inputs, listFilter])
  const [loaded, setLoaded] = useState<ComboboxOptionList | null>(null)
  const list = remote ? (loaded ?? given) : given
  /** The last chosen option: it may leave the list (the next answer of the server) and still be the value. */
  const chosen = useRef<ComboboxOption | null>(null)

  const contextFor = (from: ComboboxOptionList, query: string): ComboboxContext => {
    const { collection, matcher } = from.arrange(query)
    return { collection, matcher, filter: remote ? 'remote' : 'local', allowsCustomValue: allowCustomValue, allowsCreate: onCreate !== undefined, autoHighlight, blurBehavior, clearable, openOnFocus, disabled, readOnly, filterWhileComposing: true }
  }
  const optionOf = (key: string | null, from: ComboboxOptionList = list): ComboboxOption | null => {
    if (key === null) return null
    return from.get(key) ?? (selectedOption?.value === key ? selectedOption : chosen.current?.value === key ? chosen.current : null)
  }
  const engineValue = (next: string | null): ComboboxValue | null => {
    if (next === null || next === '') return null
    const option = optionOf(next)
    if (option) return { key: next, text: option.label }
    return { key: allowCustomValue ? null : next, text: next }
  }

  const [state, setState] = useState<ComboboxState>(() => createComboboxState(contextFor(list, ''), { value: engineValue(value === undefined ? defaultValue : value) }))
  const [creating, setCreating] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  // The latest committed state and props, for handlers that run between two renders.
  const current = useRef(state)
  current.current = state
  const latest = useRef({ list, contextFor, engineValue, props, labels, numerals, loadDelay })
  latest.current = { list, contextFor, engineValue, props, labels, numerals, loadDelay }
  /** The value object that came from `value` / `defaultValue`: only that one may still turn out to be an option. */
  const fromProps = useRef(state.value)

  // --- DOM ---
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLElement | null>(null)
  const scrollPending = useRef(false)
  /** The input: by ref, or by id when a host wrapper does not forward refs. */
  const inputElement = useCallback(() => inputRef.current ?? (document.getElementById(ids.control) as HTMLInputElement | null), [ids])
  const revealActive = useCallback(() => {
    if (!scrollPending.current || !listRef.current) return
    scrollPending.current = false
    listRef.current.querySelector('[data-active]')?.scrollIntoView?.({ block: 'nearest' })
  }, [])
  const attachList = useCallback((node: HTMLElement | null) => {
    listRef.current = node
    revealActive()
  }, [revealActive])

  const mergedInputRef = useMergedOwn<HTMLInputElement>(inputRef)
  const mergedListRef = useMergedOwn<HTMLDivElement>(attachList)

  // --- Requests ---
  const request = useRef<{ id: number; abort: () => void } | null>(null)
  const createToken = useRef(0)
  const announceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** We are putting focus back in the input: that is not the user arriving, so `openOnFocus` does not apply. */
  const returningFocus = useRef(false)
  const dispatchRef = useRef<(event: ComboboxEvent, silent?: boolean) => boolean>(() => false)

  const startRequest = useCallback((requestId: number, query: string) => {
    const controller = new AbortController()
    const run = async () => {
      try {
        const answer = await latest.current.props.loadOptions!(query, { signal: controller.signal })
        // The engine is the judge of staleness; nothing of a late answer reaches the list.
        if (controller.signal.aborted || !isCurrentRequest(current.current, requestId)) return
        const next = createOptionList(normalizeOptions(answer, reportOption), 'none')
        latest.current = { ...latest.current, list: next }
        setLoaded(next)
        dispatchRef.current({ type: 'loaded', requestId })
      } catch {
        if (!controller.signal.aborted) dispatchRef.current({ type: 'loadFailed', requestId })
      }
    }
    const wait = query === '' ? 0 : latest.current.loadDelay
    const timer = wait > 0 ? setTimeout(run, wait) : (void run(), undefined)
    request.current = { id: requestId, abort: () => { clearTimeout(timer); controller.abort() } }
  }, [])

  // --- Dispatch ---
  const dispatch = useCallback((event: ComboboxEvent, silent = false): boolean => {
    const { list } = latest.current
    const context = (query: string): ComboboxContext => {
      const ctx = latest.current.contextFor(list, query)
      return returningFocus.current ? { ...ctx, openOnFocus: false } : ctx
    }
    const before = current.current
    let result = comboboxReducer(before, event, context(before.query))
    // The list is arranged per query (best match first). When the event changed the query, reduce it again over the
    // arrangement of the new one, so the highlight lands on the first row the user will see. The reducer is pure. A choice closed the list: the row
    // that was chosen belongs to the old arrangement, so it is not looked up in the new one.
    if (result.state.query !== before.query && result.state.open) result = comboboxReducer(before, event, context(result.state.query))
    if (result.state !== before) {
      current.current = result.state
      setState(result.state)
    }
    for (const effect of result.effects) runEffect(effect, publicValue(before.value), silent)
    return result.handled

    function runEffect(effect: ComboboxEffect, valueBefore: string | null, quiet: boolean) {
      const { props, labels, numerals } = latest.current
      switch (effect.type) {
        case 'open':
        case 'close':
          if (effect.type === 'close') {
            clearTimeout(announceTimer.current)
            setAnnouncement('')
          }
          if (!quiet) props.onOpenChange?.(effect.type === 'open', { reason: effect.reason })
          return
        case 'inputChange':
          if (!quiet) props.onInputValueChange?.(effect.text, { reason: effect.reason })
          return
        case 'commit': {
          createToken.current++
          setCreating(false)
          const next = publicValue(effect.value)
          const option = effect.value?.key != null ? (latest.current.list.get(effect.value.key) ?? null) : null
          if (option) chosen.current = option
          if (!quiet && next !== valueBefore) props.onValueChange?.(next, { reason: effect.reason, option, text: effect.value?.text ?? '' })
          return
        }
        case 'scrollIntoView':
          scrollPending.current = true
          return
        case 'focusInput': {
          const input = inputElement()
          if (input && document.activeElement !== input) {
            returningFocus.current = true
            input.focus({ preventScroll: true })
            returningFocus.current = false
          }
          return
        }
        case 'load':
          startRequest(effect.requestId, effect.query)
          return
        case 'abort':
          if (request.current?.id === effect.requestId) request.current.abort()
          return
        case 'create':
          create(effect.text)
          return
        case 'announce': {
          const text = effect.code === 'loading' ? labels.loading : effect.code === 'error' ? labels.loadError : effect.code === 'empty' ? labels.empty : labels.results(effect.count, numerals)
          clearTimeout(announceTimer.current)
          announceTimer.current = setTimeout(() => setAnnouncement(text), ANNOUNCE_DELAY)
        }
      }
    }

    function create(text: string) {
      const token = ++createToken.current
      const accept = (option: ComboboxOption | void) => {
        if (!option || token !== createToken.current) return
        chosen.current = option
        const valueBefore = publicValue(current.current.value)
        dispatchRef.current({ type: 'setValue', value: { key: option.value, text: option.label } }, true)
        if (option.value !== valueBefore) latest.current.props.onValueChange?.(option.value, { reason: 'create', option, text: option.label })
      }
      const answer = latest.current.props.onCreate?.(text)
      if (!isThenable(answer)) return accept(answer)
      setCreating(true)
      const settle = () => {
        if (token === createToken.current) setCreating(false)
      }
      // A rejection is left unhandled on purpose: the app decides what a failed creation means (`error`).
      void Promise.resolve(answer).then((option) => { settle(); accept(option) }, (reason) => { settle(); throw reason })
    }
  }, [inputElement, startRequest])
  dispatchRef.current = dispatch

  // --- Props → engine. None of these call back. ---
  useLayoutEffect(() => {
    if (value !== undefined && publicValue(current.current.value) !== (value === '' ? null : value)) {
      dispatch({ type: 'setValue', value: engineValue(value) }, true)
      fromProps.current = current.current.value
    }
  })
  useLayoutEffect(() => {
    // The label of the value became known, or changed, with the new options.
    const held = current.current.value
    const option = optionOf(held === null ? null : (held.key ?? (held === fromProps.current ? held.text : null)))
    if (held && option && option.label !== held.text) dispatch({ type: 'setValue', value: { key: option.value, text: option.label } }, true)
    dispatch({ type: 'sync' }, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, selectedOption?.label, selectedOption?.value])
  useLayoutEffect(() => {
    if (current.current.open && (disabled || readOnly)) dispatch({ type: 'close' })
    else if (open !== undefined && current.current.open !== open) dispatch({ type: open ? 'open' : 'close' }, true)
  })
  useLayoutEffect(revealActive)

  useEffect(() => {
    if (defaultOpen && open === undefined) dispatch({ type: 'open' }, true)
    // React StrictMode runs this twice; a request the first cleanup aborted is started again.
    const pending = current.current.pending
    if (pending && request.current === null) startRequest(pending.id, pending.query)
    const form = inputElement()?.form
    const onReset = () => {
      const { engineValue, props: { value, defaultValue = null } } = latest.current
      if (value !== undefined) return
      dispatchRef.current({ type: 'setValue', value: engineValue(defaultValue) }, true)
      fromProps.current = current.current.value
    }
    form?.addEventListener('reset', onReset)
    return () => {
      form?.removeEventListener('reset', onReset)
      request.current?.abort()
      request.current = null
      createToken.current++
      clearTimeout(announceTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // --- View ---
  const arrangement = list.arrange(state.query)
  const view = comboboxView(state, contextFor(list, state.query))
  const selectedKey = state.value?.key ?? null
  const rows = useMemo<ComboboxRow[]>(() => {
    if (!state.open) return []
    return view.rows.map((row): ComboboxRow => {
      if (row.kind === 'section') return { kind: 'group', id: `${base}-group-${list.options.findIndex((o) => o.group === row.textValue)}`, label: row.textValue }
      if (row.kind === 'create') return { kind: 'create', id: `${base}-create`, text: row.textValue, active: state.activeKey === row.key }
      const option = list.get(row.key)!
      const marks = arrangement.marks(row.key)
      const localized = option.description ? localizeNumbers(option.description, numerals) : null
      // Both views have the same length, so the ranges of the original still point at the same characters.
      const shown = localized !== null && localized.length !== option.description!.length ? option.description! : localized
      return {
        kind: 'option',
        id: `${base}-option-${list.indexOf(row.key)}`,
        value: row.key,
        option,
        group: option.group || null,
        labelParts: comboboxTextParts(option.label, marks.label),
        description: shown,
        descriptionParts: shown === null ? [] : comboboxTextParts(shown, marks.description),
        active: state.activeKey === row.key,
        selected: selectedKey === row.key,
        disabled: row.disabled,
      }
    })
  }, [state.open, state.activeKey, selectedKey, view.rows, arrangement, list, base, numerals])
  const activeId = rows.find((row) => row.kind !== 'group' && row.active)?.id

  const loading = view.loading || creating || hostLoading
  const status: ComboboxStatus = view.status === 'empty' && loading ? 'loading' : view.status
  const statusMessage = status === 'ready' ? null : status === 'loading' ? labels.loading : status === 'error' ? labels.loadError : state.query === '' ? labels.noOptions : labels.empty
  const hasError = hasMessage(error)
  const typedDirection = contentDirection(state.inputValue, direction)

  // --- Getters ---
  const inert = disabled || readOnly
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { isComposing } = event.nativeEvent as Partial<InputEvent>
    dispatch({ type: 'input', text: event.target.value, ...(isComposing === undefined ? {} : { composing: isComposing }) })
  }
  const [listName, setListName] = useState<ListName>({ 'aria-labelledby': ids.label })
  // After the commit that shows the list and before it is painted: by then the page says what the field is called.
  useLayoutEffect(() => {
    if (!state.open) return
    const next = nameOfField(inputElement(), ids.label, labels.list)
    setListName((name) => (JSON.stringify(name) === JSON.stringify(next) ? name : next))
  }, [state.open, ids.label, labels.list])

  const onCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    // A composition we already ended (an option was pressed during it) must not bring its text back.
    if (current.current.composing) dispatch({ type: 'compositionEnd', text: event.currentTarget.value })
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const composing = event.nativeEvent.isComposing || event.keyCode === 229
    // This Escape cancels the input method's candidate; it must not reach the layer stack and close the list or a dialog.
    if (composing && event.key === 'Escape') event.stopPropagation()
    if (!dispatch({ type: 'key', key: event.key, alt: event.altKey, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey, composing })) {
      // Enter with the list closed submits the form. While the text on screen is not the value, that would send
      // something else than what is shown: keep the key and open the list, so the text can be settled.
      const { inputValue, value: held, open: isOpen } = current.current
      const unsettled = !allowCustomValue && !isOpen && inputValue !== (held?.text ?? '')
      if (event.key !== 'Enter' || composing || event.altKey || event.ctrlKey || event.metaKey || inert || !unsettled) return
      event.preventDefault()
      if (!creating) dispatch({ type: 'key', key: 'ArrowDown', alt: true })
      return
    }
    event.preventDefault()
    // An Escape that closed the list or cleared the field must not also close the dialog around it.
    if (event.key === 'Escape') event.stopPropagation()
  }
  const onBlur = (event: FocusEvent<HTMLInputElement>) => {
    const to = event.relatedTarget as HTMLElement | null
    if (to && (to.id === ids.trigger || to.id === ids.clear || listRef.current?.contains(to))) return
    // The window lost focus, not the field: the user comes back to the same text.
    if (document.activeElement === event.currentTarget && !document.hasFocus()) return
    dispatch({ type: 'blur' })
  }
  const pressRow = (key: string) => {
    if (current.current.composing) dispatch({ type: 'compositionEnd' })
    dispatch({ type: 'press', key })
  }
  const button = (own: string, label: string, onPress: () => void) => ({
    id: own,
    type: 'button' as const,
    // Out of the tab order: the keyboard has ArrowDown / Escape on the input itself.
    tabIndex: -1,
    'aria-label': label,
    'aria-labelledby': `${own} ${ids.label}`,
    disabled: inert,
    onMouseDown: keepFocus,
    onClick: (event: SyntheticEvent) => {
      event.stopPropagation()
      onPress()
    },
  })

  return {
    value: publicValue(state.value),
    selectedOption: optionOf(selectedKey),
    inputValue: state.inputValue,
    open: state.open,
    rows,
    status,
    statusMessage,
    loading,
    loadError: state.loadError,
    canClear: clearable && !inert && (state.inputValue !== '' || state.value !== null),
    invalid: invalid || hasError,
    ids,
    labels,
    direction,
    setOpen: (next, reason) => void dispatch(next ? { type: 'open' } : { type: 'close', reason }),
    clear: () => void dispatch({ type: 'clear' }),

    getLabelProps: (own) => merge(own, { id: ids.label, htmlFor: ids.control }),
    getInputProps: (own) => {
      const aria = fieldControlAria({ ids, hasDescription: hasMessage(description), hasError, invalid })
      return merge<InputProps>(
        { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false, type: 'text', ...own },
        {
          ...aria,
          'aria-describedby': [aria['aria-describedby'], own?.['aria-describedby']].filter(Boolean).join(' ') || undefined,
          ref: mergedInputRef(own?.ref),
          role: 'combobox' as const,
          'aria-autocomplete': 'list' as const,
          'aria-expanded': state.open,
          'aria-controls': state.open ? ids.listbox : undefined,
          'aria-activedescendant': activeId,
          value: state.inputValue,
          disabled: disabled || undefined,
          readOnly: readOnly || undefined,
          required: required || undefined,
          dir: typedDirection,
          // Text in its own direction stays on the interface's side, so the field does not jump while typing. Physical
          // on purpose: `start` would follow the input's own `dir`.
          style: typedDirection !== undefined && typedDirection !== direction && alignToInterface ? { textAlign: direction === 'rtl' ? ('right' as const) : ('left' as const) } : undefined,
          onChange,
          onKeyDown,
          onFocus: () => void dispatch({ type: 'focus' }),
          onBlur,
          onCompositionStart: () => void dispatch({ type: 'compositionStart' }),
          onCompositionEnd,
        },
      ) as InputProps
    },
    getDescriptionProps: (own) => merge(own, { id: ids.description }),
    getErrorProps: (own) => merge(own, { id: ids.error }),
    getTriggerProps: (own) => merge(own, { ...button(ids.trigger, labels.open, () => dispatch({ type: 'toggle' })), 'aria-expanded': state.open, 'aria-controls': state.open ? ids.listbox : undefined }),
    getClearProps: (own) => merge(own, button(ids.clear, labels.clear, () => dispatch({ type: 'clear' }))),
    getListProps: (own) =>
      merge(own, {
        ref: mergedListRef(own?.ref),
        id: ids.listbox,
        role: 'listbox' as const,
        // Browsers put a scrollable box in the tab order; the options are reached from the input.
        tabIndex: -1,
        ...listName,
        'aria-busy': loading || undefined,
        onMouseDown: keepFocus,
      }),
    getOptionProps: (row, own) => {
      const key = row.kind === 'create' ? COMBOBOX_CREATE_KEY : row.value
      const unavailable = row.kind === 'option' && row.disabled
      return merge(own, {
        id: row.id,
        role: 'option' as const,
        'aria-selected': row.kind === 'option' && row.selected,
        'aria-disabled': unavailable || undefined,
        'data-active': row.active ? '' : undefined,
        'data-selected': row.kind === 'option' && row.selected ? '' : undefined,
        'data-disabled': unavailable ? '' : undefined,
        onMouseDown: keepFocus,
        onPointerMove: (event: PointerEvent) => {
          // A finger that scrolls the list is not pointing at options.
          if (event.pointerType !== 'touch' && !row.active) dispatch({ type: 'pointerMove', key })
        },
        onClick: () => pressRow(key),
      })
    },
    getStatusProps: (own) => merge(own, { role: 'status' as const, children: announcement }),
    getHiddenInputProps: () => ({ type: 'hidden', name, value: publicValue(state.value) ?? '', disabled: disabled || undefined }),
  }
}
