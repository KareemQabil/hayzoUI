/**
 * DateField — atomic.date-field@0.1.0. Contract: ./contract.ts (DATE_FIELD_CONTRACT).
 * A labelled date typed in three parts. All behaviour is useDateField; this file is markup and wiring.
 *
 * Root passthrough: `className`, `style`, `id`, `title`, `hidden`, `data-*` and event handlers go to the root;
 * `aria-*` goes to the group of parts and every other attribute (`autoFocus`, `form`, `enterKeyHint`, …) to the
 * parts themselves. `ref` is the first part.
 */
import { useImperativeHandle, useRef, type ComponentPropsWithoutRef, type ReactNode, type Ref } from 'react'
import type { CalendarId, DateSegment } from '@hayzo/arabic/date'
import { hasMessage } from '../../behavior/field'
import { mergeProps } from '../../internal/props'
import { RequiredMark } from '../../internal/required-mark'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/date-field/date-field.css'
import { otherCalendar } from '../calendar/date-environment'
import { useDateField, type DateFieldLabels, type UseDateFieldOptions, type UseDateFieldReturn } from './use-date-field'

type FromScope = 'locale' | 'direction' | 'numerals' | 'region' | 'hasDescription' | 'firstDayOfWeek' | 'weekend'

export interface DateFieldOwnProps extends Omit<UseDateFieldOptions, FromScope | 'error'> {
  label: ReactNode
  description?: ReactNode
  /** The app's own message. It takes the place of the field's, and makes it invalid. */
  error?: ReactNode
  /** Calendars the user may type in. With two of them the calendar name in the field is a button. */
  calendars?: readonly CalendarId[]
  /** Show the date in both calendars under the field: «٧ رجب ١٤٤٨ هـ — ١٦ ديسمبر ٢٠٢٦ م». */
  dualDisplay?: boolean
  /** Submits the ISO date with a form under this name. */
  name?: string
  /** `bday` is spread over the three parts (`bday-day`, …) in the Gregorian calendar. */
  autoComplete?: string
  /** Content at the inline end of the control, such as a button that opens a calendar. */
  suffix?: ReactNode
  labels?: Partial<DateFieldLabels>
  ref?: Ref<HTMLInputElement>
}

export type DateFieldProps = DateFieldOwnProps & Omit<ComponentPropsWithoutRef<'input'>, keyof DateFieldOwnProps | 'dir' | 'children' | 'type' | 'size'>

const TO_ROOT = /^(className|style|title|hidden|lang|translate|data-.+|on[A-Z].*)$/

/** Splits unknown attributes between the root, the group (`aria-*`) and the inputs. */
function splitAttributes(rest: Record<string, unknown>): { root: Record<string, unknown>; group: Record<string, unknown>; input: Record<string, unknown> } {
  const out = { root: {}, group: {}, input: {} } as Record<'root' | 'group' | 'input', Record<string, unknown>>
  for (const [name, value] of Object.entries(rest)) out[TO_ROOT.test(name) ? 'root' : name.startsWith('aria-') ? 'group' : 'input'][name] = value
  return out
}

const idList = (...ids: unknown[]) => ids.filter(Boolean).join(' ') || undefined

