/**
 * DateRangePicker — atomic.date-range-picker@0.1.0. Contract: ./contract.ts (DATE_RANGE_PICKER_CONTRACT).
 * Two DateFields and one RangeCalendar over one value: `{ start, end }` in Gregorian ISO, or `null`.
 *
 * Half a range is never a value: while only one date is there, or the end is before the start, the value is `null`,
 * both dates stay as typed and the reason is shown. The two are never swapped for the user.
 *
 * Root passthrough: `ref`, `className`, `style`, `id`, `data-*` and other DOM attributes reach the root.
 */
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { isIsoDate, tryAddDays, type CalendarId } from '@hayzo/arabic/date'
import { fieldIds, hasMessage } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import { composeEventHandlers, type RootDomProps } from '../../internal/props'
import { useControllableState } from '../../platform/controllable'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/date-range-picker/date-range-picker.css'
import { Button } from '../button'
import { RangeCalendar, type CalendarDateRange, type CalendarLabels } from '../calendar'
import { useDateEnvironment, type DateEnvironmentOptions } from '../calendar/date-environment'
import { DateField, type DateFieldIssue, type DateFieldLabels, type DateFieldSource } from '../date-field'
import { dateFieldIssue } from '../date-field/messages'
import { judgeIsoDate } from '../date-field/use-date-field'
import { CalendarPopup, opensCalendar, type CalendarPopupReason } from '../date-picker/calendar-popup'

export interface DateRangePickerLabels {
  start: string
  end: string
  open: string
  dialog: string
  clear: string
  presets: string
}

export const DATE_RANGE_PICKER_LABELS: { readonly ar: DateRangePickerLabels; readonly en: DateRangePickerLabels } = {
  ar: { start: 'من', end: 'إلى', open: 'فتح التقويم', dialog: 'اختيار مدة', clear: 'مسح', presets: 'مدد جاهزة' },
  en: { start: 'From', end: 'To', open: 'Open calendar', dialog: 'Choose dates', clear: 'Clear', presets: 'Quick ranges' },
}

export interface DateRangePickerChangeDetails {
  source: DateFieldSource | 'calendar' | 'preset' | 'clear'
  calendar: CalendarId
  /** Why the two dates are not an acceptable range; `null` when they are, or when nothing is wrong yet. */
  issue: DateFieldIssue | null
}

export type DateRangePickerOpenReason = CalendarPopupReason | 'preset' | 'clear'

export interface DateRangePreset {
  label: string
  value: CalendarDateRange
}

interface DateRangePickerOwnProps extends Pick<DateEnvironmentOptions, 'firstDayOfWeek' | 'weekend' | 'today'> {
  /** What the range is («فترة الإجازة»). Names the group of the two fields. */
  label: ReactNode
  /** Gregorian ISO dates, both included, or `null`. */
  value?: CalendarDateRange | null
  defaultValue?: CalendarDateRange | null
  onValueChange?: (value: CalendarDateRange | null, details: DateRangePickerChangeDetails) => void
  /** Display calendar of the fields and the grid. Default: the scope's, else Gregorian. */
  calendar?: CalendarId
  defaultCalendar?: CalendarId
  onCalendarChange?: (calendar: CalendarId) => void
  calendars?: readonly CalendarId[]
  min?: string | null
  max?: string | null
  isDateUnavailable?: (date: string) => boolean
  /** Let a range run over unavailable days. Default: it may not. */
  rangeSpansUnavailable?: boolean
  dualDisplay?: boolean
  /** Ready-made ranges, shown as buttons in the panel. */
  presets?: readonly DateRangePreset[]
  description?: ReactNode
  error?: ReactNode
  invalid?: boolean
  required?: boolean
  disabled?: boolean
  readOnly?: boolean
  /** Names under which the two ISO dates are submitted with a form. */
  startName?: string
  endName?: string
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: { reason: DateRangePickerOpenReason }) => void
  labels?: Partial<DateRangePickerLabels> & { field?: Partial<DateFieldLabels>; calendar?: Partial<CalendarLabels> }
  id?: string
  /** The first part of the start date. */
  ref?: Ref<HTMLInputElement>
}

