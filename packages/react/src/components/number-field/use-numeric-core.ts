/**
 * The one implementation behind useNumberField, useCurrencyField, usePercentField and useQuantityField.
 * Internal: the four hooks translate its canonical decimal strings to their own value types.
 *
 * It binds the pure engine (@hayzo/headless/numeric-input) to an <input>:
 *   - The browser edits the text. `change` hands the engine the text and the caret, so IME, undo, autofill and
 *     on-screen keyboards all take the same path and no keystroke is ever swallowed: a letter stays in the draft and
 *     is reported as an error. Only a paste is intercepted, to clean it.
 *   - Whenever the engine rewrites the text (a space made bidi-safe, digits transliterated, the editing form on
 *     focus, the display form on blur) the selection is mapped by the engine's digit count and written back in a
 *     layout effect, after React has written the value.
 *   - The owner is told about a value only when it differs from the last one it knows. An invalid draft is `null`.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ChangeEvent, type ClipboardEvent, type ComponentPropsWithRef, type CompositionEvent, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { compareDecimal, decimal, toCanonical, type DecimalInput, type NumberSuggestion } from '@hayzo/arabic/number'
import { createNumericInput, mapCaret, type NumericInput, type NumericInputConfig, type NumericInputError, type NumericInputState, type NumericInputStatus, type PasteReport } from '@hayzo/headless/numeric-input'
import { fieldControlAria, hasMessage, useFieldIds, type FieldIds } from '../../behavior/field'
import { declareFractionDigits } from '../../internal/fraction-digits'
import { mergeProps, useMergedRefs } from '../../internal/props'
import type { NumericEnvironment, NumericEnvironmentOptions } from './environment'
import { describeCleanedPaste, type NumericFieldLabels } from './numeric-labels'

export type NumericChangeReason = 'input' | 'paste' | 'clear' | 'suggestion' | 'escape' | 'step' | 'blur' | 'clamp' | 'reset'

/** What every numeric field reports next to its value. */
export interface NumericFieldDetails {
  reason: NumericChangeReason
  /** The draft as the field shows it. */
  text: string
  /** `empty` and `invalid` both have the value null; this tells them apart. */
  status: NumericInputStatus
  /** The figure as an ASCII decimal string ("1250.50"), or null. */
  canonical: string | null
  error: NumericInputError | null
  /** Readings of an ambiguous comma. */
  suggestions: readonly NumberSuggestion[]
  /** What a paste removed (reason `paste` only). */
  paste: PasteReport | null
}

/** Timers for press-and-hold on the step buttons. Inject one in tests. */
export interface NumericScheduler {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(handle: unknown): void
}

/** Options every numeric hook takes on top of its value. All optional. */
export interface NumericFieldOptions extends NumericEnvironmentOptions {
  /** Base of the generated ids: `x-control`, `x-label`, `x-description`, `x-error`. */
  id?: string
  /** With a name, `getHiddenInputProps()` submits the exact value as an ASCII decimal string. */
  name?: string
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  /** Invalid without a message of its own. */
  invalid?: boolean
  /** A message from outside (a server). The field's own message comes first while there is one. */
  error?: ReactNode
  /** Help text. The hook only needs to know whether there is one. */
  description?: ReactNode
  /** When the field's own messages appear. Default `blur`; after that they follow the typing. */
  validateOn?: 'blur' | 'change'
  /** Show the messages now, for example after a failed submit. */
  showValidation?: boolean
  /** A typed value outside `min` / `max`: `error` (default) keeps it and says why; `clamp` moves it to the bound on blur and says so. */
  outOfRange?: 'error' | 'clamp'
  /** Pins what "." and "," mean. Default: a comma is never guessed; its readings are offered. */
  decimalSeparator?: '.' | ','
  /** Rewrite digits in the display numerals while typing. Default false: the draft keeps the digits as typed. */
  transliterate?: boolean
  /** Every draft change, including drafts that are not a value yet. */
  onDraftChange?: (details: NumericFieldDetails) => void
  inputRef?: Ref<HTMLInputElement>
  scheduler?: NumericScheduler
}

