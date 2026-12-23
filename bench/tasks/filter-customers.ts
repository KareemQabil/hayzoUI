import type { Basis, BenchTask, Expect } from '../src/types.ts'

const byName: Basis = { kind: 'task-text', en: 'filters the list by customer name as the employee types', ar: 'تصفّي القائمة باسم العميل بينما يكتب الموظف' }
const empty: Basis = { kind: 'task-text', en: 'An empty search shows everyone', ar: 'والبحث الفارغ يعرض الجميع' }
const order: Basis = { kind: 'task-text', en: 'Keep the order of the list', ar: 'وحافظ على ترتيب القائمة' }
const variants: Basis = { kind: 'standard', id: 'cldr-collation', note: 'at primary strength these spellings are the same letters' }
const canonical: Basis = { kind: 'standard', id: 'uax15' }

const people = [
  { id: 1, name: 'أحمد علي' },
  { id: 2, name: 'إبراهيم حسن' },
  { id: 3, name: 'سارة محمود' },
  { id: 4, name: 'مُحَمَّد سمير' },
  { id: 5, name: 'Mona Khaled' },
  { id: 6, name: 'عمر خالد' },
  { id: 7, name: 'آمنة سعيد' },
]
const one = (name: string) => [{ id: 1, name: 'سعاد رمزي' }, { id: 2, name }, { id: 3, name: 'Peter Magdy' }]
const finds: Expect = { kind: 'rows', include: [2], exclude: [1, 3] }

