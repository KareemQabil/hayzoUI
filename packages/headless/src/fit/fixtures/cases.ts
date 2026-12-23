/** Thirty realistic places where an Arabic interface runs out of room. Test data: not exported by the module. */
import { money } from '@hayzo/arabic/money'
import { moneyVariants, numberVariants, type FitVariant } from '../variants'
import type { FitItem } from '../fit'

export interface FitCase {
  readonly name: string
  readonly kind: 'toolbar' | 'table' | 'receipt'
  readonly items: readonly FitItem[]
  /** One width for the line, or one per cell. Pixels at 14px text; columns for receipts. */
  readonly width: number | readonly number[]
  readonly gap?: number
}

const label = (id: string, variants: readonly FitVariant[], more: Partial<FitItem> = {}): FitItem => ({ id, variants, ...more })
const egp = (minor: number) => money(minor, 'EGP')
const pay = (id: string, minor: number, more: Partial<FitItem> = {}): FitItem => label(id, moneyVariants(egp(minor), { numerals: 'arab', currencyShown: true }), { priority: 9, ...more })

const total: readonly FitVariant[] = ['المبلغ المستحق شامل الضريبة', 'المبلغ المستحق', 'المستحق']

export const CASES: readonly FitCase[] = [
  // Toolbars and buttons: one line, 14px, 24px between labels (padding included).
  { name: 'document actions, tablet', kind: 'toolbar', gap: 24, width: 420, items: [label('save', ['حفظ التغييرات', 'حفظ'], { priority: 2 }), label('print', ['طباعة الفاتورة', 'طباعة']), label('share', ['مشاركة مع العميل', 'مشاركة']), label('export', ['تصدير إلى ملف', 'تصدير'])] },
  { name: 'document actions, phone', kind: 'toolbar', gap: 24, width: 230, items: [label('save', ['حفظ التغييرات', 'حفظ'], { priority: 2 }), label('print', ['طباعة الفاتورة', 'طباعة']), label('share', ['مشاركة مع العميل', 'مشاركة']), label('export', ['تصدير إلى ملف', 'تصدير'])] },
  { name: 'checkout button with its amount', kind: 'toolbar', gap: 8, width: 190, items: [label('action', ['تأكيد الطلب والدفع الآن', 'تأكيد الطلب والدفع', 'الدفع الآن', 'الدفع']), pay('amount', 1_234_550)] },
  { name: 'cancel without refund', kind: 'toolbar', gap: 24, width: 250, items: [label('keep', ['الإبقاء على الحجز', 'الإبقاء']), label('cancel', ['إلغاء الحجز دون استرداد المبلغ', 'إلغاء دون استرداد'], { priority: 3 })] },
  { name: 'delete that cannot be undone', kind: 'toolbar', width: 150, items: [label('delete', ['حذف نهائي لا يمكن التراجع عنه', 'حذف لا رجعة فيه'])] },
  { name: 'point-of-sale tabs', kind: 'toolbar', gap: 20, width: 330, items: [label('open', ['الطلبات المفتوحة', 'المفتوحة']), label('ready', ['الطلبات الجاهزة للتسليم', 'الجاهزة للتسليم', 'الجاهزة']), label('unpaid', ['الطلبات غير المدفوعة', 'غير المدفوعة'])] },
  { name: 'filter chips', kind: 'toolbar', gap: 20, width: 300, items: [label('period', ['آخر 30 يومًا', '30 يومًا'], { priority: 1 }), label('status', ['الحالة: قيد المراجعة', 'قيد المراجعة'], { priority: 1 }), label('branch', ['فرع مدينة نصر', 'مدينة نصر'])] },
  { name: 'shift header', kind: 'toolbar', gap: 16, width: 270, items: [label('shift', ['الوردية المسائية رقم 12', 'المسائية 12', 'وردية 12']), label('cashier', ['أمين الصندوق: كريم عبد الرحمن', 'كريم عبد الرحمن', 'كريم'], { priority: -1 }), label('state', ['لم تُغلق بعد'], { priority: 5 })] },
  { name: 'pager', kind: 'toolbar', gap: 16, width: 170, items: [label('prev', ['الصفحة السابقة', 'السابق']), label('at', ['الصفحة 3 من 120', '3 من 120'], { priority: 2 }), label('next', ['الصفحة التالية', 'التالي'])] },
  { name: 'dashboard figure', kind: 'toolbar', gap: 8, width: 150, items: [label('name', ['زيارات المتجر هذا الشهر', 'زيارات الشهر', 'الزيارات']), label('value', numberVariants(1_284_500, { numerals: 'arab', compact: true }), { priority: 4 })] },

  // Table headers: a cell of its own for each label.
  { name: 'invoice lines', kind: 'table', width: [120, 60, 82, 82], items: [label('item', ['وصف الصنف أو الخدمة', 'وصف الصنف', 'الصنف']), label('qty', ['الكمية المطلوبة', 'الكمية']), label('price', ['سعر الوحدة قبل الضريبة', 'السعر قبل الضريبة', 'سعر الوحدة']), label('sum', ['الإجمالي شامل الضريبة', 'شامل الضريبة', 'الإجمالي'])] },
  { name: 'invoice lines, wide', kind: 'table', width: [160, 110, 150, 150], items: [label('item', ['وصف الصنف أو الخدمة', 'وصف الصنف', 'الصنف']), label('qty', ['الكمية المطلوبة', 'الكمية']), label('price', ['سعر الوحدة قبل الضريبة', 'السعر قبل الضريبة', 'سعر الوحدة']), label('sum', ['الإجمالي شامل الضريبة', 'شامل الضريبة', 'الإجمالي'])] },
  { name: 'stock', kind: 'table', width: [90, 90, 90], items: [label('left', ['الرصيد المتبقي في المخزن', 'الرصيد المتبقي', 'الرصيد']), label('min', ['الحد الأدنى لإعادة الطلب', 'حد إعادة الطلب', 'حد الطلب']), label('none', ['أصناف غير متوفرة حاليًا', 'غير متوفرة'])] },
  { name: 'attendance', kind: 'table', width: [100, 100, 100], items: [label('in', ['وقت تسجيل الحضور', 'وقت الحضور', 'الحضور']), label('out', ['وقت تسجيل الانصراف', 'وقت الانصراف', 'الانصراف']), label('abs', ['الغياب بدون إذن مسبق', 'غياب بدون إذن'])] },
  { name: 'aging of debts', kind: 'table', width: [92, 92, 92], items: [label('a', ['متأخر من 1 إلى 30 يومًا', 'من 1 إلى 30']), label('b', ['متأخر من 31 إلى 60 يومًا', 'من 31 إلى 60']), label('c', ['متأخر أكثر من 60 يومًا', 'أكثر من 60'])] },
  { name: 'customers', kind: 'table', width: [84, 110, 84], items: [label('name', ['اسم العميل بالكامل', 'اسم العميل', 'العميل']), label('last', ['تاريخ آخر عملية شراء', 'آخر عملية شراء', 'آخر شراء']), label('due', total)] },
  { name: 'deliveries', kind: 'table', width: [100, 74, 120], items: [label('to', ['عنوان التوصيل بالتفصيل', 'عنوان التوصيل', 'العنوان']), label('driver', ['مندوب التوصيل', 'المندوب']), label('state', ['لم يتم التسليم بعد', 'لم يُسلَّم'])] },
  { name: 'payments', kind: 'table', width: [110, 100, 78], items: [label('ref', ['الرقم المرجعي للعملية', 'الرقم المرجعي', 'المرجع']), label('how', ['طريقة الدفع المستخدمة', 'طريقة الدفع']), label('amount', total)] },
  { name: 'returns', kind: 'table', width: [110, 110], items: [label('no', ['أصناف لا تُرد ولا تُستبدل', 'لا تُرد ولا تُستبدل']), label('yes', ['أصناف قابلة للاسترداد', 'قابلة للاسترداد', 'تُسترد'])] },
  { name: 'report columns', kind: 'table', width: [90, 90, 100], items: [label('sales', moneyVariants(egp(123_456_700), { purpose: 'statistic', compact: true })), label('orders', numberVariants(48_210, { compact: true })), label('avg', moneyVariants(egp(2_560_85), {}))] },

  // Receipts: 32 columns, the label on one side and the amount on the other, one space between.
  { name: 'receipt total', kind: 'receipt', gap: 1, width: 32, items: [label('total', total), pay('amount', 1_234_550)] },
  { name: 'receipt total, 24 columns', kind: 'receipt', gap: 1, width: 24, items: [label('total', total), pay('amount', 1_234_550)] },
  { name: 'receipt tax line', kind: 'receipt', gap: 1, width: 32, items: [label('tax', ['ضريبة القيمة المضافة المتضمَّنة 14%', 'الضريبة المتضمَّنة 14%', 'ضريبة 14%']), pay('amount', 151_611)] },
  { name: 'receipt discount', kind: 'receipt', gap: 1, width: 32, items: [label('off', ['خصم برنامج الولاء للعملاء الدائمين', 'خصم برنامج الولاء', 'خصم الولاء']), pay('amount', -25_000)] },
  { name: 'receipt item with a size', kind: 'receipt', gap: 1, width: 32, items: [label('item', ['بيتزا خضراوات حجم كبير 40 سم', 'بيتزا خضراوات 40 سم', 'بيتزا 40 سم']), pay('amount', 21_500)] },
  { name: 'receipt item without sugar', kind: 'receipt', gap: 1, width: 32, items: [label('item', ['قهوة تركية مضبوطة بدون سكر إضافي', 'قهوة تركية بدون سكر', 'قهوة بدون سكر']), pay('amount', 4_500)] },
  { name: 'receipt change', kind: 'receipt', gap: 1, width: 24, items: [label('change', ['الباقي المستحق للعميل', 'الباقي للعميل', 'الباقي']), pay('amount', 6_450)] },
  { name: 'receipt footer', kind: 'receipt', width: 32, items: [label('note', ['البضاعة المباعة لا تُرد بعد مرور 14 يومًا', 'لا تُرد البضاعة بعد 14 يومًا', 'لا رد بعد 14 يومًا'])] },
  { name: 'receipt three figures', kind: 'receipt', gap: 1, width: 32, items: [label('item', ['عصير برتقال طازج', 'عصير برتقال', 'برتقال']), label('qty', ['3 × 45.50']), pay('amount', 13_650)] },
  { name: 'receipt unpaid stamp', kind: 'receipt', gap: 1, width: 20, items: [label('state', ['فاتورة غير مدفوعة بالكامل', 'غير مدفوعة بالكامل', 'غير مدفوعة'], { priority: 1 })] },
]