export interface NumericCoreOptions extends Omit<NumericFieldOptions, keyof NumericEnvironmentOptions | 'decimalSeparator' | 'transliterate'> {
  env: NumericEnvironment
  labels: NumericFieldLabels
  config: NumericInputConfig
  /** Canonical decimal strings; undefined: uncontrolled. */
  value: string | null | undefined
  defaultValue: string | null
  onChange: (canonical: string | null, details: NumericFieldDetails) => void
  /** Part of the value's identity besides the figure (the currency). */
  unit?: string
  steppable: boolean
  inputMode: 'numeric' | 'decimal' | 'text'
  /** `display` writes a figure as the field does. */
  describeError: (error: NumericInputError, display: (canonical: string) => string) => string
  requiredMessage: string
  /** A sentence when a pasted text must be refused, although it holds a number. */
  refusePaste?: (report: PasteReport) => string | null
}

export interface NumericSuggestion {
  key: string
  /** The reading in the display numerals. Isolate it: `<bdi dir="ltr">`. */
  text: string
  /** What the comma means in this reading. */
  meaning: string
  choose: () => void
}

type InputProps = Omit<ComponentPropsWithRef<'input'>, 'ref'>
type ButtonProps = Omit<ComponentPropsWithRef<'button'>, 'ref'>

/** Prop-getters and state shared by the four hooks. */
export interface NumericField {
  /** Spread on any `<input>`. Pass your own handlers through it: `getInputProps({ onBlur })`. */
  getInputProps: (own?: InputProps) => InputProps & { ref: Ref<HTMLInputElement> }
  getLabelProps: () => { id: string; htmlFor: string }
  getDescriptionProps: () => { id: string }
  getErrorProps: () => { id: string }
  /** Region for the error and the notice: it exists before they do, so they are announced. */
  getMessagesProps: () => { 'aria-live': 'polite' }
  getClearButtonProps: (own?: ButtonProps) => ButtonProps
  getIncrementButtonProps: (own?: ButtonProps) => ButtonProps
  getDecrementButtonProps: (own?: ButtonProps) => ButtonProps
  getSuggestionsProps: () => { role: 'group'; 'aria-label': string }
  /** Exact value for a native form submission; null without a `name`. */
  getHiddenInputProps: () => { type: 'hidden'; name: string; value: string; disabled: boolean } | null
  ids: FieldIds
  /** The text shown now. */
  text: string
  status: NumericInputStatus
  /** The message to show now, or null. */
  error: ReactNode
  /** Stable code of the field's own message (`required`, `below-min`, `ambiguous-comma`…), or null. */
  errorCode: 'required' | NumericInputError['code'] | null
  invalid: boolean
  /** Readings of an ambiguous comma, once its message is visible. */
  suggestions: readonly NumericSuggestion[]
  /** What the field did on its own: a cleaned paste, a clamped value, a bound reached. */
  notice: string | null
  /** The new value after a step button, for assistive technology while focus is not in the field. */
  announcement: string | null
  labels: NumericFieldLabels
  /** Shows the messages and reports whether there is nothing to complain about. */
  validate: () => boolean
  clear: () => void
  step: (direction: 1 | -1, multiplier?: number) => void
  focus: () => void
}

export type NumericCore = NumericField & { canonical: string | null; display: (canonical: string) => string }

const DIRTY = Symbol('the owner knows a value in another unit')
const HOLD_DELAY = 400
const HOLD_INTERVAL = 70
const PAGE = 10

const timers: NumericScheduler = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
}

const same = (a: string | null, b: string | null): boolean => (a === null || b === null ? a === b : compareDecimal(a, b) === 0)

/** The developer's value as a canonical decimal string. Undefined stays undefined (uncontrolled). */
export function canonicalOf(value: DecimalInput | null): string | null
export function canonicalOf(value: DecimalInput | null | undefined): string | null | undefined
export function canonicalOf(value: DecimalInput | null | undefined): string | null | undefined {
  return value === null || value === undefined ? value : toCanonical(decimal(value))
}

const isInput = (node: unknown): node is HTMLInputElement => typeof node === 'object' && node !== null && 'setSelectionRange' in node
const isActive = (el: HTMLInputElement | null): el is HTMLInputElement => el !== null && (el.getRootNode() as Document | ShadowRoot).activeElement === el

interface Selection {
  start: number
  end: number
}

function selectionOf(el: HTMLInputElement): Selection {
  const start = el.selectionStart ?? el.value.length
  return { start, end: el.selectionEnd ?? start }
}

