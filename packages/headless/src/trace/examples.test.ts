// Three worked calculations, written the way an application would write them. The rates are inputs of the examples.
import { money, splitTax } from '@hayzo/arabic/money'
import { stripIsolates } from '@hayzo/arabic/messages'
import { expect, test } from 'vitest'
import { check, createTrace, diff, input, rate, readTrace, step, type TraceNodes } from './index'

const egp = (minor: number) => money(minor, 'EGP')
const clean = (lines: readonly string[]) => lines.map((line) => stripIsolates(line).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u061c\u200e\u200f]/g, ''))

const menu = (at: string) => ({ from: 'قائمة الأسعار', at })

/** Prices include tax; a discount comes off first, service is charged on what is left, tax is found inside the total. */
const bill = () =>
  createTrace(
    {
      grillPrice: input(egp(18500), { label: 'سعر المشويات', source: menu('2026-12-01') }),
      grillCount: input(2, { label: 'عدد المشويات', source: { by: 'منى', at: '2026-12-23T21:10+02:00' } }),
      juicePrice: input(egp(4550), { label: 'سعر العصير', source: menu('2026-12-01') }),
      juiceCount: input(3, { label: 'عدد العصير', source: { by: 'منى', at: '2026-12-23T21:10+02:00' } }),
      discountRate: rate(10, { label: 'نسبة الخصم', source: { by: 'مدير الصالة', ref: 'PROMO-7' } }),
      serviceRate: rate(12, { label: 'نسبة الخدمة' }),
      taxRate: rate(14, { label: 'نسبة الضريبة' }),
      grill: step.multiply('grillPrice', 'grillCount', { label: 'المشويات' }),
      juice: step.multiply('juicePrice', 'juiceCount', { label: 'العصير' }),
      items: step.sum(['grill', 'juice'], { label: 'مجموع الأصناف' }),
      discountExact: step.percentOf('items', 'discountRate', { label: 'الخصم قبل التقريب' }),
      discount: step.round('discountExact', { mode: 'half-up', label: 'الخصم' }),
      afterDiscount: step.subtract('items', 'discount', { label: 'بعد الخصم' }),
      serviceExact: step.percentOf('afterDiscount', 'serviceRate', { label: 'الخدمة قبل التقريب' }),
      service: step.round('serviceExact', { mode: 'half-up', label: 'الخدمة' }),
      total: step.sum(['afterDiscount', 'service'], { label: 'الإجمالي' }),
      taxExact: step.percentIncluded('total', 'taxRate', { label: 'الضريبة قبل التقريب' }),
      tax: step.round('taxExact', { mode: 'half-up', label: 'الضريبة' }),
      net: step.subtract('total', 'tax', { label: 'الصافي' }),
    },
    { checks: [check.addsUp('total', ['net', 'tax']), check.wholeUnits(['discount', 'service', 'tax', 'net'])] },
  )

test('TRC-40 a restaurant bill with a discount, a service charge and tax inside the prices explains every line of itself', () => {
  const trace = bill()
  // 370.00 + 136.50 = 506.50; −50.65; +54.70; tax inside 510.55 at 14%.
  expect(trace.money('items')).toEqual(egp(50650))
  expect(trace.money('discount')).toEqual(egp(5065))
  expect(trace.money('service')).toEqual(egp(5470))
  expect(trace.money('total')).toEqual(egp(51055))
  expect(trace.money('tax')).toEqual(splitTax(egp(51055), 14, { amountIs: 'gross' }).tax)
  expect(trace.check()).toEqual({ ok: true, checked: 2, failures: [] })

  const lines = clean(trace.explain('tax', { numerals: 'arab' }).sentences)
  expect(lines[0]).toBe('الضريبة: ٦٢٫٧٠ ج.م، بعد تقريب الضريبة قبل التقريب (نحو ٦٢٫٦٩٩١٢٢ ج.م) إلى مضاعفات ٠٫٠١ ج.م (إلى الأقرب، والنصف يبتعد عن الصفر)، وفرق التقريب زيادة نحو ٠٫٠٠٠٨٧٧ ج.م.')
  expect(lines[1]).toBe('الضريبة قبل التقريب: نحو ٦٢٫٦٩٩١٢٢ ج.م، الجزء المتضمَّن في الإجمالي (٥١٠٫٥٥ ج.م) بتطبيق نسبة الضريبة (١٤٪)، أي ١٤ من كل ١١٤.')
  expect(lines[2]).toBe('الإجمالي: ٥١٠٫٥٥ ج.م، حاصل جمع بندين: بعد الخصم (٤٥٥٫٨٥ ج.م) والخدمة (٥٤٫٧٠ ج.م).')
  expect(lines).toContain('عدد المشويات: ٢، مُدخل، الإدخال بواسطة منى، الوقت ٢٣ ديسمبر ٢٠٢٦، الساعة ٢١:١٠.')
  expect(lines).toContain('نسبة الخدمة: ١٢٪، مُدخل، والمصدر غير مسجَّل.')

  const english = clean(trace.explain('service', { locale: 'en' }).sentences)
  expect(english[0]).toBe('الخدمة: EGP 54.70, after rounding الخدمة قبل التقريب (EGP 54.702) to multiples of EGP 0.01 (to the nearest, halves away from zero); the rounding difference is down EGP 0.002.')
})

