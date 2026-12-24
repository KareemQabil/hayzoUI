/**
 * useNumericKeypad — an on-screen keypad for any `<input>`, or a number entry of its own.
 *
 *   const keypad = useNumericKeypad()
 *   <input {...keypad.getInputProps()} />
 *   {keypad.keys.map((key) => <button key={key.id} {...keypad.getKeyProps(key.id)}>{key.text}</button>)}
 *
 * Every key goes through the engine of the numeric fields (@hayzo/headless/numeric-input); the result is written to
 * the input the way typing is — native value, caret, then an `input` event — so a hayzo field, a React-controlled
 * input and a plain one all see an ordinary edit and keep their own rules.
 *
 *   - While the input has the focus, keys act at its caret and the focus stays there.
 *   - Otherwise keys extend the number already in it, and the focus stays where it is (on the keypad, for a keyboard).
 *     The keypad keeps the unfinished text («12.») that a field that is not being edited would tidy up.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentPropsWithRef, type FocusEvent, type KeyboardEvent, type MouseEvent, type Ref, type RefObject } from 'react'
import { addDecimal, compareDecimal, decimal, formatNumber, isDecimal, parseNumber, stripTrailingZeros, toCanonical, transliterateDigits, NUMBER_SYMBOLS, type Decimal, type DecimalInput } from '@hayzo/arabic/number'
import { compare, formatMoney, money, plainArabicSymbol, requireCurrency, toDecimalString, type Money } from '@hayzo/arabic/money'
import { createNumericInput, type NumericInput, type NumericInputState } from '@hayzo/headless/numeric-input'
import { useFractionDigitsOf } from '../../internal/fraction-digits'
import { useMergedRefs, mergeProps } from '../../internal/props'
import { useNumericEnvironment, type NumericEnvironmentOptions } from '../number-field/environment'
import { numberMessage } from '../number-field/numeric-messages'
import { keypadMatrix, keypadMove, keypadTyped, type KeypadKeyId, type KeypadLayout } from './keypad-layout'
import { NUMERIC_KEYPAD_LABELS, type NumericKeypadLabels } from './labels'

export interface NumericKeypadDetails {
  /** The key that was pressed; null when a form reset brought the first value back. */
  key: KeypadKeyId | null
  /** The value as an ASCII decimal string ("12.50"), or null. */
  canonical: string | null
  /** The text as entered, which may be unfinished («12.»). */
  text: string
}

export interface UseNumericKeypadOptions extends Omit<NumericEnvironmentOptions, 'direction'> {
  /**
   * The input to drive: the `ref` of any hayzo numeric field, or of a plain `<input>`. Its value belongs to it.
   * Without one (and without `getInputProps`) the keypad holds the number itself.
   */
  target?: RefObject<HTMLInputElement | null> | HTMLInputElement | null
  /** The number, when the keypad holds it. `null` is empty and is controlled. */
  value?: DecimalInput | null
  defaultValue?: DecimalInput | null
  onValueChange?: (value: Decimal | null, details: NumericKeypadDetails) => void
  /** 'phone' (default) has 1 2 3 at the top, 'calculator' 7 8 9. Neither is mirrored in RTL. */
  layout?: KeypadLayout
  /** ISO 4217 code: sets the number of decimals (none for DJF, three for KWD) and the unit shown beside the number. */
  currency?: string
  /**
   * Decimals that can be entered; 0 removes the decimal key. Default: the currency's, otherwise those of the hayzo field
   * it drives, otherwise no limit. When the field takes fewer, the field's number holds.
   */
  maxFractionDigits?: number
  min?: DecimalInput
  max?: DecimalInput
  /** Keys that enter a whole amount: `money(5000, 'EGP')`, or a plain number of units. */
  quickAmounts?: ReadonlyArray<Money | DecimalInput>
  /** 'set' (default) replaces the number; 'add' adds to it, for counting banknotes. */
  quickAmountMode?: 'set' | 'add'
  disabled?: boolean
  /** Name of the group for assistive technology. */
  label?: string
  labels?: Partial<NumericKeypadLabels>
}

export interface KeypadKey {
  id: KeypadKeyId
  kind: 'digit' | 'decimal' | 'backspace' | 'clear' | 'quick'
  /** What to draw on the key, in the display digits. Empty for backspace: draw an icon. */
  text: string
  /** Accessible name; it contains `text`. */
  name: string
}

