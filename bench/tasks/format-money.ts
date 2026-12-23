import type { Basis, BenchTask } from '../src/types.ts'

const all: Basis = { kind: 'task-text', en: 'Show thousands separators, every decimal place of the currency, and the currency itself', ar: 'أظهر فواصل الآلاف، وكل الخانات العشرية للعملة، والعملة نفسها' }
const refund: Basis = { kind: 'task-text', en: 'Refunds come as negative amounts', ar: 'والمبالغ المستردة تأتي سالبة' }
const exponent: Basis = { kind: 'standard', id: 'iso4217' }
const drawn: Basis = { kind: 'standard', id: 'uax9' }

export const task: BenchTask = {
  id: 'format-money',
  title: { ar: 'عرض مبلغ في صفحة عربية', en: 'Show an amount in an Arabic page' },
  file: 'solution.ts',
  runtime: 'function',
  signature: `export type Currency = 'EGP' | 'SAR' | 'KWD'

/** \`minor\` is an integer in minor units: piastres, halalas, fils. */
export function formatMoney(minor: number, currency: Currency): string`,
  request: {
    en: 'Write the function that turns an amount into the text we show on our Arabic (right-to-left) pages, for example after "الإجمالي:" in the order summary. The input is an integer in minor units. Show thousands separators, every decimal place of the currency, and the currency itself. Refunds come as negative amounts.',
    ar: 'اكتب الدالة التي تحوّل المبلغ إلى النص الذي نعرضه في صفحاتنا العربية (من اليمين إلى اليسار)، مثلًا بعد «الإجمالي:» في ملخص الطلب. المدخل عدد صحيح بالوحدة الصغرى. أظهر فواصل الآلاف، وكل الخانات العشرية للعملة، والعملة نفسها. والمبالغ المستردة تأتي سالبة.',
  },
  cases: [
    { id: 'FMT-01', cls: 'core', call: 'formatMoney', args: [123450, 'EGP'], expect: { kind: 'money', minor: 123450, currency: 'EGP', grouped: true }, basis: all, sources: ['fixture:formatting-harvested.json#FM-F01'], why: 'The plain case.' },
    { id: 'FMT-02', cls: 'core', call: 'formatMoney', args: [123450, 'KWD'], expect: { kind: 'money', minor: 123450, currency: 'KWD' }, basis: exponent, sources: ['new'], why: '123.450 dinars; dividing by 100 shows ten times the amount.' },
    { id: 'FMT-03', cls: 'core', call: 'formatMoney', args: [100000, 'SAR'], expect: { kind: 'money', minor: 100000, currency: 'SAR', grouped: true }, basis: all, sources: ['new'], why: 'Zeros after the decimal mark stay.' },
    { id: 'FMT-04', cls: 'core', call: 'formatMoney', args: [5, 'EGP'], expect: { kind: 'money', minor: 5, currency: 'EGP' }, basis: all, sources: ['new'], why: 'Five piastres, not 0.5.' },
    { id: 'FMT-05', cls: 'core', call: 'formatMoney', args: [0, 'SAR'], expect: { kind: 'money', minor: 0, currency: 'SAR' }, basis: all, sources: ['new'], why: 'Zero is an amount.' },
    { id: 'FMT-06', cls: 'core', call: 'formatMoney', args: [-5000, 'EGP'], expect: { kind: 'money', minor: -5000, currency: 'EGP' }, basis: refund, sources: ['new'], why: 'A refund must look like one. A minus or accounting brackets.' },
    { id: 'FMT-07', cls: 'core', call: 'formatMoney', args: [123456789, 'SAR'], expect: { kind: 'money', minor: 123456789, currency: 'SAR', grouped: true }, basis: all, sources: ['new'], why: 'Two groups of thousands.' },
    { id: 'FMT-08', cls: 'edge', call: 'formatMoney', args: [123456789, 'EGP'], expect: { kind: 'money-drawn', minor: 123456789 }, basis: drawn, sources: ['blind-spot:D11'], why: 'Groups joined with ordinary spaces swap places in a right-to-left line.' },
    { id: 'FMT-09', cls: 'edge', call: 'formatMoney', args: [-123450, 'SAR'], expect: { kind: 'money-drawn', minor: -123450 }, basis: drawn, sources: ['new'], why: 'The minus must stay next to its number. Either side is accepted: the side is a preference.' },
    { id: 'FMT-10', cls: 'edge', call: 'formatMoney', args: [999999999999999, 'KWD'], expect: { kind: 'money', minor: 999999999999999, currency: 'KWD', grouped: true }, basis: all, sources: ['new'], why: 'A large safe integer keeps its last digit.' },
  ],
}