function mapSelection(before: string, after: string, { start, end }: Selection): Selection {
  // Everything selected (Tab does that) stays everything, signs included.
  if (start === 0 && end === before.length) return { start: 0, end: after.length }
  const from = mapCaret(before, after, start)
  return { start: from, end: start === end ? from : mapCaret(before, after, end) }
}

/** Reads the same draft under other rules (new bounds, another currency, other numerals) without changing a figure. */
function reread(engine: NumericInput, state: NumericInputState): NumericInputState {
  if (!state.focused && state.status === 'valid') return engine.setValue(state, state.value).state
  const draft = engine.input({ ...state, text: '\u0000', focused: true }, state.text).state
  return state.focused ? draft : engine.blur(draft).state
}

export function useNumericCore(options: NumericCoreOptions): NumericCore {
  const { env, labels, value, unit, required = false, disabled = false, readOnly = false, invalid = false, steppable } = options
  const key = JSON.stringify(options.config)
  const engine = useMemo(() => createNumericInput(JSON.parse(key) as NumericInputConfig), [key])

  const [state, setState] = useState(() => engine.initial(value === undefined ? options.defaultValue : value))
  const [revealed, setRevealed] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState<string | null>(null)
  const [, render] = useReducer((n: number) => n + 1, 0)

  // Handlers read the latest state from here: choosing a suggestion commits and focuses in one tick, and the focus
  // handler must not see the draft of the last render.
  const latest = useRef(state)
  const live = useRef({ options, engine })
  live.current = { options, engine }
  const element = useRef<HTMLInputElement | null>(null)
  const known = useRef<string | null | typeof DIRTY>(value === undefined ? options.defaultValue : value)
  const initial = useRef(options.defaultValue)
  /** The draft to go back to on Escape, with what the owner knew then (its value may be one the field refuses). */
  const beforeEdit = useRef({ state, known: known.current })
  const selection = useRef<Selection | null>(null)
  // The display text that focus is about to replace. The selection is read here, just before React writes the editing
  // form, not in the focus handler: `el.select()` focuses first and selects after, so the handler sees an old caret,
  // and restoring that would put the next text beside the old number instead of in its place.
  const entering = useRef<string | null>(null)
  if (entering.current !== null) {
    if (isActive(element.current)) selection.current = mapSelection(entering.current, state.text, selectionOf(element.current))
    entering.current = null
  }
  const pasted = useRef<PasteReport | null>(null)
  const settle = useRef(false)

  const commit = useCallback((next: NumericInputState, reason: NumericChangeReason, extra: { select?: Selection | null; paste?: PasteReport | null; told?: string | null } = {}) => {
    const previous = latest.current
    latest.current = next
    setState(next)
    if (extra.select) {
      selection.current = extra.select
      render()
    }
    setAnnouncement(null)
    const details: NumericFieldDetails = { reason, text: next.text, status: next.status, canonical: next.value, error: next.error, suggestions: next.suggestions, paste: extra.paste ?? null }
    if (previous.text !== next.text || previous.status !== next.status) live.current.options.onDraftChange?.(details)
    if (!next.focused) {
      settle.current = true
      render()
    }
    // Visiting a field is not a change: an owner's value the rules refuse (12 under a minimum of 18) stays the owner's
    // until the draft is edited.
    if (reason === 'blur' && next.status === 'invalid' && next.text === beforeEdit.current.state.text) return
    const told = extra.told ?? next.value
    if (known.current === DIRTY || !same(known.current, told)) {
      known.current = told
      live.current.options.onChange(told, details)
    }
  }, [])

  // ── Changes from outside: the value, the unit, the rules ─────────────────────────────────────────────────────
  const seen = useRef({ engine, value, unit })
  useLayoutEffect(() => {
    const before = seen.current
    seen.current = { engine, value, unit }
    let next = latest.current
    if (before.engine !== engine) next = reread(engine, next)
    const newUnit = before.unit !== unit
    if (newUnit) beforeEdit.current = { ...beforeEdit.current, known: DIRTY }
    if (value === undefined) {
      if (newUnit) known.current = DIRTY
    } else if (before.value === undefined || !same(before.value, value) || (newUnit && value !== null)) {
      if (newUnit || known.current === DIRTY || !same(known.current, value)) {
        next = engine.setValue(next, value).state
        beforeEdit.current = { state: next, known: value }
        setNotice(null)
      }
      known.current = value
    }
    if (next !== latest.current) {
      latest.current = next
      setState(next)
    }
  }, [engine, value, unit])

  // Browsers do not send `blur` when a focused control becomes disabled.
  useLayoutEffect(() => {
    if (!disabled || !latest.current.focused) return
    latest.current = live.current.engine.blur(latest.current).state
    setState(latest.current)
  }, [disabled])

  // A controlled owner that did not take a change gets its own value back, but never in the middle of typing.
  useLayoutEffect(() => {
    if (!settle.current || latest.current.focused) return
    settle.current = false
    const current = latest.current
    if (value === undefined || current.status === 'invalid' || same(value, current.value)) return
    known.current = value
    latest.current = engine.setValue(current, value).state
    setState(latest.current)
  })

  useLayoutEffect(() => {
    const target = selection.current
    selection.current = null
    // Only while focused: Safari moves the focus to an input whose selection is set.
    if (target && isActive(element.current)) element.current.setSelectionRange(target.start, target.end)
  })

  // ── Events ───────────────────────────────────────────────────────────────────────────────────────────────────
  /** The state to edit from, also when the `focus` event never reached the handlers. */
  const editing = useCallback((el: HTMLInputElement): { state: NumericInputState; select: Selection | null } => {
    element.current = el
    const current = latest.current
    if (current.focused || !isActive(el)) return { state: current, select: null }
    const next = live.current.engine.focus(current).state
    beforeEdit.current = { state: next, known: known.current }
    return { state: next, select: next.text === current.text ? null : mapSelection(current.text, next.text, selectionOf(el)) }
  }, [])

  const enter = useCallback((el: HTMLInputElement) => {
    element.current = el
    const { options: o, engine: e } = live.current
    const current = latest.current
    if (o.disabled || o.readOnly || current.focused) return
    const next = e.focus(current).state
    beforeEdit.current = { state: next, known: known.current }
    latest.current = next
    setState(next)
    if (next.text !== current.text) entering.current = current.text
  }, [])
  const onFocus = useCallback((event: FocusEvent<HTMLInputElement>) => enter(event.currentTarget), [enter])
  // Server-rendered and focused before hydration: no `focus` event will come.
  useEffect(() => {
    if (isActive(element.current)) enter(element.current)
  }, [enter])

  const change = useCallback(
    (el: HTMLInputElement, composing: boolean) => {
      const { engine: e } = live.current
      const base = editing(el).state
      const raw = el.value
      const caret = selectionOf(el).end
      let next = e.input(base, raw, caret).state
      // An input method owns the text until the composition ends: nothing in it is rewritten.
      if (composing && next.text !== raw) next = { ...next, text: raw }
      // Changed without focus (autofill): there is no blur to come, so show the display form now.
      if (!next.focused) next = e.blur({ ...next, focused: true }).state
      const report = pasted.current
      pasted.current = null
      if (!report) setNotice(null)
      commit(next, report ? 'paste' : 'input', { select: next.text === raw || !next.focused ? null : { start: caret, end: caret }, paste: report })
    },
    [commit, editing],
  )

  const onChange = useCallback((event: ChangeEvent<HTMLInputElement>) => change(event.currentTarget, (event.nativeEvent as InputEvent).isComposing === true), [change])
  const onCompositionEnd = useCallback((event: CompositionEvent<HTMLInputElement>) => change(event.currentTarget, false), [change])

  const onPaste = useCallback(
    (event: ClipboardEvent<HTMLInputElement>) => {
      const { options: o, engine: e } = live.current
      const text = event.clipboardData.getData('text')
      if (o.disabled || o.readOnly || text === '') return
      event.preventDefault()
      const el = event.currentTarget
      const base = editing(el)
      const update = e.paste(base.state, text, base.select ?? selectionOf(el))
      const report = update.paste as PasteReport
      const refusal = report.rejected === null ? (o.refusePaste?.(report) ?? null) : null
      setNotice(refusal ?? describeCleanedPaste(report, o.labels, o.env.language))
      if (refusal !== null || report.rejected !== null) return
      // A paste is finished input: an ambiguous comma is worth a question now, not after leaving the field.
      if (update.state.status === 'invalid') setRevealed(true)
      // The browser's own insertion keeps Ctrl+Z working. It raises `input`, which comes back through `change`.
      const doc = el.ownerDocument
      if (base.select === null && typeof doc.execCommand === 'function') {
        pasted.current = report
        if (doc.execCommand('insertText', false, report.inserted) && pasted.current === null) return
        pasted.current = null
      }
      commit(update.state, 'paste', { select: { start: update.caret, end: update.caret }, paste: report })
    },
    [commit, editing],
  )

  const onBlur = useCallback(
    (event: FocusEvent<HTMLInputElement>) => {
      const { options: o, engine: e } = live.current
      const current = latest.current
      if (!current.focused) return
      let next = e.blur(current).state
      let reason: NumericChangeReason = 'blur'
      const { error } = next
      if (o.outOfRange === 'clamp' && error?.bound !== undefined && (error.code === 'below-min' || error.code === 'above-max')) {
        next = e.setValue(next, error.bound).state
        reason = 'clamp'
        setNotice((error.code === 'below-min' ? o.labels.clampedToMin : o.labels.clampedToMax)(e.display(error.bound)))
      }
      setRevealed(true)
      // The window can lose focus while the input stays the active element; it comes back to the same place.
      commit(next, reason, { select: next.text === current.text ? null : mapSelection(current.text, next.text, selectionOf(event.currentTarget)) })
    },
    [commit],
  )

  const stepBy = useCallback(
    (direction: 1 | -1, multiplier = 1, quiet = false): boolean => {
      const { options: o, engine: e } = live.current
      if (o.disabled || o.readOnly) return false
      const current = latest.current
      const update = e.step(current, direction, { multiplier })
      const report = update.step
      if (!report?.applied) {
        if (report?.reason === 'invalid-draft') setRevealed(true)
        return false
      }
      const { clamped } = report
      setNotice(clamped && update.state.value !== null ? (clamped === 'min' ? o.labels.atMin : o.labels.atMax)(e.display(update.state.value)) : null)
      if (update.state === current) return false
      commit(update.state, 'step', { select: { start: update.caret, end: update.caret } })
      if (!quiet && !isActive(element.current) && update.state.value !== null) setAnnouncement(e.display(update.state.value))
      return clamped === null
    },
    [commit],
  )

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      const { options: o } = live.current
      if (event.nativeEvent.isComposing || o.disabled || o.readOnly) return
      if (event.key === 'Escape') {
        if (!latest.current.focused || latest.current.text === beforeEdit.current.state.text) return
        // Undo the draft first; a surrounding dialog closes on the next Escape.
        event.preventDefault()
        event.stopPropagation()
        const { state: back, known: owned } = beforeEdit.current
        const next = reread(live.current.engine, back)
        setNotice(null)
        commit(next, 'escape', { select: { start: back.text.length, end: back.text.length }, told: next.status === 'invalid' && typeof owned === 'string' ? owned : null })
        return
      }
      if (event.key === 'Enter') {
        setRevealed(true)
        return
      }
      if (!o.steppable || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const direction = event.key === 'ArrowUp' || event.key === 'PageUp' ? 1 : event.key === 'ArrowDown' || event.key === 'PageDown' ? -1 : 0
      if (direction === 0) return
      event.preventDefault()
      stepBy(direction, event.key.startsWith('Page') ? PAGE : 1)
    },
    [commit, stepBy],
  )

  // ── Press and hold on the step buttons ───────────────────────────────────────────────────────────────────────
  const hold = useRef<{ scheduler: NumericScheduler; timer: unknown } | null>(null)
  const pressed = useRef(false)
  const down = useRef(false)
  const repeated = useRef(false)
  const stop = useCallback(() => {
    if (hold.current) hold.current.scheduler.clearTimeout(hold.current.timer)
    hold.current = null
  }, [])
  useEffect(() => stop, [stop])
  const release = () => {
    stop()
    if (!repeated.current) return
    // Fourteen values a second are not said one by one: only where the hold ended.
    repeated.current = false
    const { value: reached } = latest.current
    if (!isActive(element.current) && reached !== null) setAnnouncement(engine.display(reached))
  }

  const stepButton = (direction: 1 | -1, name: string, blocked: boolean, own: ButtonProps | undefined): ButtonProps => {
    const buttonId = `${ids.control}-${direction > 0 ? 'increment' : 'decrement'}`
    return mergeProps(own as Record<string, unknown>, {
      type: 'button',
      id: buttonId,
      // One tab stop: the arrow keys in the field do the same. The buttons stay reachable by pointer and by a
      // screen reader's own navigation. At a bound they are aria-disabled, so a held press never loses its target.
      tabIndex: -1,
      'aria-label': name,
      'aria-labelledby': `${buttonId} ${ids.label}`,
      'aria-controls': ids.control,
      'aria-disabled': blocked && !disabled ? true : undefined,
      disabled,
      onMouseDown: (event: MouseEvent) => event.preventDefault(), // keep focus (and the on-screen keyboard) as it is
      onPointerDown: (event: PointerEvent) => {
        if (event.button !== 0) return
        release()
        down.current = true
        const scheduler = live.current.options.scheduler ?? timers
        const repeat = () => {
          pressed.current = repeated.current = true
          hold.current = stepBy(direction, 1, true) ? { scheduler, timer: scheduler.setTimeout(repeat, HOLD_INTERVAL) } : null
        }
        // A finger may be starting to scroll, so touch steps on release (click) or after the hold delay.
        pressed.current = event.pointerType !== 'touch'
        if (pressed.current && !stepBy(direction)) return
        hold.current = { scheduler, timer: scheduler.setTimeout(repeat, HOLD_DELAY) }
      },
      onPointerUp: () => {
        release()
        down.current = false
      },
      // `pressed` stays: a pointer that drifts off and comes back still ends in a click, which is not another step.
      onPointerLeave: () => {
        release()
        down.current = false
      },
      onPointerCancel: () => {
        release()
        down.current = pressed.current = false
      },
      // Android opens a context menu on a long press, which is exactly how the button is held.
      onContextMenu: (event: MouseEvent) => {
        if (down.current) event.preventDefault()
      },
      // Touch arrives here without a step from pointerdown; a keyboard or assistive technology clicks with detail 0.
      onClick: (event: MouseEvent) => {
        if (!pressed.current || event.detail === 0) stepBy(direction)
        pressed.current = false
      },
    }) as ButtonProps
  }

  // ── The rest of the interface ────────────────────────────────────────────────────────────────────────────────
  const ids = useFieldIds(options.id)
  // A native form reset drops the draft: back to the first value, or to the owner's when it is controlled.
  const onReset = useCallback((event: Event) => {
    if (event.defaultPrevented || !element.current || event.target !== element.current.form) return
    setRevealed(false)
    setNotice(null)
    const { options: o, engine: e } = live.current
    commit(e.setValue({ ...latest.current, focused: false }, o.value === undefined ? initial.current : o.value).state, 'reset')
  }, [commit])
  const blocked = useRef('')
  // The listener and the custom validity follow the element, which may appear later than the hook or be replaced.
  const ownRef = useCallback((node: HTMLInputElement | null) => {
    // Some libraries hand a component instance to `ref` (Ant Design: `{ input }`); the events give the element anyway.
    const el = isInput(node) ? node : ((node as { input?: unknown } | null)?.input ?? null)
    element.current = isInput(el) ? el : null
    const doc = element.current?.ownerDocument
    if (blocked.current !== '') element.current?.setCustomValidity(blocked.current)
    doc?.addEventListener('reset', onReset)
    return () => {
      element.current = null
      doc?.removeEventListener('reset', onReset)
    }
  }, [onReset])
  const ref = useMergedRefs<HTMLInputElement>(ownRef, options.inputRef)

  const focus = useCallback(() => element.current?.focus(), [])
  const clear = useCallback(() => {
    setNotice(null)
    commit(live.current.engine.setValue(latest.current, null).state, 'clear')
    focus()
  }, [commit, focus])

  const open = revealed || options.showValidation === true
  let errorCode: NumericCore['errorCode'] = null
  let message: string | null = null
  const rangeWillClamp = options.outOfRange === 'clamp' && state.focused && state.error?.bound !== undefined
  // `incomplete` (a lone minus) is not complained about while typing, but it is not an empty field either.
  if (state.error) message = options.describeError(state.error, engine.display)
  if (disabled) {
    // Nobody can fix it here, and a native form does not check it.
  } else if (state.status === 'invalid' && state.error) {
    if ((open || options.validateOn === 'change') && !rangeWillClamp) errorCode = state.error.code
  } else if (open && required && state.status === 'empty' && !state.focused) {
    message = options.requiredMessage
    errorCode = 'required'
  }
  const error = errorCode !== null ? message : hasMessage(options.error) ? options.error : null
  const markInvalid = invalid || error !== null

  // A native form must not submit an empty value for a draft that is merely unreadable.
  const blocking = state.error && !disabled ? (message ?? '') : ''
  useLayoutEffect(() => {
    if (blocked.current === blocking || !element.current) return
    blocked.current = blocking
    element.current.setCustomValidity(blocking)
  }, [blocking])

  const { maxFractionDigits, kind } = options.config
  useLayoutEffect(() => {
    if (element.current) declareFractionDigits(element.current, kind === 'integer' ? 0 : maxFractionDigits)
  })

  const validate = useCallback((): boolean => {
    setRevealed(true)
    const { status } = latest.current
    if (live.current.options.disabled) return true
    return status === 'valid' || (status === 'empty' && live.current.options.required !== true)
  }, [])

  const canonical = state.value
  const { min, max, allowNegative } = engine.config
  const floor = min ?? (allowNegative === false ? '0' : null)
  const atFloor = canonical !== null && floor != null && compareDecimal(canonical, floor) <= 0
  const atCeiling = canonical !== null && max != null && compareDecimal(canonical, max) >= 0

  const getInputProps = (own: InputProps = {}) => {
    const aria = fieldControlAria({ ids, hasDescription: hasMessage(options.description), hasError: error !== null, invalid })
    const described = [aria['aria-describedby'], own['aria-describedby']].filter(Boolean).join(' ') || undefined
    const spin = steppable
      ? {
          role: 'spinbutton',
          'aria-valuenow': canonical === null ? undefined : Number(canonical),
          'aria-valuetext': canonical === null ? undefined : engine.display(canonical),
          'aria-valuemin': floor == null ? undefined : Number(floor),
          'aria-valuemax': max == null ? undefined : Number(max),
        }
      : {}
    return {
      ...mergeProps(own as Record<string, unknown>, {
        type: 'text',
        inputMode: options.inputMode,
        // A number is always written left to right; its place in the line follows the interface.
        dir: 'ltr',
        style: { textAlign: env.align, ...own.style },
        autoComplete: own.autoComplete ?? 'off',
        spellCheck: false,
        ...aria,
        ...spin,
        'aria-describedby': described,
        value: state.text,
        required: required || undefined,
        disabled,
        readOnly,
        onChange,
        onCompositionEnd,
        onPaste,
        onFocus,
        onBlur,
        onKeyDown,
      }),
      ref,
    } as InputProps & { ref: Ref<HTMLInputElement> }
  }

  const clearId = `${ids.control}-clear`
  return {
    canonical,
    display: engine.display,
    getInputProps,
    getLabelProps: () => ({ id: ids.label, htmlFor: ids.control }),
    getDescriptionProps: () => ({ id: ids.description }),
    getErrorProps: () => ({ id: ids.error }),
    getMessagesProps: () => ({ 'aria-live': 'polite' }),
    getClearButtonProps: (own) => mergeProps(own as Record<string, unknown>, { type: 'button', id: clearId, 'aria-label': labels.clear, 'aria-labelledby': `${clearId} ${ids.label}`, disabled: disabled || readOnly, onClick: clear }) as ButtonProps,
    getIncrementButtonProps: (own) => stepButton(1, labels.increment, atCeiling || readOnly, own),
    getDecrementButtonProps: (own) => stepButton(-1, labels.decrement, atFloor || readOnly, own),
    getSuggestionsProps: () => ({ role: 'group', 'aria-label': labels.suggestions }),
    getHiddenInputProps: () => (options.name === undefined ? null : { type: 'hidden', name: options.name, value: canonical ?? '', disabled }),
    ids,
    text: state.text,
    status: state.status,
    error,
    errorCode,
    invalid: markInvalid,
    suggestions:
      errorCode === null || disabled || readOnly
        ? []
        : state.suggestions.map((s) => ({
            key: `${s.kind}:${s.canonical}`,
            text: engine.display(s.value),
            meaning: s.kind === 'comma-as-decimal' ? labels.commaAsDecimal : labels.commaAsGrouping,
            choose: () => {
              setNotice(null)
              commit(live.current.engine.applySuggestion(latest.current, s).state, 'suggestion')
              focus()
            },
          })),
    notice,
    announcement,
    labels,
    validate,
    clear,
    step: (direction, multiplier) => void stepBy(direction, multiplier),
    focus,
  }
}
