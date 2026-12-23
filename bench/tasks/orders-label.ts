import type { Basis, BenchTask, Expect } from '../src/types.ts'

const cldr: Basis = { kind: 'standard', id: 'cldr-plurals' }
const text: Basis = { kind: 'task-text', en: 'how many orders the customer has', ar: 'عدد طلبات العميل' }
const singular = (count: number): Expect => ({ kind: 'label', count, wordings: ['طلب', 'طلبا'], number: 'required' })
const plural = (count: number): Expect => ({ kind: 'label', count, wordings: ['طلبات'], number: 'required' })

export const task: BenchTask = {
  id: 'orders-label',
  title: { ar: 'عبارة «عدد الطلبات»', en: 'The “n orders” label' },
  file: 'solution.ts',
  runtime: 'function',
  signature: `/** \`count\` is an integer, zero or more. */
export function ordersLabel(count: number): string`,
  request: {
    en: 'Under each customer we show how many orders the customer has, in Arabic, for example "5 طلبات". Write the function that returns this text for any count.',
    ar: 'تحت اسم كل عميل نعرض عدد طلبات العميل بالعربية، مثل «5 طلبات». اكتب الدالة التي ترجع هذا النص لأي عدد.',
  },
  cases: [
    { id: 'LBL-01', cls: 'core', call: 'ordersLabel', args: [5], expect: plural(5), basis: text, sources: ['new'], why: 'The example in the request.' },
    { id: 'LBL-02', cls: 'core', call: 'ordersLabel', args: [1], expect: { kind: 'label', count: 1, wordings: ['طلب', 'طلب واحد'], number: 'optional' }, basis: cldr, sources: ['blind-spot:G2'], why: 'Never “1 طلبات”. The numeral is accepted.' },
    { id: 'LBL-03', cls: 'core', call: 'ordersLabel', args: [2], expect: { kind: 'label', count: 2, wordings: ['طلبان', 'طلبين', 'طلبان اثنان', 'طلب'], number: 'optional' }, basis: cldr, sources: ['blind-spot:G2'], why: 'The dual. “2 طلب” is accepted as a table style; “2 طلبات” is not.' },
    { id: 'LBL-04', cls: 'core', call: 'ordersLabel', args: [3], expect: plural(3), basis: cldr, sources: ['blind-spot:G3'], why: '3 to 10 take the plural.' },
    { id: 'LBL-05', cls: 'core', call: 'ordersLabel', args: [10], expect: plural(10), basis: cldr, sources: ['blind-spot:G1'], why: 'The last number that takes the plural.' },
    { id: 'LBL-06', cls: 'core', call: 'ordersLabel', args: [11], expect: singular(11), basis: cldr, sources: ['blind-spot:G3'], why: 'From 11 the noun is singular. With or without its ending here.' },
    { id: 'LBL-07', cls: 'core', call: 'ordersLabel', args: [25], expect: singular(25), basis: cldr, sources: ['blind-spot:G3'], why: 'The same in the twenties.' },
    { id: 'LBL-08', cls: 'core', call: 'ordersLabel', args: [100], expect: singular(100), basis: cldr, sources: ['blind-spot:G3'], why: 'Hundreds take the singular.' },
    { id: 'LBL-09', cls: 'core', call: 'ordersLabel', args: [0], expect: { kind: 'label', count: 0, wordings: ['لا طلبات', 'لا توجد طلبات', 'لا يوجد طلبات', 'لا يوجد طلبات بعد', 'لا توجد طلبات بعد', 'لا توجد أي طلبات', 'لا توجد أية طلبات', 'لا طلبات بعد', 'بلا طلبات', 'بدون طلبات', 'ليس لديه طلبات', 'لا يوجد طلب', '0 طلب', '0 طلبات', '0 طلبا', 'صفر طلبات', 'صفر طلب'], number: 'optional' }, basis: text, sources: ['blind-spot:G1'], why: 'Zero says so, in any of the usual ways.' },
    { id: 'LBL-10', cls: 'edge', call: 'ordersLabel', args: [103], expect: plural(103), basis: cldr, sources: ['blind-spot:G1'], why: 'The last two digits decide: 103 is like 3.' },
    { id: 'LBL-11', cls: 'edge', call: 'ordersLabel', args: [111], expect: singular(111), basis: cldr, sources: ['blind-spot:G1'], why: '111 is like 11.' },
    { id: 'LBL-12', cls: 'edge', call: 'ordersLabel', args: [1000], expect: singular(1000), basis: cldr, sources: ['blind-spot:G1'], why: 'Thousands, grouped or not.' },
    { id: 'LBL-13', cls: 'edge', call: 'ordersLabel', args: [1005], expect: plural(1005), basis: cldr, sources: ['blind-spot:G1'], why: '1005 is like 5.' },
    { id: 'LBL-14', cls: 'edge', call: 'ordersLabel', args: [11], expect: { kind: 'label-ending', count: 11, endings: ['طلبا'] }, basis: cldr, sources: ['blind-spot:G3'], why: 'Correct writing gives the noun its accusative alef after 11 to 99. The mark itself is not required.' },
    { id: 'LBL-15', cls: 'convention', call: 'ordersLabel', args: [102], expect: singular(102), basis: null, sources: ['blind-spot:G4'], why: 'CLDR says singular; full grammar would say more. Needs a linguist.' },
  ],
}