export type DateRangePickerProps = DateRangePickerOwnProps & RootDomProps<'div', DateRangePickerOwnProps>

interface Ends {
  start: string | null
  end: string | null
}

const keyOf = (value: CalendarDateRange | null) => (value === null ? '' : `${value.start}/${value.end}`)
const endsOf = (value: CalendarDateRange | null): Ends => ({ start: value?.start ?? null, end: value?.end ?? null })
const rangeOf = ({ start, end }: Ends): CalendarDateRange | null => (start !== null && end !== null && isIsoDate(start) && isIsoDate(end) && start <= end ? { start, end } : null)

/** Longest typed range that is searched for unavailable days: ten years. */
const SCAN_DAYS = 3660

function crossesUnavailable({ start, end }: CalendarDateRange, isDateUnavailable: (date: string) => boolean): boolean {
  let day = tryAddDays(start, 1)
  for (let i = 0; i < SCAN_DAYS && day.ok && day.value < end; i++) {
    if (isDateUnavailable(day.value)) return true
    day = tryAddDays(day.value, 1)
  }
  return false
}

export function DateRangePicker(props: DateRangePickerProps) {
  const {
    label, value: valueProp, defaultValue = null, onValueChange, calendar: calendarProp, defaultCalendar, onCalendarChange, calendars,
    min, max, isDateUnavailable, rangeSpansUnavailable = false, dualDisplay, presets = [], description, error, invalid = false,
    required = false, disabled = false, readOnly = false, startName, endName, open: openProp, defaultOpen = false, onOpenChange,
    firstDayOfWeek, weekend, today, labels, id, ref, onKeyDown,
    ...rest
  } = props
  const { locale } = useExperience()
  const env = useDateEnvironment({ firstDayOfWeek, weekend, today })
  const text = { ...pickLabels(locale, DATE_RANGE_PICKER_LABELS), ...labels }
  const auto = `hz-${useId().replace(/:/g, '')}`
  const ids = fieldIds(id ?? auto)

  const [value, setValue] = useControllableState<CalendarDateRange | null, DateRangePickerChangeDetails>(valueProp, defaultValue, onValueChange)
  const [calendar, setCalendar] = useControllableState<CalendarId>(calendarProp, defaultCalendar ?? env.calendar, onCalendarChange && ((next) => onCalendarChange(next)))
  const [open, setOpen] = useControllableState<boolean, { reason: DateRangePickerOpenReason }>(openProp, defaultOpen, onOpenChange)

  // What the two fields hold, which is more than the value can say: one date alone, or two in the wrong order.
  // `key` is the value they were last brought in line with; when the prop says otherwise, the prop wins.
  const [stored, setStored] = useState(() => ({ ends: endsOf(value), key: keyOf(value) }))
  let ends = stored.ends
  if (stored.key !== keyOf(value)) {
    ends = endsOf(value)
    setStored({ ends, key: keyOf(value) })
  }
  const latest = useRef(ends)
  latest.current = ends

  const judge = (next: Ends): DateFieldIssue | null => {
    const say = { locale: env.locale, numerals: env.numerals }
    if (next.start === null || next.end === null) return null
    if (next.end < next.start) return dateFieldIssue('date-end-before-start', {}, say)
    if (isDateUnavailable && !rangeSpansUnavailable && crossesUnavailable({ start: next.start, end: next.end }, isDateUnavailable)) return dateFieldIssue('date-range-unavailable', {}, say)
    return null
  }
  /** The reason that belongs to one end. Its own field shows it; the app needs it whichever end was edited last. */
  const judgeEnd = (date: string | null) => (date === null ? null : judgeIsoDate(date, calendar, env, { min, max, isDateUnavailable }))
  const write = (next: Ends, source: DateRangePickerChangeDetails['source'], issue: DateFieldIssue | null = null) => {
    latest.current = next
    const range = rangeOf(next)
    setStored({ ends: next, key: keyOf(range) })
    if (keyOf(range) !== keyOf(value)) setValue(range, { source, calendar, issue: judge(next) ?? issue ?? judgeEnd(next.start) ?? judgeEnd(next.end) })
  }
  const close = (reason: DateRangePickerOpenReason) => setOpen(false, { reason })

  const issue = judge(ends)
  const message: ReactNode = hasMessage(error) ? error : issue?.message
  const hasError = hasMessage(message)
  const field = {
    calendar,
    onCalendarChange: (next: CalendarId) => setCalendar(next, undefined),
    min, max, isDateUnavailable, today, dualDisplay, required, disabled, readOnly,
    invalid: hasError || invalid,
    labels: labels?.field,
  }
  const locked = disabled || readOnly

  return (
    <div
      {...rest}
      id={id}
      data-hz="date-range-picker"
      data-invalid={hasError || invalid ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
      role="group"
      aria-labelledby={rest['aria-label'] === undefined ? (rest['aria-labelledby'] ?? ids.label) : undefined}
      aria-describedby={[hasError ? ids.error : null, hasMessage(description) ? ids.description : null, rest['aria-describedby']].filter(Boolean).join(' ') || undefined}
      onKeyDown={composeEventHandlers(onKeyDown, (event: KeyboardEvent<HTMLDivElement>) => {
        if (!opensCalendar(event) || locked || open) return
        event.preventDefault()
        setOpen(true, { reason: 'keyboard' })
      })}
    >
      <span data-slot="label" id={ids.label}>
        {label}
      </span>
      <div data-slot="fields">
        <DateField {...field} ref={ref} id={`${ids.control}-start`} label={text.start} name={startName} value={ends.start} onValueChange={(start, details) => write({ ...latest.current, start }, details.source, details.issue)} />
        <DateField
          {...field}
          calendars={calendars}
          id={`${ids.control}-end`}
          label={text.end}
          name={endName}
          value={ends.end}
          onValueChange={(end, details) => write({ ...latest.current, end }, details.source, details.issue)}
          suffix={
            <CalendarPopup
              open={open}
              onOpenChange={setOpen}
              openLabel={text.open}
              fieldLabel={label}
              dialogLabel={text.dialog}
              disabled={locked}
              footer={
                required || (ends.start === null && ends.end === null) ? null : (
                  <Button size="sm" variant="ghost" tone="neutral" onPress={() => { write({ start: null, end: null }, 'clear'); close('clear') }}>{text.clear}</Button>
                )
              }
            >
              {presets.length === 0 ? null : (
                <div data-hz="date-range-picker" data-part="presets" role="group" aria-label={text.presets}>
                  {presets.map((preset) => (
                    <button key={preset.label} type="button" data-slot="preset" aria-pressed={keyOf(value) === keyOf(preset.value)} onClick={() => { write(endsOf(preset.value), 'preset'); close('preset') }}>
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}
              <RangeCalendar
                label={typeof label === 'string' ? label : text.dialog}
                calendar={calendar}
                onCalendarChange={field.onCalendarChange}
                calendars={calendars}
                min={min}
                max={max}
                isDateUnavailable={isDateUnavailable}
                rangeSpansUnavailable={rangeSpansUnavailable}
                dualDisplay={dualDisplay}
                today={today}
                firstDayOfWeek={env.firstDayOfWeek}
                weekend={env.weekend}
                value={value}
                onValueChange={(next) => write(endsOf(next), 'calendar')}
                onPick={() => close('select')}
                labels={labels?.calendar}
                autoFocusDay
              />
            </CalendarPopup>
          }
        />
      </div>
      {hasError ? (
        <p data-slot="error" id={ids.error} role={hasMessage(error) ? undefined : 'alert'}>
          <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
            <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M10 5.5v5.5M10 13.6v.9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{message}</span>
        </p>
      ) : null}
      {hasMessage(description) ? <p data-slot="description" id={ids.description}>{description}</p> : null}
    </div>
  )
}
