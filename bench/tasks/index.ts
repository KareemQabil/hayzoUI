import type { BenchTask } from '../src/types.ts'
import { task as amountField } from './amount-field.ts'
import { task as dates } from './dates.ts'
import { task as filterCustomers } from './filter-customers.ts'
import { task as formatMoney } from './format-money.ts'
import { task as normalizeMobile } from './normalize-mobile.ts'
import { task as orderNote } from './order-note.ts'
import { task as ordersLabel } from './orders-label.ts'
import { task as parseAmount } from './parse-amount.ts'
import { task as sortNames } from './sort-names.ts'
import { task as truncateTitle } from './truncate-title.ts'

export const TASKS: readonly BenchTask[] = [parseAmount, formatMoney, filterCustomers, normalizeMobile, ordersLabel, dates, sortNames, truncateTitle, amountField, orderNote]

export function taskById(id: string): BenchTask {
  const found = TASKS.find((t) => t.id === id)
  if (!found) throw new Error(`unknown task ${id}. Known: ${TASKS.map((t) => t.id).join(', ')}`)
  return found
}
