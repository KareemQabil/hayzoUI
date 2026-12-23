import { amountAdapter } from './shared/amount'

/**
 * amounts (69 cases, needs-review): authored amount inputs. See shared/amount.ts.
 * AM-044 («1.234,56») is the regression for the stack overflow in the comma suggestions; it is run like any
 * other case and must never be skipped.
 */
export const adapter = amountAdapter('amounts')
