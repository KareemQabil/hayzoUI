import type { TaskSpec } from '../task'
import { erpCustomerLedger } from './erp-customer-ledger'
import { posCheckout } from './pos-checkout'
import { posShiftClose } from './pos-shift-close'

export { erpCustomerLedger } from './erp-customer-ledger'
export { posCheckout } from './pos-checkout'
export { posShiftClose, posShiftCloseSample, type MoneySample, type ShiftCloseSample } from './pos-shift-close'
export { TASK_MESSAGES, labelOf, messageCodesOf, type TaskMessage } from './messages'

export const TASK_IDS = ['pos.checkout', 'pos.shift-close', 'erp.customer-ledger'] as const
export type TaskId = (typeof TASK_IDS)[number]

/** The shipped task specs by id. */
export const TASKS: Readonly<Record<TaskId, TaskSpec>> = Object.freeze({
  'pos.checkout': posCheckout,
  'pos.shift-close': posShiftClose,
  'erp.customer-ledger': erpCustomerLedger,
})
