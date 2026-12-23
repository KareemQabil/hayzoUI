/**
 * Arabic and English text for every message code the three shipped tasks use.
 *
 * Task specs carry codes, never prose; this is the catalogue behind them. Each entry has the shape
 * `{ ar, en }`, which is also what `defineMessages` of `@hayzo/arabic/messages` accepts, so an application
 * can load it into its own catalogue and override any sentence.
 *
 * Wording: action labels are verbal nouns (دفع، تعليق الطلب) so they do not address the reader by gender;
 * states that report a problem say what happened and what to do next; no Latin words in the Arabic text.
 * The Arabic has not been reviewed by a native editor yet.
 */
import type { TaskSpec } from '../task'

export interface TaskMessage {
  readonly ar: string
  readonly en: string
}

type Entries = Readonly<Record<string, readonly [ar: string, en: string]>>

const section = (prefix: string, entries: Entries): [string, TaskMessage][] =>
  Object.entries(entries).map(([key, [ar, en]]) => [`${prefix}.${key}`, Object.freeze({ ar, en })])

const CHECKOUT: Entries = {
  goal: ['بيع الأصناف التي أمام البائع وتحصيل ثمنها', 'Sell the items in front of the cashier and take payment'],
  success: ['سُجِّل الدفع وصدر الإيصال', 'The payment is recorded and the receipt is issued'],
  'product-search': ['بحث باسم الصنف أو مسح الرمز الشريطي', 'Search by name or scan a barcode'],
  catalogue: ['الأصناف', 'Products'],
  'catalogue.name': ['الصنف', 'Product'],
  'catalogue.price': ['السعر', 'Price'],
  'catalogue.stock': ['المتاح في المخزون', 'In stock'],
  'catalogue.sku': ['رمز الصنف', 'SKU'],
  'order-lines': ['بنود الطلب', 'Order lines'],
  'order-lines.product': ['الصنف', 'Product'],
  'order-lines.quantity': ['الكمية', 'Quantity'],
  'order-lines.unit-price': ['سعر الوحدة', 'Unit price'],
  'order-lines.line-total': ['إجمالي البند', 'Line total'],
  subtotal: ['المجموع قبل الضريبة', 'Subtotal'],
  discount: ['الخصم', 'Discount'],
  tax: ['ضريبة القيمة المضافة', 'VAT'],
  total: ['الإجمالي المستحق', 'Total due'],
  customer: ['العميل', 'Customer'],
  'customer-phone': ['هاتف العميل', 'Customer phone'],
  connection: ['حالة الاتصال', 'Connection'],
  'pending-sync': ['عمليات بانتظار المزامنة', 'Sales waiting to sync'],
  'action.pay': ['دفع', 'Pay'],
  'action.hold': ['تعليق الطلب', 'Hold order'],
  'action.void-order': ['إلغاء الطلب', 'Void order'],
  'action.set-customer': ['اختيار عميل', 'Set customer'],
  'action.apply-discount': ['إضافة خصم', 'Apply discount'],
  'action.reprint-receipt': ['إعادة طباعة آخر إيصال', 'Reprint last receipt'],
  'action.open-drawer': ['فتح درج النقدية', 'Open cash drawer'],
  'state.loading': ['جارٍ تحميل الأصناف…', 'Loading products…'],
  'state.partial': ['حُمِّل جزء من الأصناف فقط. يبدأ البيع بعد اكتمال التحميل.', 'Only some products are loaded. Selling starts when loading completes.'],
  'state.empty': ['لا توجد بنود في الطلب بعد. تُضاف البنود بمسح صنف أو اختياره.', 'The order has no lines yet. Scan or pick a product to add one.'],
  'state.building': ['الطلب قيد الإعداد', 'Order in progress'],
  'state.error': ['تعذّر إتمام الدفع. تُعاد المحاولة أو تُختار وسيلة دفع أخرى.', 'The payment did not go through. Try again or choose another payment method.'],
  'state.offline': ['لا يوجد اتصال. البيع النقدي مستمر، وتُرسل العمليات عند عودة الاتصال.', 'No connection. Cash sales continue and are sent when the connection returns.'],
  'event.catalogue-loaded': ['اكتمل تحميل الأصناف', 'Products finished loading'],
  'event.catalogue-partly-loaded': ['حُمِّل جزء من الأصناف', 'Products partly loaded'],
  'event.line-added': ['أُضيف بند إلى الطلب', 'A line was added to the order'],
  'event.payment-failed': ['فشل الدفع', 'The payment failed'],
  'event.error-dismissed': ['أُغلقت رسالة الخطأ', 'The error was dismissed'],
  'event.connection-lost': ['انقطع الاتصال', 'The connection was lost'],
  'event.connection-restored': ['عاد الاتصال', 'The connection returned'],
  'rule.total-visible': ['الإجمالي ظاهر دائمًا ما دام هناك طلب', 'The total is always visible while an order exists'],
  'rule.total-prominent': ['الإجمالي أبرز ما في منطقته', 'The total is the most prominent thing in its region'],
  'rule.pay-in-view': ['الدفع متاح بلا أي خطوة', 'Pay is available without any step'],
  'rule.lines-before-total': ['بنود الطلب تسبق الإجمالي', 'Order lines come before the total'],
  'rule.void-away-from-pay': ['إلغاء الطلب لا يجاور الدفع', 'Void order is never next to pay'],
  'rule.sell-offline': ['البيع مستمر عند انقطاع الاتصال', 'Selling continues without a connection'],
  'rule.no-empty-payment': ['لا دفع لطلب بلا بنود', 'An empty order cannot be paid'],
}

