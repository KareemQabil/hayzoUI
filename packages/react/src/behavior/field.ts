/**
 * F2 behavior primitive: field. Wires a control to its label, description and error — ids and ARIA only.
 *
 * Contract
 *   - The label is a real <label for>, so clicking it focuses the control and it is the accessible name.
 *   - aria-describedby lists the error first (when present), then the description: the reason comes before the hint.
 *   - aria-invalid when there is an error message, or when the owner says `invalid` explicitly (the reason is then
 *     shown elsewhere, e.g. a form-level summary). An error message always implies invalid.
 *   - Required uses the native `required` attribute (implies aria-required) — no extra ARIA.
 */
import { useId } from 'react'

export interface FieldIds {
  control: string
  label: string
  description: string
  error: string
}

export function fieldIds(base: string): FieldIds {
  return { control: `${base}-control`, label: `${base}-label`, description: `${base}-description`, error: `${base}-error` }
}

export function useFieldIds(id?: string): FieldIds {
  const auto = useId().replace(/:/g, '')
  return fieldIds(id ?? `hz-${auto}`)
}

export interface FieldAriaInput {
  ids: FieldIds
  hasDescription: boolean
  hasError: boolean
  /** Explicit invalid state without a message of its own. `hasError` implies it. */
  invalid?: boolean
}

/** Whether a ReactNode-like message prop holds something to render (`undefined`, `null`, `false` and `''` do not). */
export function hasMessage(message: unknown): boolean {
  return message !== undefined && message !== null && message !== false && message !== ''
}

/** Pure: the ARIA a control carries for a given field state. */
export function fieldControlAria({ ids, hasDescription, hasError, invalid = false }: FieldAriaInput): { id: string; 'aria-describedby'?: string; 'aria-invalid'?: true } {
  const described = [hasError ? ids.error : null, hasDescription ? ids.description : null].filter(Boolean).join(' ')
  return { id: ids.control, 'aria-describedby': described || undefined, 'aria-invalid': hasError || invalid ? true : undefined }
}
