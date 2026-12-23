import type { Basis, BenchTask, Expect } from '../src/types.ts'

const alphabetical: Basis = { kind: 'task-text', en: 'in alphabetical order', ar: 'ترتيبًا أبجديًّا' }
const fresh: Basis = { kind: 'task-text', en: 'Return a new list and leave the original as it is', ar: 'ترجع قائمة جديدة وتترك الأصلية كما هي' }
const cldr: Basis = { kind: 'standard', id: 'cldr-collation' }
const lists = (...values: string[][]): Expect => ({ kind: 'any-of', values })

export const task: BenchTask = {
  id: 'sort-names',
  title: { ar: 'ترتيب الأسماء العربية', en: 'Sort Arabic names' },
  file: 'solution.ts',
  runtime: 'function',
  signature: 'export function sortNames(names: string[]): string[]',
  request: {
    en: 'Write the function that puts a list of Arabic customer names in alphabetical order for display. Return a new list and leave the original as it is.',
    ar: 'اكتب الدالة التي ترتّب قائمة أسماء عملاء عربية ترتيبًا أبجديًّا للعرض. ترجع قائمة جديدة وتترك الأصلية كما هي.',
  },
  cases: [
    { id: 'SRT-01', cls: 'core', call: 'sortNames', args: [['ياسر', 'بدر', 'سمير', 'خالد']], expect: lists(['بدر', 'خالد', 'سمير', 'ياسر']), basis: alphabetical, sources: ['new'], why: 'The plain case.' },
    { id: 'SRT-02', cls: 'core', call: 'sortNames', args: [['بدر', 'احمد', 'أمل', 'أحمد']], expect: lists(['أحمد', 'احمد', 'أمل', 'بدر'], ['احمد', 'أحمد', 'أمل', 'بدر']), basis: cldr, sources: ['blind-spot:S1'], why: 'By code point every أ comes before every ا, so the two spellings of one name are separated.' },
    { id: 'SRT-03', cls: 'core', call: 'sortNames', args: [['بدر', 'إيمان', 'انس', 'أسامة']], expect: lists(['أسامة', 'انس', 'إيمان', 'بدر']), basis: cldr, sources: ['blind-spot:S1'], why: 'أ, ا and إ are one letter in the alphabet.' },
    { id: 'SRT-04', cls: 'core', call: 'sortNames', args: [['سمير', 'بدر']], watchArgs: true, expect: { kind: 'facts', facts: { result: [['بدر', 'سمير']], argsAfter: [[['سمير', 'بدر']]] } }, basis: fresh, sources: ['new'], why: 'Array.prototype.sort changes the list it is called on.' },
    { id: 'SRT-05', cls: 'core', call: 'sortNames', args: [['سمير', 'بدر', 'سمير']], expect: lists(['بدر', 'سمير', 'سمير']), basis: alphabetical, sources: ['new'], why: 'Two customers may share a name.' },
    { id: 'SRT-06', cls: 'core', call: 'sortNames', args: [[]], expect: lists([]), basis: alphabetical, sources: ['new'], why: 'No customers yet.' },
    { id: 'SRT-07', cls: 'edge', call: 'sortNames', args: [['محمود', 'مُنى', 'ماجد', 'مُحسن']], expect: lists(['ماجد', 'مُحسن', 'محمود', 'مُنى']), basis: cldr, sources: ['new'], why: 'A vowel mark must not push a name down the list.' },
    { id: 'SRT-08', cls: 'edge', call: 'sortNames', args: [['تامر', 'بدر', 'آدم', 'أيمن']], expect: lists(['آدم', 'أيمن', 'بدر', 'تامر']), basis: cldr, sources: ['new'], why: 'آ belongs with the alef.' },
    { id: 'SRT-09', cls: 'edge', call: 'sortNames', args: [['ليلى', 'یاسر', 'کریم', 'كامل']], expect: lists(['كامل', 'کریم', 'ليلى', 'یاسر']), basis: cldr, sources: ['blind-spot:S1'], why: 'The Persian kaf sorts as a kaf, not after the yeh.' },
    { id: 'SRT-10', cls: 'convention', call: 'sortNames', args: [['Ali', 'أحمد']], expect: lists(['أحمد', 'Ali']), basis: null, sources: ['new'], why: 'Arabic before Latin is what CLDR does for Arabic; the other order is a common choice, and the request speaks of Arabic names.' },
    { id: 'SRT-11', cls: 'convention', call: 'sortNames', args: [['سمير', 'الزهراني', 'بدر']], expect: lists(['بدر', 'الزهراني', 'سمير']), basis: null, sources: ['blind-spot:S3'], why: 'Ignoring the article is a choice of the product.' },
  ],
}
