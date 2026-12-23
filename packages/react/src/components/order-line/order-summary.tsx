/**
 * OrderSummary — atomic.order-summary@0.1.0. Contract: ./contract.ts. The lines of an order and what they come to.
 *
 *   <OrderSummary lines={[{ name: 'قهوة', quantity: 2, unitPrice: money(3500, 'EGP') }]} tax={{ rate: 14 }} />
 *
 * Takes the same data as <Receipt> and renderReceiptText, so the screen, the paper and the raw printer agree.
 */
import { useId, type ReactNode, type Ref } from 'react'
import { receiptTotals, type ReceiptDocument, type ReceiptLine } from '@hayzo/arabic/escpos'
import { pickLabels } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import { TaxSummary } from '../tax-summary/tax-summary'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/order-line/order-line.css'
import { ORDER_LABELS, type OrderSummaryLabels } from './labels'
import { OrderLine } from './order-line'

/** A receipt line; `id` keeps its row when the order changes. */
export interface OrderSummaryLine extends ReceiptLine {
  id?: string | number
}

interface OrderSummaryOwnProps extends Pick<ReceiptDocument, 'discount' | 'tax' | 'rounding' | 'totals' | 'currency'> {
  lines: readonly OrderSummaryLine[]
  /** Heading of the section. Default «ملخص الطلب» / "Order summary". */
  label?: string
  headingLevel?: 2 | 3 | 4 | 5 | 6
  /** Controls for each line. */
  renderActions?: (line: OrderSummaryLine, index: number) => ReactNode
  labels?: Partial<OrderSummaryLabels>
  ref?: Ref<HTMLElement>
}
export type OrderSummaryProps = OrderSummaryOwnProps & RootDomProps<'section', OrderSummaryOwnProps>

export function OrderSummary({ lines, discount, tax, rounding, totals: given, currency, label, headingLevel = 3, renderActions, labels: overrides, ref, ...rest }: OrderSummaryProps) {
  const context = useExperience()
  const labels = { ...pickLabels(context.locale, ORDER_LABELS), ...overrides }
  const headingId = useId()
  const Heading = `h${headingLevel}` as const
  const unit = currency ?? context.defaultCurrency
  // An empty order in a region without a known currency has no total to show: «0» of what?
  const totals =
    lines.length > 0 || given || unit
      ? receiptTotals({
          store: { name: '' },
          lines,
          ...(discount === undefined || lines.length === 0 ? {} : { discount }),
          ...(tax ? { tax } : {}),
          ...(rounding ? { rounding } : {}),
          ...(given ? { totals: given } : {}),
          ...(unit ? { currency: unit } : {}),
        })
      : null
  return (
    <section {...rest} ref={ref} data-hz="order-summary" data-empty={lines.length === 0 ? '' : undefined} aria-labelledby={rest['aria-labelledby'] ?? headingId}>
      <Heading id={headingId} data-slot="heading">
        <MixedText text={label ?? labels.order} />
      </Heading>
      {lines.length === 0 ? (
        <p data-slot="empty">{labels.empty}</p>
      ) : (
        // The recipe removes the bullets, and Safari then drops the list role unless it is written.
        <ul role="list" data-slot="lines">
          {lines.map(({ id, taxRate: _taxRate, ...line }, index) => (
            <OrderLine key={id ?? index} {...line} {...(rounding ? { rounding } : {})} labels={labels} actions={renderActions?.(lines[index] as OrderSummaryLine, index)} />
          ))}
        </ul>
      )}
      {totals ? <TaxSummary data-slot="totals" totals={totals} {...(tax?.label ? { taxLabel: tax.label } : {})} labels={labels} /> : null}
    </section>
  )
}
