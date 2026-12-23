// The words a receipt prints around its data. Shared by renderReceiptText and the React Receipt, so the paper and the
// raw printer say the same thing. Every entry can be replaced; no entry names a tax of any country.

export interface ReceiptLabels {
  receipt: string
  number: string
  item: string
  quantity: string
  unitPrice: string
  lineTotal: string
  lineDiscount: string
  subtotal: string
  discount: string
  net: string
  tax: string
  /** The rows of amounts that carry no tax. */
  untaxed: string
  total: string
  payment: string
  paid: string
  change: string
  due: string
  inWords: string
}

export const RECEIPT_LABELS: { readonly ar: ReceiptLabels; readonly en: ReceiptLabels } = {
  ar: {
    receipt: 'إيصال',
    number: 'رقم الإيصال',
    item: 'الصنف',
    quantity: 'الكمية',
    unitPrice: 'السعر',
    lineTotal: 'المبلغ',
    lineDiscount: 'خصم الصنف',
    subtotal: 'المجموع',
    discount: 'الخصم',
    net: 'قبل الضريبة',
    tax: 'الضريبة',
    untaxed: 'بلا ضريبة',
    total: 'الإجمالي',
    payment: 'الدفع',
    paid: 'المدفوع',
    change: 'الباقي للعميل',
    due: 'المتبقي على العميل',
    inWords: 'المبلغ بالحروف',
  },
  en: {
    receipt: 'Receipt',
    number: 'Receipt no.',
    item: 'Item',
    quantity: 'Qty',
    unitPrice: 'Price',
    lineTotal: 'Amount',
    lineDiscount: 'Line discount',
    subtotal: 'Subtotal',
    discount: 'Discount',
    net: 'Before tax',
    tax: 'Tax',
    untaxed: 'No tax',
    total: 'Total',
    payment: 'Payment',
    paid: 'Paid',
    change: 'Change',
    due: 'Balance due',
    inWords: 'Amount in words',
  },
}
