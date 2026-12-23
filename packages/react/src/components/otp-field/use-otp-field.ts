/**
 * useOtpField — a one-time code in one `<input>` per character, always left to right.
 *
 *   const otp = useOtpField({ onComplete: verify })
 *   <label {...otp.getLabelProps()}>رمز التحقق</label>
 *   <div {...otp.getGroupProps()}>
 *     {otp.cells.map((cell) => <input key={cell.index} {...otp.getInputProps(cell.index)} />)}
 *   </div>
 *
 * Digits of any system, paste across the cells, Backspace, arrows and completion are `@hayzo/headless/otp`; this is
 * the wiring to the DOM.
 */
import { useRef, useState, type ChangeEvent, type ClipboardEvent, type ComponentPropsWithRef, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { format } from '@hayzo/arabic/messages'
import { createOtp, describeOtpCell, describeOtpRejection, otpInputHints, type OtpCell, type OtpOptions, type OtpRejectCode, type OtpState, type OtpTransition } from '@hayzo/headless/otp'
import { mergeRefs } from '../../internal/props'
import { useControllableState } from '../../platform/controllable'
import { controlProps, useFieldChrome, useFieldSettings, useFormReset, type FieldChromeOptions, type FieldSettingsOptions, type FieldValidation, type MergedRef } from '../../internal/field-kit'

export const OTP_FIELD_LABELS = { ar: { required: 'مطلوب' }, en: { required: 'required' } } as const

export interface OtpFieldLabels {
  required: string
}

export type OtpFieldCell = OtpCell

export interface UseOtpFieldOptions extends FieldChromeOptions, FieldSettingsOptions, OtpOptions {
  /** The complete code in ASCII, or null while a cell is empty. Controlled when it is not undefined. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
  /** Every cell is filled: verify the code. Called again when a complete code is edited into another one. */
  onComplete?: (code: string) => void
  /** When the built-in message (required, incomplete) appears. Default `blur`: when focus leaves the whole group. */
  validateOn?: Exclude<FieldValidation, 'change'>
  /** Submits the code through `getHiddenInputProps`. */
  name?: string
}

export interface UseOtpFieldResult {
  value: string | null
  /** One entry per cell, left to right: render an `<input>` for each. */
  cells: readonly OtpFieldCell[]
  /** Why the last character or paste was refused, until something is accepted; an empty string otherwise. */
  rejection: string
  errorMessage: ReactNode
  invalid: boolean
  /** Empties the cells and focuses the first: after a wrong code, for example. */
  clear: () => void
  getGroupProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getInputProps: (index: number, props?: ComponentPropsWithRef<'input'>) => ComponentPropsWithRef<'input'>
  /** Keep the element mounted while the text is empty: a live region has to exist before it changes. */
  getRejectionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getLabelProps: (props?: ComponentPropsWithRef<'label'>) => ComponentPropsWithRef<'label'>
  getDescriptionProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getErrorProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  getNoticeProps: (props?: HTMLAttributes<HTMLElement>) => HTMLAttributes<HTMLElement>
  /** For native form submission: `<input {...otp.getHiddenInputProps()} />`, only useful with `name`. */
  getHiddenInputProps: () => ComponentPropsWithRef<'input'>
}

const orNull = (text: string | null | undefined) => (text === '' ? null : text)

/**
 * The characters an input event brought into a cell that showed `shown`. The event says so itself when it was typed;
 * autofill does not, and hands over the cell's whole value: the full code, or the old character with new ones beside it.
 */
function insertedText(event: InputEvent, value: string, shown: string, length: number): string {
  if (typeof event.data === 'string' && event.inputType?.startsWith('insert')) return event.data
  if (shown === '' || value.length >= Math.max(2, length)) return value
  return value.startsWith(shown) ? value.slice(shown.length) : value.endsWith(shown) ? value.slice(0, -shown.length) : value
}

export function useOtpField(options: UseOtpFieldOptions = {}): UseOtpFieldResult {
  const { value: valueProp, defaultValue, onValueChange, onComplete, length, type, paste, validateOn = 'blur' } = options
  const settings = useFieldSettings(options)
  const { language, numerals } = settings
  const config: OtpOptions = { length, type, paste }
  const engine = createOtp(config)
  const hints = otpInputHints(config)
  const initial = orNull(defaultValue) ?? null

  const [value, setValue] = useControllableState<string | null>(orNull(valueProp), initial, onValueChange ? (next) => onValueChange(next) : undefined)
  const [state, setState] = useState<OtpState>(() => engine.fromValue(value))
  const [seen, setSeen] = useState(value)
  const [rejected, setRejected] = useState<OtpRejectCode | null>(null)
  const [reveal, setReveal] = useState(false)

  let current = state
  if (state.cells.length !== engine.length) {
    // `length` changed: keep what fits.
    current = engine.fromValue(state.cells.slice(0, engine.length).join('') || null)
    setState(current)
  }
  if (value !== seen) {
    setSeen(value)
    if (engine.code(current) !== value) {
      current = engine.fromValue(value)
      setState(current)
    }
  }
  // Two events can arrive before a render (a keyboard that sends key and input): the second sees the first's result.
  const latest = useRef(current)
  latest.current = current

  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const first = useRef<HTMLInputElement | null>(null)
  const code = engine.code(current)
  const empty = current.cells.every((cell) => cell === null)
  const problem = code !== null ? null : empty ? (options.required ? format('required', undefined, { locale: language, numerals }) : null) : format('too-short', { min: engine.length }, { locale: language, numerals })
  const chrome = useFieldChrome(options, { error: reveal && validateOn === 'blur' ? problem : null })

  const run = ({ state: next, effects }: OtpTransition) => {
    const changed = next !== latest.current
    const started = latest.current.cells.every((cell) => cell === null)
    latest.current = next
    if (changed) {
      setState(next)
      setValue(engine.code(next), undefined)
      if (started || engine.code(next) !== null) setReveal(false)
    }
    let refused: OtpRejectCode | null = null
    for (const effect of effects) {
      if (effect.type === 'focus') inputs.current[effect.index]?.focus()
      else if (effect.type === 'complete') onComplete?.(effect.code)
      else refused = effect.code
    }
    if (refused !== null || changed) setRejected(refused)
  }
  const clear = () => {
    run(engine.clear(latest.current))
    inputs.current[0]?.focus()
  }
  useFormReset(first, () => {
    const next = engine.fromValue(initial)
    latest.current = next
    setState(next)
    setValue(engine.code(next), undefined)
    setReveal(false)
    setRejected(null)
  })

  const editable = !options.disabled && !options.readOnly
  const cells = engine.cells(current, { numerals })
  const refs = useCellRefs(inputs, first)

  return {
    value: code,
    cells,
    rejection: rejected === null ? '' : describeOtpRejection(rejected, { language, type }),
    errorMessage: chrome.errorMessage,
    invalid: chrome.invalid,
    clear,
    getGroupProps: (props) => ({
      ...props,
      role: 'group',
      // Always left to right: a code is read as it was sent, in an Arabic interface too.
      dir: hints.dir,
      'aria-labelledby': [chrome.ids.label, props?.['aria-labelledby']].filter(Boolean).join(' '),
      'aria-describedby': [chrome.control['aria-describedby'], props?.['aria-describedby']].filter(Boolean).join(' ') || undefined,
      onBlur: (event) => {
        props?.onBlur?.(event)
        if (event.currentTarget.contains(event.relatedTarget)) return
        // The window lost focus, not the field: the person went to read the code in their messages.
        const page = event.currentTarget.ownerDocument
        if (page.activeElement === event.target && !page.hasFocus()) return
        setReveal(problem !== null)
      },
    }),
    getInputProps: (index, props) => {
      const cell = cells[index]
      const { 'aria-describedby': _group, ...control } = chrome.control
      return controlProps(props, {
        ...control,
        id: index === 0 ? chrome.ids.control : `${chrome.ids.control}-${index + 1}`,
        type: 'text',
        'aria-label': describeOtpCell(index, engine.length, { language, numerals }),
        // Only the first cell offers the code from the message: with every cell offering it, it is offered six times.
        autoComplete: index === 0 ? hints.autoComplete : 'off',
        inputMode: hints.inputMode,
        autoCapitalize: hints.autoCapitalize,
        // Not 1: autofill and some keyboards deliver the whole code into the focused cell.
        maxLength: hints.maxLength + 1,
        tabIndex: cell?.tabStop ? 0 : -1,
        value: cell?.display ?? '',
        onFocus: (event: FocusEvent<HTMLInputElement>) => {
          run(engine.focus(latest.current, index))
          // The engine keeps focus from going past the first empty cell; when it is there already it asks for nothing.
          if (latest.current.focused === index) event.currentTarget.select()
          else inputs.current[latest.current.focused]?.focus()
        },
        onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
          const { key, altKey: alt, ctrlKey: ctrl, metaKey: meta, shiftKey: shift } = event
          if (!editable && (key === 'Backspace' || key === 'Delete')) return
          const result = engine.key(latest.current, { key, alt, ctrl, meta, shift })
          if (!result.handled) return
          event.preventDefault()
          run(result)
        },
        onChange: (event: ChangeEvent<HTMLInputElement>) => {
          const next = event.currentTarget.value
          if (next === '') return run(engine.reduce(latest.current, { type: 'delete' }))
          run(engine.input(latest.current, insertedText(event.nativeEvent as InputEvent, next, cell?.display ?? '', engine.length)))
        },
        onPaste: (event: ClipboardEvent<HTMLInputElement>) => {
          event.preventDefault()
          if (editable) run(engine.paste(latest.current, event.clipboardData.getData('text')))
        },
      }, refs(index), { spellCheck: false })
    },
    getRejectionProps: (props) => ({ ...props, id: chrome.ids.notice, role: 'status', 'aria-live': 'polite', 'aria-atomic': true }),
    getLabelProps: chrome.getLabelProps,
    getDescriptionProps: chrome.getDescriptionProps,
    getErrorProps: chrome.getErrorProps,
    getNoticeProps: chrome.getNoticeProps,
    getHiddenInputProps: () => ({ type: 'hidden', name: options.name, value: code ?? '', disabled: options.disabled }),
  }
}

/** One stable merged ref per cell. */
function useCellRefs(inputs: { current: (HTMLInputElement | null)[] }, first: { current: HTMLInputElement | null }): (index: number) => MergedRef {
  const cache = useRef(new Map<number, { theirs: Ref<unknown> | undefined; merged: ReturnType<MergedRef> }>())
  return (index) => (theirs) => {
    const cached = cache.current.get(index)
    if (cached && cached.theirs === theirs) return cached.merged
    const own = (node: unknown) => {
      inputs.current[index] = node as HTMLInputElement | null
      if (index === 0) first.current = node as HTMLInputElement | null
    }
    const merged = mergeRefs<unknown>(own, theirs)
    cache.current.set(index, { theirs, merged })
    return merged
  }
}
