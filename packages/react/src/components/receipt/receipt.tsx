/**
 * Receipt — atomic.receipt@0.1.0. Contract: ./contract.ts. A receipt as a document: read on screen, printed on 58 mm
 * or 80 mm thermal paper or on A4, from the data that renderReceiptText sends to a raw printer.
 *
 *   <Receipt receipt={{ store: { name: 'مقهى الركن' }, lines: [{ name: 'قهوة', quantity: 2, unitPrice: money(3500, 'EGP') }] }} />
 */
import { useRef, type ReactNode, type Ref } from 'react'
import { RECEIPT_LABELS, lineTotals, receiptTotals, settlement, type ReceiptDocument, type ReceiptLabels } from '@hayzo/arabic/escpos'
import { hasAmountWords, isZero, negate } from '@hayzo/arabic/money'
import { pickLabels } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import { useMergedRefs, type RootDomProps } from '../../internal/props'
import { AmountInWords } from '../amount-in-words/amount-in-words'
import { Amount, Quantity, useMoneyEnvironment } from '../../internal/money'
import { TaxSummary } from '../tax-summary/tax-summary'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/receipt/receipt.css'
import { useReceiptPage, type ReceiptPaper } from './use-receipt-page'

interface ReceiptOwnProps {
  receipt: ReceiptDocument
  /** Default '80mm'. The receipt has this width on screen too. */
  paper?: ReceiptPaper
  /** The code itself, already drawn (an <img alt> or an <svg> with a title). What it encodes is yours. */
  qr?: ReactNode
  /** Adds the total in words. */
  words?: boolean
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6
  labels?: Partial<ReceiptLabels>
  ref?: Ref<HTMLElement>
}
export type ReceiptProps = ReceiptOwnProps & RootDomProps<'article', ReceiptOwnProps>

export function Receipt({ receipt, paper = '80mm', qr, words = false, headingLevel = 2, labels: overrides, ref, ...rest }: ReceiptProps) {
  const { language } = useMoneyEnvironment()
  const labels = { ...pickLabels(language, RECEIPT_LABELS), ...overrides }
  const root = useRef<HTMLElement | null>(null)
  const merged = useMergedRefs<HTMLElement>(root, ref)
  useReceiptPage(root, paper)
  const Heading = `h${headingLevel}` as const

  const totals = receiptTotals(receipt)
  const settled = settlement(receipt, totals.gross)
  const rounding = receipt.rounding ?? 'half-up'
  const named = rest['aria-label'] ?? rest['aria-labelledby']
  return (
    <article {...rest} ref={merged} data-hz="receipt" data-paper={paper} aria-label={rest['aria-label'] ?? (named ? undefined : [labels.receipt, receipt.number].filter(Boolean).join(' '))}>
      <header data-slot="header">
        <Heading data-slot="store">
          <MixedText text={receipt.store.name} />
        </Heading>
        {receipt.store.lines?.map((text, index) => (
          <p key={index} data-slot="store-line">
            <MixedText text={text} />
          </p>
        ))}
      </header>

      {receipt.number !== undefined || receipt.meta?.length ? (
        <dl data-slot="meta">
          {receipt.number !== undefined ? (
            <div data-slot="pair">
              <dt>{labels.number}</dt>
              <dd>
                <bdi dir="ltr">{receipt.number}</bdi>
              </dd>
            </div>
          ) : null}
          {receipt.meta?.map((entry, index) => (
            <div key={index} data-slot="pair">
              <dt>
                <MixedText text={entry.label} />
              </dt>
              <dd>{entry.code ? <bdi dir="ltr">{entry.value}</bdi> : <MixedText text={entry.value} />}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {receipt.lines.length > 0 ? (
        // The roles are written out: narrow paper changes how the rows are laid out, and a changed `display` can drop them.
        <table role="table" data-slot="lines">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col" data-cell="name">{labels.item}</th>
              <th role="columnheader" scope="col" data-cell="quantity">{labels.quantity}</th>
              <th role="columnheader" scope="col" data-cell="price">{labels.unitPrice}</th>
              <th role="columnheader" scope="col" data-cell="total">{labels.lineTotal}</th>
            </tr>
          </thead>
          {receipt.lines.map((line, index) => {
            const { gross, discount } = lineTotals(line, { rounding })
            return (
              // One body per item keeps its rows on one page.
              <tbody key={index} role="rowgroup" data-slot="line">
                <tr role="row">
                  <td role="cell" data-cell="name">
                    <MixedText text={line.name} />
                    {line.note ? (
                      <span data-slot="note">
                        <MixedText text={line.note} />
                      </span>
                    ) : null}
                  </td>
                  <td role="cell" data-cell="quantity">
                    <Quantity value={line.quantity ?? 1} unit={line.unit} />
                  </td>
                  <td role="cell" data-cell="price">
                    <span data-slot="times" aria-hidden="true">× </span>
                    <Amount value={line.unitPrice} symbol="none" />
                  </td>
                  <td role="cell" data-cell="total">
                    <Amount value={gross} symbol="none" />
                  </td>
                </tr>
                {discount && !isZero(discount) ? (
                  <tr role="row" data-slot="line-discount">
                    <td role="cell" colSpan={3} aria-colspan={3} data-cell="label">{labels.lineDiscount}</td>
                    <td role="cell" data-cell="total">
                      <Amount value={negate(discount)} symbol="none" />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            )
          })}
        </table>
      ) : null}

      <TaxSummary data-slot="totals" totals={totals} {...(receipt.tax?.label ? { taxLabel: receipt.tax.label } : {})} labels={labels} />
      {words && hasAmountWords(totals.gross.currency) ? <AmountInWords data-slot="words" amount={totals.gross} closing="wrap" fallback="" /> : null}

      {settled ? (
        <dl data-slot="payment" aria-label={labels.payment}>
          {receipt.payments?.map((payment, index) => (
            <div key={index} data-slot="pair">
              <dt>
                <MixedText text={payment.label} />
              </dt>
              <dd>
                <Amount value={payment.amount} />
              </dd>
            </div>
          ))}
          {settled.change ? (
            <div data-slot="pair" data-row="change">
              <dt>{labels.change}</dt>
              <dd>
                <Amount value={settled.change} />
              </dd>
            </div>
          ) : null}
          {settled.due ? (
            <div data-slot="pair" data-row="due">
              <dt>{labels.due}</dt>
              <dd>
                <Amount value={settled.due} />
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}

      {qr ? <div data-slot="qr">{qr}</div> : null}
      {receipt.footer?.length ? (
        <footer data-slot="footer">
          {receipt.footer.map((text, index) => (
            <p key={index}>
              <MixedText text={text} />
            </p>
          ))}
        </footer>
      ) : null}
    </article>
  )
}
