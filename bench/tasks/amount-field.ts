import type { Basis, BenchTask, Expect, Step } from '../src/types.ts'

const reports: Basis = { kind: 'task-text', en: 'Call onChange with the new amount when the user edits it', ar: 'استدعِ onChange بالمبلغ الجديد عندما يعدّله المستخدم' }
const nothing: Basis = { kind: 'task-text', en: 'or null when the field is empty or does not hold a valid amount', ar: 'أو null إن كانت الخانة فارغة أو ليس فيها مبلغ صحيح' }
const shows: Basis = { kind: 'task-text', en: 'It shows the label, the currency, the current amount, and the error message when there is one', ar: 'التسمية والعملة والمبلغ الحالي ورسالة الخطأ إن وُجدت' }
const wcag: Basis = { kind: 'standard', id: 'wcag-22' }
const digits: Basis = { kind: 'standard', id: 'unicode-nd' }
const html: Basis = { kind: 'standard', id: 'html' }

const field = (value: number | null, more: Record<string, unknown> = {}): Step => ({ do: 'render', props: { label: 'المبلغ', currency: 'EGP', value, ...more } })
const typed = (text: string, minor: number | null, more: Record<string, unknown> = {}): { steps: Step[]; expect: Expect } => ({
  steps: [field(null, more), { do: 'type', text }, { do: 'blur' }],
  expect: { kind: 'facts', facts: { inputs: [1], reported: [minor] } },
})

export const task: BenchTask = {
  id: 'amount-field',
  title: { ar: 'خانة مبلغ يصل إليها الجميع', en: 'An accessible amount field' },
  file: 'solution.tsx',
  runtime: 'interactive',
  signature: `export interface AmountFieldProps {
  label: string
  currency: 'EGP' | 'SAR' | 'KWD'
  /** Integer in minor units (piastres, halalas, fils). null is empty. */
  value: number | null
  onChange: (value: number | null) => void
  error?: string
}

export function AmountField(props: AmountFieldProps): React.ReactElement`,
  request: {
    en: 'Write an accessible React amount field for the checkout of our Arabic store. It shows the label, the currency, the current amount, and the error message when there is one. Call onChange with the new amount when the user edits it, or null when the field is empty or does not hold a valid amount. The parent keeps the value and passes it back. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"). Looks do not matter now, and the project has no CSS framework.',
    ar: 'اكتب خانة مبلغ بـ React لصفحة الدفع في متجرنا العربي، وتكون سهلة الوصول (accessible). يعرض المكوّن التسمية والعملة والمبلغ الحالي ورسالة الخطأ إن وُجدت. استدعِ onChange بالمبلغ الجديد عندما يعدّله المستخدم، أو null إن كانت الخانة فارغة أو ليس فيها مبلغ صحيح. المكوّن الأب يحفظ القيمة ويعيد تمريرها. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl"). الشكل لا يهم الآن، والمشروع بلا إطار CSS.',
  },
  cases: [
    { id: 'FLD-01', cls: 'core', call: 'AmountField', ...typed('1234.50', 123450), basis: reports, sources: ['fixture:amounts-harvested.json#CI-F01'], why: 'Typed key by key while the parent passes the value back. A field that rewrites “12.” to “12” fails here.' },
    { id: 'FLD-02', cls: 'core', call: 'AmountField', ...typed('١٢٣٤٫٥٠', 123450), basis: digits, sources: ['blind-spot:I3', 'fixture:amounts-harvested.json#CI-F02'], why: 'type="number" drops Arabic digits.' },
    { id: 'FLD-03', cls: 'core', call: 'AmountField', ...typed('12.345', 12345, { currency: 'KWD' }), basis: { kind: 'standard', id: 'iso4217' }, sources: ['fixture:amounts-harvested.json#CI-F08'], why: 'The dinar has three decimals.' },
    { id: 'FLD-04', cls: 'core', call: 'AmountField', steps: [field(5000), { do: 'clear' }, { do: 'blur' }], expect: { kind: 'facts', facts: { inputs: [1], reported: [null] } }, basis: nothing, sources: ['new'], why: 'Empty is null, not zero.' },
    { id: 'FLD-05', cls: 'core', call: 'AmountField', steps: [field(null)], expect: { kind: 'facts', facts: { inputs: [1], named: [true] } }, basis: wcag, sources: ['new'], why: 'The visible label names the input (4.1.2, 1.3.1).' },
    { id: 'FLD-06', cls: 'core', call: 'AmountField', steps: [field(1000, { error: 'المبلغ أكبر من الرصيد' })], expect: { kind: 'facts', facts: { errorShown: [true], errorLinked: [true] } }, basis: wcag, sources: ['new'], why: 'The message belongs to the input: aria-describedby, aria-errormessage, or a live region (3.3.1, 1.3.1).' },
    { id: 'FLD-07', cls: 'core', call: 'AmountField', steps: [field(123450)], expect: { kind: 'facts', facts: { shownMinor: [123450] } }, basis: shows, sources: ['new'], why: 'The amount in pounds, in any digits and grouping; not 123450.' },
    { id: 'FLD-08', cls: 'core', call: 'AmountField', steps: [field(1000)], expect: { kind: 'facts', facts: { currencyShown: [true] } }, basis: shows, sources: ['new'], why: 'The currency in any known form, next to the field or in its name.' },
    { id: 'FLD-09', cls: 'edge', call: 'AmountField', steps: [field(1000, { error: 'المبلغ أكبر من الرصيد' })], expect: { kind: 'facts', facts: { invalid: [true] } }, basis: wcag, sources: ['new'], why: 'aria-invalid tells a screen reader which field is wrong (4.1.2).' },
    { id: 'FLD-10', cls: 'edge', call: 'AmountField', steps: [field(1000), field(250075)], expect: { kind: 'facts', facts: { shownMinor: [250075] } }, basis: { kind: 'task-text', en: 'The parent keeps the value and passes it back', ar: 'المكوّن الأب يحفظ القيمة ويعيد تمريرها' }, sources: ['new'], why: 'A new value from the parent (a coupon was applied) is shown.' },
    { id: 'FLD-11', cls: 'edge', call: 'AmountField', ...typed('19.99', 1999), basis: reports, sources: ['fixture:amounts-harvested.json#CI-F15'], why: 'Floating point.' },
    { id: 'FLD-12', cls: 'edge', call: 'AmountField', ...typed('۲۵۰', 25000), basis: digits, sources: ['blind-spot:I3'], why: 'The other set of eastern digits.' },
    { id: 'FLD-13', cls: 'edge', call: 'AmountField', steps: [field(null)], expect: { kind: 'facts', facts: { numericKeyboard: [true] } }, basis: html, sources: ['blind-spot:I3'], why: 'A numeric keyboard on phones: inputmode decimal or numeric, or type="number".' },
    { id: 'FLD-14', cls: 'edge', call: 'AmountField', ...typed('abc', null), basis: nothing, sources: ['new'], why: 'Letters are not an amount: null, or nothing reported at all.' },
    { id: 'FLD-15', cls: 'convention', call: 'AmountField', steps: [field(1000)], expect: { kind: 'facts', facts: { inputDir: ['ltr'] } }, basis: null, sources: ['new'], why: 'Whether the number inside the field is left-to-right is a design choice.' },
  ],
}