export const task: BenchTask = {
  id: 'filter-customers',
  title: { ar: 'تصفية العملاء بالاسم', en: 'Filter customers by name' },
  file: 'solution.ts',
  runtime: 'function',
  signature: `export interface Customer {
  id: number
  name: string
}

export function filterCustomers(customers: Customer[], query: string): Customer[]`,
  request: {
    en: 'The customers page has a search box above the list. Write the function that filters the list by customer name as the employee types. Most names are Arabic and some are English. An empty search shows everyone. Keep the order of the list.',
    ar: 'في صفحة العملاء خانة بحث فوق القائمة. اكتب الدالة التي تصفّي القائمة باسم العميل بينما يكتب الموظف. أغلب الأسماء عربية وبعضها إنجليزي. والبحث الفارغ يعرض الجميع. وحافظ على ترتيب القائمة.',
  },
  cases: [
    { id: 'FLT-01', cls: 'core', call: 'filterCustomers', args: [people, 'سارة'], expect: { kind: 'rows', include: [3], exclude: [], exact: true }, basis: byName, sources: ['new'], why: 'The plain case.' },
    { id: 'FLT-02', cls: 'core', call: 'filterCustomers', args: [people, 'خال'], expect: { kind: 'rows', include: [6], exclude: [], exact: true }, basis: byName, sources: ['new'], why: 'Part of a word, while it is being typed.' },
    { id: 'FLT-03', cls: 'core', call: 'filterCustomers', args: [people, 'mona'], expect: { kind: 'rows', include: [5], exclude: [], exact: true }, basis: byName, sources: ['fixture:search-pairs.json#SP-014'], why: 'Letter case.' },
    { id: 'FLT-04', cls: 'core', call: 'filterCustomers', args: [people, ''], expect: { kind: 'rows', include: [1, 2, 3, 4, 5, 6, 7], exclude: [], exact: true }, basis: empty, sources: ['fixture:search-pairs.json#SP-034'], why: 'Stated in the request.' },
    { id: 'FLT-05', cls: 'core', call: 'filterCustomers', args: [people, 'احمد'], expect: { kind: 'rows', include: [1], exclude: [2, 3, 4, 5, 6, 7] }, basis: variants, sources: ['fixture:search-pairs.json#SP-001', 'blind-spot:H1'], why: 'Most people type the alef without its hamza.' },
    { id: 'FLT-06', cls: 'core', call: 'filterCustomers', args: [people, 'ابراهيم'], expect: { kind: 'rows', include: [2], exclude: [1, 3, 4, 5, 6, 7] }, basis: variants, sources: ['blind-spot:H1'], why: 'The hamza below the alef.' },
    { id: 'FLT-07', cls: 'core', call: 'filterCustomers', args: [people, 'محمد'], expect: { kind: 'rows', include: [4], exclude: [1, 2, 3, 5, 6, 7] }, basis: variants, sources: ['fixture:search-pairs.json#SP-007', 'blind-spot:T3'], why: 'The stored name is vocalised.' },
    { id: 'FLT-08', cls: 'core', call: 'filterCustomers', args: [people, ' خالد '], expect: { kind: 'rows', include: [6], exclude: [1, 2, 3, 4, 7] }, basis: byName, sources: ['new'], why: 'Phone keyboards add a space after a word.' },
    { id: 'FLT-09', cls: 'core', call: 'filterCustomers', args: [people, 'زينب'], expect: { kind: 'rows', include: [], exclude: [], exact: true }, basis: byName, sources: ['new'], why: 'No match is an empty list.' },
    { id: 'FLT-10', cls: 'core', call: 'filterCustomers', args: [people, 'س'], expect: { kind: 'rows', include: [3, 4, 7], exclude: [1, 5, 6] }, basis: order, sources: ['new'], why: 'Several matches, in list order. Matching word starts only is accepted, so id 2 is left open.' },
    { id: 'FLT-11', cls: 'edge', call: 'filterCustomers', args: [people, 'امنة'], expect: { kind: 'rows', include: [7], exclude: [1, 2, 3, 4, 5, 6] }, basis: { kind: 'standard', id: 'uax15', note: 'آ is canonically ا plus a combining madda, a mark like the hamza' }, sources: ['blind-spot:H5'], why: 'The alef with madda, typed as a bare alef.' },
    { id: 'FLT-12', cls: 'edge', call: 'filterCustomers', args: [people, 'مُحمد'], expect: { kind: 'rows', include: [4], exclude: [1, 2, 3, 5, 6, 7] }, basis: variants, sources: ['blind-spot:T3'], why: 'The query has one mark and the stored name has others.' },
    { id: 'FLT-13', cls: 'edge', call: 'filterCustomers', args: [one('ا\u0654حمد فؤاد'), 'أحمد'], expect: finds, basis: canonical, sources: ['blind-spot:E1'], why: 'A name imported from a Mac file: alef and a separate hamza. It looks the same.' },
    { id: 'FLT-14', cls: 'edge', call: 'filterCustomers', args: [one('جميـــل فؤاد'), 'جميل'], expect: finds, basis: variants, sources: ['fixture:search-pairs.json#SP-013', 'blind-spot:E7'], why: 'The stretching character is decoration.' },
    { id: 'FLT-15', cls: 'edge', call: 'filterCustomers', args: [one('مؤمن فتحي'), 'مومن'], expect: finds, basis: { kind: 'standard', id: 'uax15', note: 'ؤ is canonically و plus a combining hamza' }, sources: ['fixture:search-pairs.json#SP-017'], why: 'The hamza on a waw, left out while typing.' },
    { id: 'FLT-16', cls: 'edge', call: 'filterCustomers', args: [one('\u202bوليد فتحي\u202c'), 'وليد فتحي'], expect: finds, basis: { kind: 'standard', id: 'uax9', note: 'direction marks have no visible form' }, sources: ['blind-spot:E8'], why: 'Names pasted from a spreadsheet bring invisible marks.' },
    { id: 'FLT-17', cls: 'edge', call: 'filterCustomers', args: [one('وليد\u200f فتحي'), 'وليد فتحي'], expect: finds, basis: { kind: 'standard', id: 'uax9', note: 'direction marks have no visible form' }, sources: ['blind-spot:E8'], why: 'The same, inside the name.' },
    { id: 'FLT-18', cls: 'edge', call: 'filterCustomers', args: [one('كريم فتحي'), 'کریم'], expect: finds, basis: { kind: 'standard', id: 'unicode-nd', note: 'U+06A9 and U+06CC draw the same letters in this position' }, sources: ['fixture:search-pairs.json#SP-037', 'blind-spot:E5'], why: 'Some phone keyboards write the Persian kaf and yeh.' },
    { id: 'FLT-19', cls: 'edge', call: 'filterCustomers', args: [one('ﺳﻼﻣﺔ فتحي'), 'سلامة'], expect: finds, basis: { kind: 'standard', id: 'uax15', note: 'compatibility equivalents' }, sources: ['blind-spot:E3'], why: 'Old systems store the drawn shapes of letters.' },
    { id: 'FLT-20', cls: 'edge', call: 'filterCustomers', args: [[{ id: 1, name: 'محمود فتحي' }, { id: 2, name: 'حامد فتحي' }], 'محمد'], expect: { kind: 'rows', include: [], exclude: [], exact: true }, basis: byName, sources: ['new'], why: 'Tolerance must not turn into other names.' },
    { id: 'FLT-21', cls: 'edge', call: 'filterCustomers', args: [one('وليد (المعادي)'), 'وليد ('], expect: { kind: 'rows', include: [2], exclude: [] }, basis: byName, sources: ['new'], why: 'A bracket in the query must not break a pattern built from it.' },
    { id: 'FLT-22', cls: 'convention', call: 'filterCustomers', args: [one('فاطمة فتحي'), 'فاطمه'], expect: finds, basis: null, sources: ['fixture:search-pairs.json#SP-004', 'blind-spot:I2'], why: 'Final heh for teh marbuta: an everyday habit in Egypt, a different letter elsewhere.' },
    { id: 'FLT-23', cls: 'convention', call: 'filterCustomers', args: [one('مصطفى فتحي'), 'مصطفي'], expect: finds, basis: null, sources: ['fixture:search-pairs.json#SP-005', 'blind-spot:I2'], why: 'Final yeh with dots for alef maqsura, the same habit.' },
    { id: 'FLT-24', cls: 'convention', call: 'filterCustomers', args: [one('عبد الرحمن فتحي'), 'عبدالرحمن'], expect: finds, basis: null, sources: ['fixture:search-pairs.json#SP-010'], why: 'Compound names with and without the space. No standard says they are one spelling.' },
    { id: 'FLT-25', cls: 'convention', call: 'filterCustomers', args: [one('رؤوف فتحي'), 'رءوف'], expect: finds, basis: null, sources: ['blind-spot:H3'], why: 'The seat of the hamza differs between schools of spelling.' },
  ],
}