const SHIFT_CLOSE: Entries = {
  goal: ['مطابقة النقدية في الدرج ثم إغلاق الوردية', 'Reconcile the cash in the drawer, then close the shift'],
  success: ['أُغلقت الوردية وسُجِّل الفرق وسببه', 'The shift is closed and the variance and its reason are recorded'],
  'shift-id': ['رقم الوردية', 'Shift number'],
  cashier: ['مسؤول الصندوق', 'Cashier'],
  'opened-at': ['وقت فتح الوردية', 'Opened at'],
  denominations: ['عدّ النقدية حسب الفئة', 'Cash count by denomination'],
  'denominations.denomination': ['الفئة', 'Denomination'],
  'denominations.count': ['العدد', 'Count'],
  'denominations.amount': ['القيمة', 'Amount'],
  'payments-by-method': ['المبيعات حسب وسيلة الدفع', 'Sales by payment method'],
  'payments-by-method.method': ['وسيلة الدفع', 'Method'],
  'payments-by-method.amount': ['المبلغ', 'Amount'],
  'payments-by-method.count': ['عدد العمليات', 'Transactions'],
  'expected-cash': ['النقدية المتوقعة', 'Expected cash'],
  'counted-cash': ['النقدية المعدودة', 'Counted cash'],
  variance: ['الفرق', 'Variance'],
  'variance-reason': ['سبب الفرق', 'Reason for the variance'],
  connection: ['حالة الاتصال', 'Connection'],
  'action.close-shift': ['إغلاق الوردية', 'Close shift'],
  'action.save-count': ['حفظ العدّ', 'Save count'],
  'action.recount': ['مسح العدّ والبدء من جديد', 'Clear the count and start again'],
  'action.print-report': ['طباعة تقرير الوردية', 'Print shift report'],
  'action.open-drawer': ['فتح درج النقدية', 'Open cash drawer'],
  'state.loading': ['جارٍ حساب النقدية المتوقعة…', 'Working out the expected cash…'],
  'state.partial': ['لم تصل كل مبيعات الوردية بعد، فالنقدية المتوقعة غير نهائية. يُغلق بعد اكتمال المزامنة.', 'Not all sales of this shift have arrived, so the expected cash is not final. Close after syncing completes.'],
  'state.not-counted': ['لم يبدأ العدّ بعد. يُدخل عدد كل فئة في الدرج.', 'Counting has not started. Enter how many of each denomination are in the drawer.'],
  'state.counting': ['العدّ جارٍ', 'Counting'],
  'state.error': ['تعذّر إغلاق الوردية. العدّ محفوظ، وتُعاد المحاولة.', 'The shift could not be closed. The count is saved; try again.'],
  'state.offline': ['لا يوجد اتصال. يمكن حفظ العدّ، ويُغلق عند عودة الاتصال.', 'No connection. The count can be saved; close when the connection returns.'],
  'state.closed': ['الوردية مغلقة', 'Shift closed'],
  'event.expected-ready': ['اكتمل حساب النقدية المتوقعة', 'The expected cash is ready'],
  'event.expected-incomplete': ['النقدية المتوقعة غير مكتملة', 'The expected cash is incomplete'],
  'event.count-entered': ['أُدخل أول عدد', 'A first count was entered'],
  'event.close-failed': ['فشل إغلاق الوردية', 'Closing the shift failed'],
  'event.error-dismissed': ['أُغلقت رسالة الخطأ', 'The error was dismissed'],
  'event.connection-lost': ['انقطع الاتصال', 'The connection was lost'],
  'event.connection-restored': ['عاد الاتصال', 'The connection returned'],
  'rule.reconciliation-together': ['المتوقع والمعدود والفرق في مكان واحد', 'Expected, counted and variance are in one place'],
  'rule.expected-before-counted': ['المتوقع يسبق المعدود', 'Expected comes before counted'],
  'rule.counted-before-variance': ['المعدود يسبق الفرق', 'Counted comes before the variance'],
  'rule.variance-visible': ['الفرق ظاهر دائمًا أثناء العدّ', 'The variance is always visible while counting'],
  'rule.recount-away-from-close': ['مسح العدّ لا يجاور إغلاق الوردية', 'Clearing the count is never next to closing the shift'],
  'rule.no-close-on-partial': ['لا إغلاق قبل وصول كل المبيعات', 'No closing before all sales have arrived'],
  'rule.no-close-offline': ['لا إغلاق عند انقطاع الاتصال', 'No closing without a connection'],
  'rule.save-offline': ['حفظ العدّ متاح عند انقطاع الاتصال', 'Saving the count works without a connection'],
}

