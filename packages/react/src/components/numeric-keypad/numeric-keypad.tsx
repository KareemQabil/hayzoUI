/**
 * NumericKeypad — atomic.numeric-keypad@0.1.0. Contract: ./contract.ts. A thin shell over useNumericKeypad.
 *
 *   <NumericKeypad label="المبلغ" />                          holds and shows the number itself
 *   <CurrencyField ref={amount} label="المبلغ" />
 *   <NumericKeypad label="لوحة المبلغ" target={amount} />     types into that field
 *
 * The keys sit in `dir="ltr"` on purpose: see ./keypad-layout.ts for why the order is never mirrored.
 */
import { useEffect, useId, useRef, type Ref } from 'react'
import { toCanonical } from '@hayzo/arabic/number'
import { MixedText } from '../../internal/mixed-text'
import { mergeProps, type RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/numeric-keypad/numeric-keypad.css'
import { useNumericKeypad, type KeypadKey, type UseNumericKeypadOptions } from './use-numeric-keypad'

interface NumericKeypadOwnProps extends Omit<UseNumericKeypadOptions, 'locale' | 'numerals' | 'label'> {
  /** Names the keypad. Shown above the number when the keypad holds it. */
  label: string
  size?: 'sm' | 'md' | 'lg'
  /** Submits the number the keypad holds as an ASCII decimal string. */
  name?: string
  ref?: Ref<HTMLDivElement>
}
export type NumericKeypadProps = NumericKeypadOwnProps & RootDomProps<'div', NumericKeypadOwnProps>

/** Points left in both directions: it removes the digit at the right end of a number that is written left to right. */
const Backspace = () => (
  <svg data-slot="key-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7Zm2.5 4.5 5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export function NumericKeypad({ target, value, defaultValue, onValueChange, layout, currency, maxFractionDigits, min, max, quickAmounts, quickAmountMode, disabled = false, label, labels, size = 'md', name, ref, ...rest }: NumericKeypadProps) {
  useExperience() // a component needs its scope: outside one it would be unstyled
  const labelId = useId()
  const keypad = useNumericKeypad({ target, value, defaultValue, onValueChange, layout, currency, maxFractionDigits, min, max, quickAmounts, quickAmountMode, disabled, labels })
  const { role, onKeyDown, onBlur } = keypad.getKeypadProps()
  const holds = target === undefined
  const hidden = useRef<HTMLInputElement>(null)
  const { reset } = keypad
  const onReset = useRef(reset)
  useEffect(() => void (onReset.current = reset))
  // A form does not reset a hidden input: without this the next sale would start from the last one's cash.
  useEffect(() => {
    const doc = hidden.current?.ownerDocument
    if (!doc) return
    const listen = (event: Event) => {
      if (!event.defaultPrevented && hidden.current?.form && event.target === hidden.current.form) onReset.current()
    }
    doc.addEventListener('reset', listen)
    return () => doc.removeEventListener('reset', listen)
  }, [holds, name])
  const quick = keypad.keys.filter((key) => key.kind === 'quick')
  const main = keypad.keys.filter((key) => key.kind !== 'quick')
  const button = (key: KeypadKey) => (
    <button key={key.id} {...keypad.getKeyProps(key.id)} data-slot="key" data-kind={key.kind}>
      {key.kind === 'backspace' ? <Backspace /> : key.text}
    </button>
  )
  return (
    <div {...mergeProps(rest as Record<string, unknown>, { onKeyDown, onBlur })} ref={ref} data-hz="numeric-keypad" data-size={size} data-disabled={disabled ? '' : undefined} role={role} aria-labelledby={labelId}>
      {holds ? (
        <>
          <div data-slot="label" id={labelId}>
            <MixedText text={label} />
          </div>
          {/* Not an <output>: a form reset replaces the children of one with text, and the number would stop updating. */}
          <div role="status" data-slot="display" aria-labelledby={labelId} data-empty={keypad.display === '' ? '' : undefined}>
            {keypad.display === '' ? (
              <>
                <bdi data-slot="value" dir="ltr" aria-hidden="true">{keypad.zero}</bdi>
                <VisuallyHidden>{keypad.labels.empty}</VisuallyHidden>
              </>
            ) : (
              <bdi data-slot="value" dir="ltr">{keypad.display}</bdi>
            )}
            {keypad.unit ? <bdi data-slot="unit">{keypad.unit}</bdi> : null}
          </div>
          {name ? <input ref={hidden} type="hidden" name={name} value={keypad.value ? toCanonical(keypad.value) : ''} disabled={disabled} /> : null}
        </>
      ) : (
        <VisuallyHidden id={labelId}>{label}</VisuallyHidden>
      )}
      <div data-slot="keys" dir="ltr">
        {quick.length > 0 ? (
          <div data-slot="quick" role="group" aria-label={keypad.labels.quickAmounts}>
            {quick.map(button)}
          </div>
        ) : null}
        {main.map(button)}
      </div>
      <p data-slot="message" aria-live="polite">
        {keypad.message}
      </p>
      {/* The number is shown in a field that may not have the focus: say it here. */}
      {holds ? null : <VisuallyHidden data-slot="status" role="status">{keypad.message ? '' : keypad.announcement}</VisuallyHidden>}
    </div>
  )
}
