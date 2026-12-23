/**
 * OrderLine — atomic.order-line@0.1.0. Contract: ./contract.ts.
 *
 *   <OrderLine name="قهوة Espresso" quantity={2} unitPrice={money(3500, 'EGP')} />
 *
 * quantity × name × unit price × line total. The total is never a prop and never a float: it is `lineTotals` of
 * @hayzo/arabic/escpos, the same function that prints the receipt. An <li>: put it in a list, or use OrderSummary.
 */
import type { ReactNode, Ref } from 'react'
import { lineTotals, type ReceiptLine } from '@hayzo/arabic/escpos'
import { isZero, negate, type RoundingMode } from '@hayzo/arabic/money'
import { pickLabels } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/order-line/order-line.css'
import { ORDER_LABELS, type OrderLineLabels } from './labels'
import { Amount, Quantity, useMoneyEnvironment } from '../../internal/money'

interface OrderLineOwnProps extends Omit<ReceiptLine, 'taxRate'> {
  /** How a fractional quantity and a percentage discount are rounded to the minor unit. Default 'half-up'. */
  rounding?: RoundingMode
  /** Controls of the line: a quantity field, a remove button. */
  actions?: ReactNode
  labels?: Partial<OrderLineLabels>
  ref?: Ref<HTMLLIElement>
}
export type OrderLineProps = OrderLineOwnProps & RootDomProps<'li', OrderLineOwnProps>

export function OrderLine({ name, quantity = 1, unit, unitPrice, note, discount, rounding, actions, labels: overrides, ref, ...rest }: OrderLineProps) {
  const { language } = useMoneyEnvironment()
  const labels = { ...pickLabels(language, ORDER_LABELS), ...overrides }
  const totals = lineTotals({ name, quantity, unitPrice, ...(discount === undefined ? {} : { discount }) }, rounding ? { rounding } : {})
  return (
    <li {...rest} ref={ref} data-hz="order-line">
      <span data-slot="quantity">
        <VisuallyHidden>{labels.quantity}: </VisuallyHidden>
        <Quantity value={quantity} unit={unit} />
        <span aria-hidden="true"> ×</span>
      </span>
      <span data-slot="name">
        <MixedText text={name} />
      </span>
      <span data-slot="unit-price">
        <VisuallyHidden>{labels.unitPrice}: </VisuallyHidden>
        <Amount value={unitPrice} />
      </span>
      <span data-slot="total">
        <VisuallyHidden>{labels.lineTotal}: </VisuallyHidden>
        <Amount value={totals.total} />
      </span>
      {note ? (
        <span data-slot="note">
          <MixedText text={note} />
        </span>
      ) : null}
      {totals.discount && !isZero(totals.discount) ? (
        <span data-slot="discount">
          {labels.lineDiscount}: <Amount value={negate(totals.discount)} />
        </span>
      ) : null}
      {actions ? <span data-slot="actions">{actions}</span> : null}
    </li>
  )
}