export function DateField(props: DateFieldProps) {
  useExperience() // must render inside a scope: direction and tokens come from it, never from a prop
  const {
    label, description, error, calendars, dualDisplay = false, name, autoComplete, suffix, ref, id,
    value, defaultValue, onValueChange, calendar, defaultCalendar, onCalendarChange, min, max, isDateUnavailable,
    required, disabled, readOnly, invalid, today, labels,
    ...rest
  } = props
  const hasDescription = hasMessage(description)
  const field = useDateField({ value, defaultValue, onValueChange, calendar, defaultCalendar, onCalendarChange, min, max, isDateUnavailable, required, disabled, readOnly, invalid, today, labels, error, hasDescription, id })
  const { root, group, input } = splitAttributes(rest)
  const { autoFocus, ...shared } = input
  const first = useRef<HTMLInputElement>(null)
  // Which part is first follows the language, and the language may change while the field is mounted.
  useImperativeHandle(ref, () => first.current as HTMLInputElement, [field.segments[0]?.segment])

  const own = field.getGroupProps()
  const complete = autoComplete === 'bday' && field.calendar === 'gregory'
  const { question } = field
  // The question is its own message: the reason once, with the answers beside it.
  const message: ReactNode = hasMessage(error) ? error : question ? null : field.issue?.message
  const questionId = hasMessage(error) ? `${field.ids.error}-question` : field.ids.error
  const switchable = calendars !== undefined && calendars.length > 1

  return (
    <div {...root} id={id} data-hz="date-field" data-invalid={field.invalid ? '' : undefined} data-disabled={disabled ? '' : undefined} data-readonly={readOnly ? '' : undefined}>
      <label data-slot="label" {...field.getLabelProps()}>
        {label}
        <RequiredMark required={required} text={field.labels.required} />
      </label>
      <div data-slot="control">
        <div
          data-slot="segments"
          {...mergeProps(group, own)}
          aria-labelledby={group['aria-label'] === undefined ? idList(group['aria-labelledby'] ?? own['aria-labelledby']) : undefined}
          aria-describedby={idList(own['aria-describedby'], group['aria-describedby'])}
        >
          {field.segments.map(({ segment }, index) => (
            <Part key={segment} field={field} segment={segment} separated={index > 0} input={shared} autoFocus={index === 0 && autoFocus === true} autoComplete={complete ? `bday-${segment}` : 'off'} firstRef={index === 0 ? first : undefined} />
          ))}
        </div>
        {switchable ? (
          <button type="button" data-slot="calendar" data-switch="" disabled={disabled} aria-label={field.calendar === 'gregory' ? field.labels.switchToHijri : field.labels.switchToGregorian} onClick={() => field.setCalendar(otherCalendar(field.calendar))}>
            {field.calendar === 'gregory' ? field.labels.gregorian : field.labels.hijri}
          </button>
        ) : field.calendar === 'gregory' ? null : (
          <span data-slot="calendar">{field.labels.hijri}</span>
        )}
        {suffix === undefined || suffix === null ? null : <span data-slot="suffix">{suffix}</span>}
      </div>
      {name === undefined ? null : <input {...field.getHiddenInputProps(name)} form={shared.form as string | undefined} />}
      {dualDisplay && field.dualDate !== null ? (
        <p data-slot="dual-date">
          <bdi dir={field.environment.locale === 'en-US' ? 'ltr' : 'rtl'}>
            {[field.dualDate.primary, field.dualDate.secondary].map((text) => text ?? field.labels.noHijri).join(' — ')}
          </bdi>
        </p>
      ) : null}
      {question ? (
        <div data-slot="question" role="group" aria-labelledby={questionId}>
          <p data-slot="question-text" id={questionId} role="alert">{question.text}</p>
          <div data-slot="answers">
            {question.answers.map((answer) => (
              <button key={answer.calendar} type="button" data-slot="answer" disabled={disabled} onClick={() => question.answer(answer.calendar)}>{answer.text}</button>
            ))}
          </div>
        </div>
      ) : null}
      {hasMessage(message) ? (
        // The field's own reasons appear while the user is still in it, so they are announced; the app's are not ours to announce.
        <p data-slot="error" {...field.getErrorProps()} role={field.issue === null ? undefined : 'alert'}>
          <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{message}</span>
        </p>
      ) : null}
      {hasDescription ? <p data-slot="description" {...field.getDescriptionProps()}>{description}</p> : null}
    </div>
  )
}

interface PartProps {
  field: UseDateFieldReturn
  segment: DateSegment
  separated: boolean
  input: Record<string, unknown>
  autoFocus: boolean
  autoComplete: string
  firstRef?: { current: HTMLInputElement | null }
}

function Part({ field, segment, separated, input, autoFocus, autoComplete, firstRef }: PartProps) {
  const { ref, ...own } = field.getInputProps(segment)
  return (
    <>
      {separated ? <span data-slot="separator" aria-hidden="true">/</span> : null}
      <input
        data-slot="segment"
        {...input}
        {...own}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        ref={(node) => {
          ref(node)
          if (firstRef) firstRef.current = node
        }}
      />
    </>
  )
}