test('TRC-41 a shift close with a variance says how much is short, what was expected, and what a recount would change', () => {
  const shift = createTrace({
    opening: input(egp(50000), { label: 'رصيد البداية', source: { by: 'كريم', at: '2026-12-23T09:00' } }),
    cashSales: input(egp(1284075), { label: 'مبيعات نقدية', source: { from: 'نقطة البيع', ref: 'POS-3' } }),
    refunds: input(egp(15000), { label: 'مرتجعات نقدية', source: { from: 'نقطة البيع', ref: 'POS-3' } }),
    paidOut: input(egp(20000), { label: 'مصروفات من الدرج', source: { by: 'كريم' } }),
    n200: input(60, { label: 'عدد ورق المئتين' }),
    n50: input(17, { label: 'عدد ورق الخمسين' }),
    coins: input(egp(4075), { label: 'العملات المعدنية' }),
    face200: input(egp(20000), { label: 'فئة المئتين' }),
    face50: input(egp(5000), { label: 'فئة الخمسين' }),
    in: step.sum(['opening', 'cashSales'], { label: 'الداخل' }),
    out: step.sum(['refunds', 'paidOut'], { label: 'الخارج' }),
    expected: step.subtract('in', 'out', { label: 'المتوقع في الدرج' }),
    notes200: step.multiply('face200', 'n200', { label: 'ورق المئتين' }),
    notes50: step.multiply('face50', 'n50', { label: 'ورق الخمسين' }),
    counted: step.sum(['notes200', 'notes50', 'coins'], { label: 'المعدود' }),
    variance: step.variance('counted', 'expected', { label: { ar: 'فرق الدرج', en: 'Drawer variance' } }),
  })
  expect(shift.money('expected')).toEqual(egp(1299075))
  expect(shift.money('counted')).toEqual(egp(1289075))
  expect(shift.money('variance')).toEqual(egp(-10000))
  expect(clean(shift.explain('variance').sentences)[0]).toBe('فرق الدرج: عجز 100.00 ج.م، إذ إن المعدود (12,890.75 ج.م) أقل من المتوقع في الدرج (12,990.75 ج.م).')

  const recount = shift.whatIf({ n50: { value: 19, source: { by: 'منى', from: 'إعادة العدّ', at: '2026-12-23T23:40' } } })
  expect(clean(recount.explain('variance').sentences)[0]).toContain('لا فرق')
  const why = diff(shift, recount, 'variance')
  expect(why.contributions.map((each) => [each.ids, each.amount.numerator])).toEqual([[['n50'], 10000n]])
  expect(clean(why.sentences)).toEqual(['فرق الدرج: من -100.00 ج.م إلى 0.00 ج.م، أي زيادة 100.00 ج.م.', 'تغيير عدد ورق الخمسين من 17 إلى 19: زيادة 100.00 ج.م (المصدر إعادة العدّ، الإدخال بواسطة منى، الوقت 23 ديسمبر 2026، الساعة 23:40).'])
})

test('TRC-42 an order edited after payment: the amount still due is attributed to the added line, the changed quantity and the discount rule', () => {
  const order = (nodes: TraceNodes, lines: string[], discount: TraceNodes[string]) =>
    createTrace({
      bookPrice: input(egp(12000), { label: 'سعر الكتاب' }),
      penPrice: input(egp(1550), { label: 'سعر القلم' }),
      penCount: input(2, { label: 'عدد الأقلام' }),
      paid: input(egp(15100), { label: 'المدفوع', source: { ref: 'PAY-881' } }),
      pens: step.multiply('penPrice', 'penCount', { label: 'الأقلام' }),
      ...nodes,
      items: step.sum(lines, { label: 'مجموع البنود' }),
      discount,
      total: step.subtract('items', 'discount', { label: 'الإجمالي' }),
      due: step.subtract('total', 'paid', { label: 'المستحق' }),
    })
  const paidOrder = order({}, ['bookPrice', 'pens'], input(egp(0), { label: 'الخصم' }))
  expect(paidOrder.money('due')).toEqual(egp(0))
  // The document stored with the payment is what the edit is compared with later.
  const stored = readTrace(JSON.parse(JSON.stringify(paidOrder)))

  const edited = order(
    { bagPrice: input(egp(9900), { label: 'الحقيبة' }), five: rate(5, { label: 'نسبة الخصم' }), exact: step.percentOf('items', 'five', { label: 'الخصم قبل التقريب' }) },
    ['bookPrice', 'pens', 'bagPrice'],
    step.round('exact', { mode: 'half-up', label: 'الخصم' }),
  ).whatIf({ penCount: 3 })
  const why = diff(stored, edited, 'due')
  expect(why.contributions.map((each) => [each.type, each.ids[0], each.amount.numerator])).toEqual([
    ['input', 'penCount', 1550n],
    ['added', 'bagPrice', 9900n],
    ['rule', 'discount', -1328n],
  ])
  expect(why.change).toMatchObject({ kind: 'money', money: egp(10122) })
  expect(edited.money('due')).toEqual(egp(10122))
  expect(clean(why.sentences)).toEqual([
    'المستحق: من 0.00 ج.م إلى 101.22 ج.م، أي زيادة 101.22 ج.م.',
    'تغيير عدد الأقلام من 2 إلى 3: زيادة 15.50 ج.م (المصدر غير مسجَّل).',
    'إضافة الحقيبة: زيادة 99.00 ج.م.',
    'تغيير طريقة حساب الخصم: نقص 13.28 ج.م.',
    'الأنصبة محسوبة بتطبيق التغييرات واحدًا بعد الآخر بهذا الترتيب، ولبعضها أثر مختلف لو حدث وحده.',
  ])
})