type ButtonProps = Omit<ComponentPropsWithRef<'button'>, 'ref'>
type InputProps = Omit<ComponentPropsWithRef<'input'>, 'ref'>

export interface NumericKeypadState {
  /** Keys in reading order, quick amounts first. Four columns: backspace and clear are two rows tall, 0 is two or three columns wide. */
  keys: readonly KeypadKey[]
  getKeyProps: (id: KeypadKeyId, own?: ButtonProps) => ButtonProps
  /** The element around the keys: group name, arrow keys, and leaving it, which ends the entry. */
  getKeypadProps: () => { role: 'group'; 'aria-label': string; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void; onBlur: (event: FocusEvent<HTMLElement>) => void }
  /** For the input to drive, instead of `target`. `inputMode="none"` keeps the device's own keyboard away. */
  getInputProps: (own?: InputProps) => InputProps & { ref: Ref<HTMLInputElement>; inputMode: 'none' }
  press: (id: KeypadKeyId) => void
  /** Back to the first value, or to the owner's: what a form reset does to the number the keypad holds. */
  reset: () => void
  /** The number entered so far. */
  value: Decimal | null
  /** As entered, grouped, in the display digits: «١ ٢٥٠٫». Empty when nothing is entered. */
  display: string
  /** Zero as the display would write it, for an empty display. */
  zero: string
  /** The currency's symbol, or null. */
  unit: string | null
  /** Why the last key did nothing, or why the number is not accepted. */
  message: string | null
  /** What assistive technology should hear after a key when the number is shown elsewhere. */
  announcement: string
  labels: NumericKeypadLabels
}

/** A key that would only make a number unreadable is refused with the reason; the field reports everything else. */
const REFUSED: readonly string[] = ['multiple-decimal', 'too-many-fraction-digits', 'too-large', 'decimal-not-allowed']

/** How long the keys rest before the entry counts as finished. A finger on a key moves no focus, so nothing else says it. */
const PAUSE = 1500

const isMoney = (amount: Money | DecimalInput): amount is Money => typeof amount === 'object' && !isDecimal(amount)
const same = (a: string | null, b: string | null): boolean => (a === null || b === null ? a === b : compareDecimal(a, b) === 0)
const nativeValue = (el: HTMLInputElement): ((value: string) => void) => {
  // React tracks the value through the element's own setter; the prototype's reaches the DOM so that `input` is seen.
  const setter = Object.getOwnPropertyDescriptor((el.ownerDocument.defaultView ?? globalThis).HTMLInputElement.prototype, 'value')?.set
  return (value) => (setter ? setter.call(el, value) : void (el.value = value))
}
const isActive = (el: HTMLInputElement): boolean => (el.getRootNode() as Document | ShadowRoot).activeElement === el

function writeTo(el: HTMLInputElement, state: NumericInputState, caret: number): void {
  // type="number" takes ASCII only and drops an unfinished «12.»: it gets the value, and the keypad keeps the text.
  const machine = el.type === 'number'
  nativeValue(el)(machine ? (state.value ?? '') : state.text)
  if (!machine && isActive(el)) el.setSelectionRange(caret, caret)
  const view = el.ownerDocument.defaultView ?? globalThis
  el.dispatchEvent(new view.InputEvent('input', { bubbles: true, inputType: 'insertText' }))
}

/** The number in an input that is not being edited: grouped or not, in any digits. */
function readFrom(engine: NumericInput, text: string): NumericInputState {
  if (text.trim() === '') return engine.focus(engine.initial()).state
  // Zeros a field added for display («100.00») are not digits someone typed: the next key continues the 100.
  // Hayzo fields group Latin digits with commas on blur. That comma is known to be a separator, not a typed one.
  const parsed = parseNumber(text, { decimalSeparator: '.' })
  if (parsed.status === 'valid' && parsed.canonical !== null) return engine.focus(engine.initial(toCanonical(stripTrailingZeros(parsed.canonical)))).state
  return engine.input(engine.focus(engine.initial()).state, text).state
}

