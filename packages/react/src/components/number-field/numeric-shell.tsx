/**
 * The markup the four numeric components share: label, control row, messages, suggestions, help text. No logic —
 * everything comes from the prop-getters of the field. Internal.
 */
import type { ComponentPropsWithoutRef, ReactNode, Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { MixedText } from '../../internal/mixed-text'
import { RequiredMark } from '../../internal/required-mark'
import { VisuallyHidden } from '../../internal/visually-hidden'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/number-field/number-field.css'
import type { NumericField, NumericFieldOptions } from './use-numeric-core'

/** Props every numeric component takes besides its value. Environment options come from the scope, never from props. */
export interface NumericShellProps extends Omit<NumericFieldOptions, 'locale' | 'numerals' | 'direction' | 'inputRef' | 'scheduler' | 'description'> {
  label: ReactNode
  description?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  /** A button that empties the field, shown while there is something to empty. */
  clearable?: boolean
  placeholder?: string
  /** The `<input>`. */
  ref?: Ref<HTMLInputElement>
}

/** Native input attributes a component does not declare: they go to the `<input>`. */
export type NumericInputAttributes<Own> = Omit<ComponentPropsWithoutRef<'input'>, keyof Own | 'dir' | 'children' | 'type' | 'inputMode' | 'min' | 'max' | 'step' | 'value' | 'defaultValue' | 'size'>

const ROOT = /^(?:className|style|hidden|data-.*)$/

/** `className`, `style`, `hidden` and `data-*` belong to the root; every other attribute describes the control. */
function splitAttributes(rest: Record<string, unknown>): { root: Record<string, unknown>; input: Record<string, unknown> } {
  const root: Record<string, unknown> = {}
  const input: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(rest)) (ROOT.test(name) ? root : input)[name] = value
  return { root, input }
}

/** A string may mix scripts («المبلغ بال USD»); a node is rendered as given. */
const text = (node: ReactNode): ReactNode => (typeof node === 'string' ? <MixedText text={node} /> : node)

const Glyph = ({ d }: { d: string }) => (
  <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

export interface NumericShellInnerProps {
  name: 'number-field' | 'currency-field' | 'percent-field' | 'quantity-field'
  field: NumericField
  label: ReactNode
  /** Text after the label for assistive technology only (the currency). */
  hiddenLabel?: string
  description?: ReactNode
  size?: 'sm' | 'md' | 'lg'
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  clearable: boolean
  stepButtons: boolean
  id?: string
  /** Goes after the input in the document; the recipe places it by language. */
  affix?: ReactNode
  /** Unit written after every suggested reading. */
  suggestionUnit?: ReactNode
  rest: Record<string, unknown>
}

export function NumericShell({ name, field, label, hiddenLabel, description, size = 'md', required, disabled, readOnly, clearable, stepButtons, id, affix, suggestionUnit, rest }: NumericShellInnerProps) {
  const { root, input } = splitAttributes(rest)
  const { labels } = field
  const { id: labelId, htmlFor } = field.getLabelProps()
  const hidden = field.getHiddenInputProps()
  const hasError = field.error !== null
  const quiet = !hasError && field.notice === null
  return (
    <div {...root} id={id} data-hz={name} data-numeric-field="" data-size={size} data-steppers={stepButtons ? '' : undefined} data-invalid={field.invalid ? '' : undefined} data-disabled={disabled ? '' : undefined} data-readonly={readOnly ? '' : undefined}>
      <label data-slot="label" htmlFor={htmlFor}>
        <span id={labelId}>{text(label)}</span>
        {hiddenLabel ? <VisuallyHidden>{` (${hiddenLabel})`}</VisuallyHidden> : null}
        {/* The space is part of the name: "Weight (required)". */}
        <RequiredMark required={required} text={labels.required} />
      </label>
      <div data-slot="control">
        {stepButtons ? (
          <button {...field.getDecrementButtonProps()} data-slot="decrement">
            <Glyph d="M5 10h10" />
          </button>
        ) : null}
        <input {...field.getInputProps(input)} data-slot="input" />
        {affix}
        {clearable && field.text !== '' && !disabled && !readOnly ? (
          <button {...field.getClearButtonProps()} data-slot="clear">
            <Glyph d="M6 6l8 8M14 6l-8 8" />
          </button>
        ) : null}
        {stepButtons ? (
          <button {...field.getIncrementButtonProps()} data-slot="increment">
            <Glyph d="M5 10h10M10 5v10" />
          </button>
        ) : null}
      </div>
      {/* Always there, so what appears inside is announced; out of the layout while it has nothing to show. */}
      <div {...field.getMessagesProps()} data-slot="messages" data-quiet={quiet ? '' : undefined}>
        {hasError ? (
          <p {...field.getErrorProps()} data-slot="error">
            <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span>{field.errorCode === null ? text(field.error) : field.error}</span>
          </p>
        ) : null}
        {field.notice !== null ? <p data-slot="notice">{field.notice}</p> : null}
        {field.announcement !== null ? <VisuallyHidden>{field.announcement}</VisuallyHidden> : null}
      </div>
      {field.suggestions.length > 0 ? (
        <div {...field.getSuggestionsProps()} data-slot="suggestions">
          <span data-slot="suggestions-label">{labels.suggestions}</span>
          {field.suggestions.map((s) => (
            <button key={s.key} type="button" data-slot="suggestion" onClick={s.choose}>
              <bdi dir="ltr">{s.text}</bdi>
              {suggestionUnit ? <> {suggestionUnit}</> : null} <span data-slot="suggestion-meaning">{s.meaning}</span>
            </button>
          ))}
        </div>
      ) : null}
      {hasMessage(description) ? (
        <p {...field.getDescriptionProps()} data-slot="description">
          {text(description)}
        </p>
      ) : null}
      {hidden ? <input {...hidden} /> : null}
    </div>
  )
}