const LEDGER: Entries = {
  goal: ['معرفة ما على العميل وسببه ثم تحصيل دفعة منه', 'See what a customer owes and why, then collect a payment'],
  success: ['سُجِّلت الدفعة وتحدَّث الرصيد', 'The payment is recorded and the balance is updated'],
  'customer-search': ['بحث عن عميل بالاسم أو الرمز أو الهاتف', 'Search for a customer by name, code or phone'],
  customers: ['العملاء', 'Customers'],
  'customers.name': ['الاسم', 'Name'],
  'customers.code': ['رمز العميل', 'Customer code'],
  'customers.balance': ['الرصيد', 'Balance'],
  'customers.phone': ['الهاتف', 'Phone'],
  'customer-name': ['اسم العميل', 'Customer name'],
  'customer-code': ['رمز العميل', 'Customer code'],
  'customer-phone': ['هاتف العميل', 'Customer phone'],
  'credit-limit': ['حد الائتمان', 'Credit limit'],
  balance: ['الرصيد المستحق', 'Balance due'],
  overdue: ['المتأخر سداده', 'Overdue'],
  'last-payment': ['تاريخ آخر دفعة', 'Last payment'],
  invoices: ['الفواتير', 'Invoices'],
  'invoices.number': ['رقم الفاتورة', 'Invoice number'],
  'invoices.date': ['تاريخ الفاتورة', 'Invoice date'],
  'invoices.due-date': ['تاريخ الاستحقاق', 'Due date'],
  'invoices.amount': ['قيمة الفاتورة', 'Amount'],
  'invoices.paid': ['المدفوع', 'Paid'],
  'invoices.remaining': ['المتبقي', 'Remaining'],
  'invoices.status': ['الحالة', 'Status'],
  connection: ['حالة الاتصال', 'Connection'],
  'action.collect-payment': ['تحصيل دفعة', 'Collect payment'],
  'action.new-invoice': ['فاتورة جديدة', 'New invoice'],
  'action.print-statement': ['طباعة كشف الحساب', 'Print statement'],
  'action.send-reminder': ['إرسال تذكير بالسداد', 'Send payment reminder'],
  'action.export-statement': ['تصدير كشف الحساب', 'Export statement'],
  'action.write-off': ['شطب الدين', 'Write off debt'],
  'state.no-customer': ['لم يُختر عميل بعد. يُختار عميل من القائمة أو بالبحث.', 'No customer is chosen yet. Pick one from the list or search.'],
  'state.loading': ['جارٍ تحميل كشف الحساب…', 'Loading the ledger…'],
  'state.partial': ['حُمِّل جزء من الفواتير فقط، فالرصيد المعروض قد لا يكون نهائيًّا.', 'Only some invoices are loaded, so the balance shown may not be final.'],
  'state.viewing': ['كشف الحساب معروض', 'Ledger shown'],
  'state.error': ['تعذّر تحميل كشف الحساب. تُعاد المحاولة.', 'The ledger could not be loaded. Try again.'],
  'state.offline': ['لا يوجد اتصال. المعروض آخر ما حُفظ، ويمكن تسجيل دفعة تُرسل عند عودة الاتصال.', 'No connection. This is the last saved copy; a payment can be recorded and is sent when the connection returns.'],
  'event.customer-chosen': ['اختير عميل', 'A customer was chosen'],
  'event.ledger-loaded': ['اكتمل تحميل كشف الحساب', 'The ledger finished loading'],
  'event.ledger-partly-loaded': ['حُمِّل جزء من كشف الحساب', 'The ledger partly loaded'],
  'event.load-failed': ['فشل التحميل', 'Loading failed'],
  'event.retry-requested': ['طُلبت إعادة المحاولة', 'A retry was requested'],
  'event.connection-lost': ['انقطع الاتصال', 'The connection was lost'],
  'event.connection-restored': ['عاد الاتصال', 'The connection returned'],
  'rule.balance-visible': ['الرصيد ظاهر دائمًا ما دام كشف الحساب معروضًا', 'The balance is always visible while a ledger is shown'],
  'rule.customer-visible': ['اسم العميل ظاهر دائمًا، فلا يُحصَّل من عميل آخر خطأً', 'The customer name is always visible, so nobody collects from the wrong customer'],
  'rule.collect-in-view': ['تحصيل الدفعة متاح بلا أي خطوة', 'Collect payment is available without any step'],
  'rule.search-before-customers': ['البحث يسبق قائمة العملاء', 'Search comes before the customer list'],
  'rule.write-off-away-from-collect': ['شطب الدين لا يجاور تحصيل الدفعة', 'Writing off debt is never next to collecting a payment'],
  'rule.no-collect-without-customer': ['لا تحصيل قبل اختيار عميل', 'No collecting before a customer is chosen'],
  'rule.collect-offline': ['التحصيل مستمر عند انقطاع الاتصال', 'Collecting continues without a connection'],
}

