/**
 * The button that opens a calendar, and the panel it opens. Shared by DatePicker and DateRangePicker.
 * The panel is the Popover atom: layers, focus return, Escape, outside press and positioning are its job. The
 * calendar inside marks its focused day with `data-autofocus`, so the panel opens on a day and not on a button.
 */
import type { ReactNode, Ref } from 'react'
import { listSeparator } from '../../internal/locale'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/date-picker/date-picker.css'
import { Popover, type PopoverChangeReason } from '../popover'

/** Why a calendar panel opened or closed. `keyboard` is Alt + ArrowDown; `select` is a finished pick in the grid. */
export type CalendarPopupReason = PopoverChangeReason | 'keyboard' | 'select'

interface CalendarPopupProps {
  open: boolean
  onOpenChange: (open: boolean, details: { reason: PopoverChangeReason }) => void
  /** «فتح التقويم»; the field's own label is appended when it is text, so two pickers in a form differ. */
  openLabel: string
  fieldLabel: ReactNode
  dialogLabel: string
  disabled: boolean
  triggerRef?: Ref<HTMLButtonElement>
  children: ReactNode
  footer?: ReactNode
}

export function CalendarPopup({ open, onOpenChange, openLabel, fieldLabel, dialogLabel, disabled, triggerRef, children, footer }: CalendarPopupProps) {
  const { locale } = useExperience()
  const name = typeof fieldLabel === 'string' ? `${openLabel}${listSeparator(locale)}${fieldLabel}` : openLabel
  return (
    <Popover
      open={open && !disabled}
      onOpenChange={onOpenChange}
      placement="block-end-end"
      aria-label={dialogLabel}
      trigger={
        <button type="button" ref={triggerRef} data-hz="date-picker" data-part="trigger" aria-label={name} disabled={disabled}>
          <svg data-slot="trigger-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
            <path d="M3 8.5h14M7 2.5v3.5M13 2.5v3.5" />
          </svg>
        </button>
      }
    >
      <div data-hz="date-picker" data-part="panel">
        {children}
        {footer ? <div data-slot="footer">{footer}</div> : null}
      </div>
    </Popover>
  )
}

/** Alt + ArrowDown opens the calendar from any part, as in a native date input or a combobox. */
export function opensCalendar(event: { key: string; altKey: boolean; defaultPrevented: boolean }): boolean {
  return event.altKey && event.key === 'ArrowDown' && !event.defaultPrevented
}
