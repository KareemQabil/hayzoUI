/**
 * TaxSummary — atomic.tax-summary@0.1.0. Contract: ./contract.ts. Net, tax and gross, reconciled to the minor unit.
 *
 *   <TaxSummary amount={money(10000, 'EGP')} rate={14} />
 *
 * The rate is an input. This component knows no country's rate, names no tax and says nothing about who owes it.
 */
import type { ReactNode, Ref } from 'react'
import { RECEIPT_LABELS, formatRate, taxTotals, type ReceiptLabels, type ReceiptTotals } from '@hayzo/arabic/escpos'
import { isZero, negate, type Money, type Rate, type RoundingMode } from '@hayzo/arabic/money'
import { pickLabels } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import type { RootDomProps } from '../../internal/props'
import { Amount, useMoneyEnvironment } from '../../internal/money'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/tax-summary/tax-summary.css'

export type TaxSummaryLabels = Pick<ReceiptLabels, 'subtotal' | 'discount' | 'net' | 'tax' | 'untaxed' | 'total'> & {
  /** Between the tax and the amount it was computed on: «الضريبة 14% على 100.00». */
  on: string
}

const LABELS: { readonly ar: TaxSummaryLabels; readonly en: TaxSummaryLabels } = {
  ar: { ...RECEIPT_LABELS.ar, on: 'على' },
  en: { ...RECEIPT_LABELS.en, on: 'on' },
}

interface TaxSummaryOwnProps {
  /** One amount at one rate. */
  amount?: Money
  /** A percentage (14, '2.5') or an exact ratio ([14, 100]). No default. `null`: no tax. */
  rate?: Rate | null
  /** Several rates: one row each. */
  groups?: ReadonlyArray<{ amount: Money; rate: Rate | null }>
  /** What the amounts are. 'net' (default): the tax is added. 'gross': it is taken out of them. */
  amountIs?: 'net' | 'gross'
  /** Rounding of the tax, once per rate. Default 'half-up'. */
  rounding?: RoundingMode
  /** Totals that are already computed (`receiptTotals`), instead of the four above. */
  totals?: ReceiptTotals
  /** Name of the tax. Default «الضريبة» / "Tax". */
  taxLabel?: string
  labels?: Partial<TaxSummaryLabels>
  ref?: Ref<HTMLDListElement>
}
export type TaxSummaryProps = TaxSummaryOwnProps & RootDomProps<'dl', TaxSummaryOwnProps>

function Row({ kind, label, value }: { kind: string; label: ReactNode; value: Money }) {
  return (
    <div data-slot="row" data-row={kind}>
      <dt data-slot="label">{label}</dt>
      <dd data-slot="amount">
        <Amount value={value} />
      </dd>
    </div>
  )
}

export function TaxSummary({ amount, rate, groups, amountIs, rounding, totals: given, taxLabel, labels: overrides, ref, ...rest }: TaxSummaryProps) {
  const { language, numerals } = useMoneyEnvironment()
  const labels = { ...pickLabels(language, LABELS), ...overrides }
  const list = groups ?? (amount ? [{ amount, rate: rate ?? null }] : [])
  if (!given && list.length === 0) return null
  const totals: Pick<ReceiptTotals, 'taxes' | 'net' | 'gross'> & Partial<ReceiptTotals> = given ?? taxTotals(list, { ...(amountIs ? { amountIs } : {}), ...(rounding ? { rounding } : {}) })
  const { subtotal, discount } = totals
  // No rate stated anywhere: there is no tax to break down, only a total.
  const taxes = totals.taxes.some((group) => group.rate !== null) ? totals.taxes : []
  return (
    <dl {...rest} ref={ref} data-hz="tax-summary">
      {subtotal && discount && !isZero(discount) ? (
        <>
          <Row kind="subtotal" label={labels.subtotal} value={subtotal} />
          <Row kind="discount" label={labels.discount} value={negate(discount)} />
        </>
      ) : null}
      {taxes.length > 0 ? <Row kind="net" label={labels.net} value={totals.net} /> : null}
      {taxes.map((group, index) => (
        <Row
          key={index}
          kind={group.rate === null ? 'untaxed' : 'tax'}
          value={group.tax}
          label={
            <>
              {group.rate === null ? labels.untaxed : <MixedText text={taxLabel ?? labels.tax} />}
              {group.rate === null ? null : (
                <>
                  {' '}
                  <bdi data-slot="rate" dir="ltr">
                    {formatRate(group.rate, { numerals }).slice(1, -1)}
                  </bdi>
                </>
              )}
              {/* One rate alone was computed on the row above it. */}
              {taxes.length > 1 ? (
                <span data-slot="taxable">
                  {' '}
                  {labels.on} <Amount value={group.net} symbol="none" />
                </span>
              ) : null}
            </>
          }
        />
      ))}
      <Row kind="total" label={labels.total} value={totals.gross} />
    </dl>
  )
}
