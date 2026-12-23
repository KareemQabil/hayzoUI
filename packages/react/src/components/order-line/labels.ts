import { RECEIPT_LABELS, type ReceiptLabels } from '@hayzo/arabic/escpos'

/** The words around the figures. The shared ones are those the printed receipt uses. */
export interface OrderLineLabels extends Pick<ReceiptLabels, 'quantity' | 'unitPrice' | 'lineTotal' | 'lineDiscount'> {}
export interface OrderSummaryLabels extends OrderLineLabels, Pick<ReceiptLabels, 'subtotal' | 'discount' | 'net' | 'tax' | 'untaxed' | 'total'> {
  /** Name of the section when no `label` is given. */
  order: string
  empty: string
}

export const ORDER_LABELS: { readonly ar: OrderSummaryLabels; readonly en: OrderSummaryLabels } = {
  ar: { ...RECEIPT_LABELS.ar, order: 'ملخص الطلب', empty: 'لا أصناف في الطلب بعد' },
  en: { ...RECEIPT_LABELS.en, order: 'Order summary', empty: 'No items in this order yet' },
}