/** Every message code of the shipped tasks → `{ ar, en }`. */
export const TASK_MESSAGES: Readonly<Record<string, TaskMessage>> = Object.freeze(
  Object.fromEntries([...section('pos.checkout', CHECKOUT), ...section('pos.shift-close', SHIFT_CLOSE), ...section('erp.customer-ledger', LEDGER)]),
)

/**
 * The text of a message code of the shipped tasks, Arabic by default; null for a code this catalogue does not
 * know and for a language other than `ar` and `en` (never a guess, never another language's text).
 */
export function labelOf(code: string, locale: 'ar' | 'en' = 'ar'): string | null {
  if (locale !== 'ar' && locale !== 'en') return null
  return Object.hasOwn(TASK_MESSAGES, code) ? (TASK_MESSAGES[code]?.[locale] ?? null) : null
}

/** Every message code a task refers to: intent, items and their fields, actions, states, events, constraints. */
export function messageCodesOf(task: TaskSpec): string[] {
  const codes = new Set<string>([task.intent.goal, task.intent.success])
  for (const item of task.information) {
    codes.add(item.label)
    for (const field of item.fields) codes.add(field.label)
  }
  for (const action of task.actions) codes.add(action.label)
  for (const state of task.states) codes.add(state.label)
  for (const transition of task.transitions) if ('event' in transition.on) codes.add(transition.on.event)
  for (const constraint of task.constraints) codes.add(constraint.label)
  return [...codes]
}