export function useNumericKeypad(options: UseNumericKeypadOptions = {}): NumericKeypadState {
  const env = useNumericEnvironment(options)
  const { layout = 'phone', currency, quickAmounts = [], quickAmountMode = 'set', disabled = false } = options
  const record = currency === undefined ? null : requireCurrency(currency)
  const attached = useRef<HTMLInputElement | null>(null)
  const driven = (): HTMLInputElement | null => attached.current ?? (options.target && 'current' in options.target ? options.target.current : options.target) ?? null
  // The field knows its decimals; when both state them, the stricter one holds.
  const ofField = useFractionDigitsOf(driven)
  const own = options.maxFractionDigits ?? record?.minorDigits
  const fractionDigits = own === undefined || ofField === undefined ? (own ?? ofField) : Math.min(own, ofField)
  const labels = useMemo(() => ({ ...NUMERIC_KEYPAD_LABELS[env.language], ...options.labels }), [env.language, options.labels])
  const hasDecimal = fractionDigits !== 0

  const bound = (value: DecimalInput | undefined) => (value === undefined ? null : toCanonical(decimal(value)))
  const [min, max] = [bound(options.min), bound(options.max)]
  const engine = useMemo(() => createNumericInput({ kind: fractionDigits === 0 ? 'integer' : 'decimal', numerals: env.numerals, transliterate: true, min, max, ...(fractionDigits === undefined ? {} : { maxFractionDigits: fractionDigits }) }), [env.numerals, fractionDigits, min, max])

  const stated = options.value === undefined ? undefined : options.value === null ? null : toCanonical(decimal(options.value))
  const [draft, setDraft] = useState(() => {
    const first = stated === undefined ? (options.defaultValue ?? null) : stated
    return engine.focus(engine.initial(first === null ? null : toCanonical(decimal(first)))).state
  })
  const describe = (state: NumericInputState): string | null => (state.status === 'invalid' && state.error ? numberMessage(state.error, env, engine.display) : null)
  const [message, setMessage] = useState<string | null>(() => describe(draft))
  const [announcement, setAnnouncement] = useState('')
  const [active, setActive] = useState<KeypadKeyId>('1')
  // Two keys can be pressed before React renders once: the state to act on is here.
  const latest = useRef(draft)
  const cell = useRef<{ row: number; col: number } | null>(null)
  const first = useRef(options.defaultValue ?? null)
  const waiting = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(waiting.current), [])

  const adopt = useCallback((next: NumericInputState) => {
    clearTimeout(waiting.current)
    waiting.current = undefined
    latest.current = next
    setDraft(next)
  }, [])

  // New digits or limits, or an owner that states another value (or did not take the last one).
  const seen = useRef(engine)
  useLayoutEffect(() => {
    let next = latest.current
    if (seen.current !== engine) {
      seen.current = engine
      next = next.value === null ? engine.input(engine.focus(engine.initial()).state, next.text).state : engine.focus(engine.initial(next.value)).state
    }
    if (stated !== undefined && !same(stated, next.value)) {
      const own = engine.focus(engine.initial(stated)).state
      // The owner may state a number this keypad does not accept (above `max`): it is shown, with the reason, once.
      if (own.text !== next.text) next = own
    }
    if (next === latest.current) return
    adopt(next)
    setMessage(driven() ? null : describe(next))
    // `describe` and `driven` read the options of this render; a new language alone is not a new number.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adopt, engine, stated, draft])

  const matrix = useMemo(() => keypadMatrix(layout, hasDecimal, quickAmounts.length), [layout, hasDecimal, quickAmounts.length])

  const reset = (): void => {
    const before = latest.current
    const next = engine.focus(engine.initial(stated !== undefined ? stated : first.current === null ? null : toCanonical(decimal(first.current)))).state
    adopt(next)
    setMessage(describe(next))
    if (!same(before.value, next.value)) options.onValueChange?.(next.value === null ? null : decimal(next.value), { key: null, canonical: next.value, text: next.text })
  }

  /** The entry is over: a number still below the minimum is said to be. */
  const settle = (): void => {
    if (waiting.current === undefined) return
    clearTimeout(waiting.current)
    waiting.current = undefined
    setMessage(describe(latest.current))
  }

  const press = (id: KeypadKeyId): void => {
    if (disabled) return
    const el = driven()
    // `:disabled` and not `.disabled`: a field inside <fieldset disabled> is disabled too.
    if (el && (el.matches(':disabled') || el.readOnly)) return

    // type="number" has no caret to act at and cannot show «12.»: focused or not, the keypad keeps its text.
    const editing = el !== null && el.type !== 'number' && isActive(el)
    let base = latest.current
    if (el) {
      const shown = el.value
      if (editing) base = engine.input(engine.focus(engine.initial()).state, shown).state
      else if (shown !== base.text && (shown === '' || base.value === null || !same(readFrom(engine, shown).value, base.value))) base = readFrom(engine, shown)
    }
    const end = base.text.length
    let selection = editing && el.selectionStart !== null ? { start: el.selectionStart, end: el.selectionEnd ?? el.selectionStart } : { start: end, end }

    let next: NumericInputState
    let caret: number
    if (id === 'clear') {
      next = engine.focus(engine.initial()).state
      caret = 0
    } else if (id.startsWith('quick-')) {
      const amount = quickAmounts[Number(id.slice(6))]
      if (amount === undefined) return
      const units = isMoney(amount) ? toDecimalString(amount) : toCanonical(decimal(amount))
      // A sum already above `max` has no value, but it is still what was counted.
      const held = base.value ?? parseNumber(base.text, { decimalSeparator: '.' }).canonical
      const total = quickAmountMode === 'add' && held !== null ? toCanonical(addDecimal(held, units)) : units
      next = engine.focus(engine.initial(toCanonical(stripTrailingZeros(total)))).state
      caret = next.text.length
    } else if (id === 'backspace') {
      const update = engine.delete(base, 'backward', selection)
      ;({ state: next, caret } = update)
    } else {
      // A lone zero is replaced, as on a calculator: 0 then 5 is 5, not 05.
      if (id !== 'decimal' && selection.start === end && base.value === '0' && /^\p{Nd}$/u.test(base.text)) selection = { start: 0, end }
      // The mark before any digit starts «0.», as on a calculator: a field that cannot show «.» would lose it, and «.5» with it.
      const leads = !/\p{Nd}/u.test(base.text.slice(0, selection.start) + base.text.slice(selection.end))
      const text = id === 'decimal' ? `${leads ? transliterateDigits('0', env.numerals) : ''}${NUMBER_SYMBOLS[env.numerals].decimal}` : transliterateDigits(id, env.numerals)
      const update = engine.insert(base, text, selection)
      ;({ state: next, caret } = update)
      const refused = update.rejected !== null || (next.status === 'invalid' && next.error !== null && REFUSED.includes(next.error.code) && base.status !== 'invalid')
      if (refused) {
        const reason = describe(next)
        setMessage(reason)
        setAnnouncement(reason ?? '')
        return
      }
    }

    const before = base.value
    adopt(next)
    // «1» on the way to «150» is not below the minimum yet. A whole amount is entered at once.
    const unfinished = !el && !id.startsWith('quick-') && next.error?.code === 'below-min' && canReach(next.text, min, env.numerals)
    setMessage(el || unfinished ? null : describe(next))
    if (unfinished) waiting.current = setTimeout(settle, PAUSE)
    setAnnouncement(next.text === '' ? labels.empty : grouped(next.text, env.numerals))
    if (el && (next.text !== el.value || el.type === 'number')) writeTo(el, next, caret)
    if (!same(before, next.value)) options.onValueChange?.(next.value === null ? null : decimal(next.value), { key: id, canonical: next.value, text: next.text })
  }

  const keys = useMemo((): KeypadKey[] => {
    const seenKeys = [...new Set(matrix.flat())]
    return seenKeys.map((id): KeypadKey => {
      if (id === 'decimal') return { id, kind: 'decimal', text: NUMBER_SYMBOLS[env.numerals].decimal, name: labels.decimal }
      if (id === 'backspace') return { id, kind: 'backspace', text: '', name: labels.backspace }
      if (id === 'clear') return { id, kind: 'clear', text: labels.clear, name: labels.clear }
      if (!id.startsWith('quick-')) {
        const text = transliterateDigits(id, env.numerals)
        return { id, kind: 'digit', text, name: text }
      }
      const amount = quickAmounts[Number(id.slice(6))] as Money | DecimalInput
      const cash = isMoney(amount) ? amount : null
      // Dollars entered as pounds would be a wrong amount: the money module refuses two currencies, and says how to fix it.
      if (cash && currency !== undefined) compare(cash, money(0, currency))
      // 360 pounds is «360», and 358.50 keeps its zero: half a price is not how money is written.
      const written = cash ? toDecimalString(cash) : (amount as DecimalInput)
      const whole = stripTrailingZeros(written)
      const text = cash && toCanonical(whole).includes('.') ? formatNumber(written, { numerals: env.numerals, minFractionDigits: toDecimalString(cash).split('.')[1]!.length }) : formatNumber(whole, { numerals: env.numerals })
      const sign = quickAmountMode === 'add' ? '+' : ''
      return { id, kind: 'quick', text: `${sign}${text}`, name: cash ? `${sign}${formatMoney(cash, { locale: env.language === 'ar' ? 'ar-EG' : 'en-US', numerals: env.messageNumerals })}` : `${sign}${text}` }
    })
  }, [matrix, env.numerals, env.messageNumerals, env.language, labels, quickAmounts, quickAmountMode, currency])

  const current = keys.some((key) => key.id === active) ? active : '1'

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (disabled || event.nativeEvent.isComposing) return
    const from = (event.target as Element).closest<HTMLElement>('[data-key]')?.dataset.key as KeypadKeyId | undefined
    if (from === undefined) return
    const move = keypadMove(matrix, from, cell.current, event)
    if (move) {
      event.preventDefault()
      cell.current = move.cell
      event.currentTarget.querySelector<HTMLElement>(`[data-key='${move.key}']`)?.focus()
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const typed = keypadTyped(event.key, hasDecimal)
    if (typed === null) return
    event.preventDefault()
    press(typed)
  }

  const getKeyProps = (id: KeypadKeyId, own?: ButtonProps): ButtonProps => {
    const key = keys.find((k) => k.id === id)
    return mergeProps(own as Record<string, unknown> | undefined, {
      type: 'button',
      'data-key': id,
      // One tab stop; the arrow keys move between keys.
      tabIndex: id === current ? 0 : -1,
      'aria-label': key && key.name !== key.text ? key.name : undefined,
      disabled: disabled || undefined,
      // The input keeps its focus and its caret, and a device keeps its keyboard as it is.
      onMouseDown: (event: MouseEvent) => event.preventDefault(),
      onFocus: () => setActive(id),
      onClick: () => press(id),
    }) as ButtonProps
  }

  const attach = useCallback((node: HTMLInputElement | null) => void (attached.current = node), [])
  const inputRef = useMergedRefs<HTMLInputElement>(attach)

  return {
    keys,
    getKeyProps,
    getKeypadProps: () => ({
      role: 'group',
      'aria-label': options.label ?? labels.keypad,
      onKeyDown,
      onBlur: (event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) settle()
      },
    }),
    getInputProps: (own) => ({ ...own, ref: inputRef, inputMode: 'none' }),
    press,
    reset,
    value: draft.value === null ? null : decimal(draft.value),
    display: grouped(draft.text, env.numerals),
    zero: formatNumber(0, { numerals: env.numerals, minFractionDigits: record?.minorDigits ?? 0 }),
    unit: record ? (env.language === 'ar' ? plainArabicSymbol(record.symbol.ar) : record.symbol.en) : null,
    message,
    announcement,
    labels,
  }
}

/** Whether more digits could still bring the entry to `min`: after the decimal mark the whole part no longer grows. */
function canReach(text: string, min: string | null, numerals: UseNumericKeypadOptions['numerals'] & string): boolean {
  const [whole = '', decimals] = text.split(NUMBER_SYMBOLS[numerals].decimal)
  if (decimals === undefined || min === null) return true
  return compareDecimal(addDecimal(transliterateDigits(whole, 'latn') || '0', '1'), min) > 0
}

/** Groups the whole part of an unfinished number without touching the rest: «1250.» → «1,250.». */
function grouped(text: string, numerals: UseNumericKeypadOptions['numerals'] & string): string {
  const match = /^(-?)(\p{Nd}+)(\P{Nd}\p{Nd}*)?$/u.exec(text)
  if (!match) return text
  const whole = transliterateDigits(match[2] as string, 'latn')
  return `${match[1]}${formatNumber(whole, { numerals })}${match[3] ?? ''}`
}
