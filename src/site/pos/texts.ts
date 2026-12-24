import type { TaskMessage } from '@hayzo/experience'
import type { Bi } from '../prefs'

/** The prices of this shop include the tax, so the totals of the task are named after what they are here. */
export const MESSAGES: Readonly<Record<string, TaskMessage>> = {
  'pos.checkout.subtotal': { ar: 'مجموع الأصناف', en: 'Sum of items' },
  'pos.checkout.tax': { ar: 'منها الضريبة', en: 'Tax included' },
}

export const LOCKS: Readonly<Record<'card-unknown' | 'card-waiting' | 'paid-in-part', Bi>> = {
  'card-unknown': { ar: 'نتيجة البطاقة لم تُعرف بعد. اسأل البنك أولًا.', en: 'The card result is not known yet. Ask the bank first.' },
  'card-waiting': { ar: 'عملية البطاقة جارية.', en: 'A card payment is running.' },
  'paid-in-part': { ar: 'دُفع جزء من هذا الطلب. أزِل الدفعة أولًا من شاشة الدفع.', en: 'Part of this order is paid. Remove that payment first, in the payment screen.' },
}

export const OBSTACLES: Readonly<Record<'no-lines' | 'no-quantity', Bi>> = {
  'no-lines': { ar: 'لا أصناف في الطلب.', en: 'The order has no items.' },
  'no-quantity': { ar: 'اكتب وزن أو كمية كل صنف قبل الدفع.', en: 'Enter the weight or quantity of every item before payment.' },
}
