/**
 * Progress — atomic.progress@0.1.0. Contract: ./contract.ts (PROGRESS_CONTRACT).
 *
 *   <Progress label="رفع الملفات" value={45} />      // «٤٥٪», filling from the start of the line
 *   <Progress label="رفع الملفات" />                 // no value: indeterminate
 *
 * The fill is a logical size, so it grows from the right in Arabic and from the left in English with nothing to set.
 * The figure and its percent sign are one isolated unit in the scope's numerals: it cannot be torn apart by the text
 * around it, and assistive technology hears the same figure (`aria-valuetext`).
 *
 * Root passthrough: `ref` goes to the role="progressbar" element; `className`, `style`, `id`, `data-*` to the root.
 */
import { type ReactNode, type Ref } from 'react'
import { hasMessage, useFieldIds } from '../../behavior/field'
import { displayNumerals, pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/progress/progress.css'
import { messageText } from '../../internal/message-text'
import { ToneIcon } from '../alert/tone-icon'
import { readProgress, type ProgressReading } from './progress-value'

export const PROGRESS_LABELS = { ar: { indeterminate: 'جارٍ التنفيذ' }, en: { indeterminate: 'In progress' } } as const
export type ProgressLabels = { indeterminate: string }
export type ProgressSize = 'sm' | 'md' | 'lg'

interface ProgressOwnProps {
  /** What is progressing. It names the bar. */
  label: ReactNode
  /** `null` or nothing: the length of the work is unknown. Values outside `min … max` are clamped. */
  value?: number | null
  /** Default 0. */
  min?: number
  /** Default 100. */
  max?: number
  /** Digits after the decimal point of the percentage. Default 0; the figure is always rounded down. */
  fractionDigits?: number
  /** Another way to say the value: «٣ من ٥ ملفات». Receives the numbers and the built-in text; also what is spoken. */
  formatValue?: (reading: ProgressReading) => string
  /** Default true. When false the value is still spoken. */
  showValue?: boolean
  size?: ProgressSize
  description?: ReactNode
  /** The work stopped, and why. Marks the bar and shows the message. */
  error?: ReactNode
  labels?: Partial<ProgressLabels>
  ref?: Ref<HTMLDivElement>
}
export type ProgressProps = ProgressOwnProps & RootDomProps<'div', ProgressOwnProps>

export function Progress({ label, value, min, max, fractionDigits, formatValue, showValue = true, size = 'md', description, error, labels, id, ref, ...rest }: ProgressProps) {
  const experience = useExperience()
  const copy: ProgressLabels = { ...pickLabels<ProgressLabels>(experience.locale, PROGRESS_LABELS), ...labels }
  const ids = useFieldIds(id)
  const reading = readProgress(value, { min, max, fractionDigits, numerals: displayNumerals(experience) })
  const known = reading.percent !== null
  const custom = known ? formatValue?.(reading) : undefined
  const failed = hasMessage(error)
  const described = [failed ? ids.error : null, hasMessage(description) ? ids.description : null].filter(Boolean).join(' ')
  return (
    <div {...rest} id={id} data-hz="progress" data-size={size} data-invalid={failed ? '' : undefined} data-state={!known ? 'indeterminate' : reading.value === reading.max ? 'complete' : 'progressing'}>
      <div data-slot="header">
        <span data-slot="label" id={ids.label}>
          {messageText(label)}
        </span>
        {known && showValue ? (
          // aria-hidden: the bar already speaks this text. The default figure is one left-to-right unit, sign included.
          <span data-slot="value" aria-hidden="true">
            {custom === undefined ? <bdi dir="ltr">{reading.text}</bdi> : messageText(custom)}
          </span>
        ) : null}
      </div>
      <div
        data-slot="track"
        ref={ref}
        id={ids.control}
        role="progressbar"
        aria-labelledby={ids.label}
        aria-describedby={described || undefined}
        aria-valuemin={known ? reading.min : undefined}
        aria-valuemax={known ? reading.max : undefined}
        aria-valuenow={reading.value ?? undefined}
        aria-valuetext={known ? (custom ?? reading.text) : failed ? undefined : copy.indeterminate}
      >
        <div data-slot="range" style={known ? { inlineSize: `${reading.percent}%` } : undefined} />
      </div>
      {failed ? (
        <div data-slot="error" id={ids.error} role="alert">
          <ToneIcon tone="danger" data-slot="error-icon" />
          <span>{messageText(error)}</span>
        </div>
      ) : null}
      {hasMessage(description) ? (
        <div data-slot="description" id={ids.description}>
          {messageText(description)}
        </div>
      ) : null}
    </div>
  )
}
