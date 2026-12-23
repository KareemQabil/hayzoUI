/** The default text of a value, chosen by the task's data type. Every branch is an existing text primitive. */
import { isValidElement, type ReactNode } from 'react'
import { toDisplayDigits } from '@hayzo/arabic'
import { formatPhone } from '@hayzo/arabic/phone'
import type { Money } from '@hayzo/arabic/money'
import type { DataType } from '@hayzo/experience'
import { AmountText, AutoText, DateText, LtrIsland, Num } from '../components/text'
import { displayNumerals } from '../internal/locale'
import { VisuallyHidden } from '../internal/visually-hidden'
import { useExperience } from '../platform/experience'

export interface ValueTextProps {
  dataType: DataType
  value: unknown
  labels: { noValue: string; yes: string; no: string }
}

const DATETIME = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/

export function ValueText({ dataType, value, labels }: ValueTextProps): ReactNode {
  const context = useExperience()
  if (value === null || value === undefined || value === '') {
    return (
      <span data-slot="none">
        <span aria-hidden="true">—</span>
        <VisuallyHidden>{labels.noValue}</VisuallyHidden>
      </span>
    )
  }
  if (isValidElement(value)) return value
  if (dataType === 'money') return <AmountText value={value as Money} />
  if (dataType === 'quantity') return <Num value={value as number} />
  if (dataType === 'percent') return <Num value={value as number} percent />
  if (dataType === 'boolean') return value ? labels.yes : labels.no
  const text = String(value)
  if (dataType === 'date') return <DateText value={text} />
  if (dataType === 'datetime') {
    // The wall clock as it was recorded, in the offset it carries: converting it would need a time zone decision.
    const parts = DATETIME.exec(text)
    if (parts) return <><DateText value={parts[1]} /> <bdi dir="ltr">{toDisplayDigits(parts[2]!, displayNumerals(context))}</bdi></>
  }
  if (dataType === 'identifier') return <LtrIsland>{text}</LtrIsland>
  if (dataType === 'phone') return <LtrIsland>{phone(text)}</LtrIsland>
  return <AutoText>{text}</AutoText>
}

/** A number outside the known plans is shown as it is stored, never guessed. */
function phone(e164: string): string {
  try {
    return formatPhone(e164)
  } catch {
    return e164
  }
}
