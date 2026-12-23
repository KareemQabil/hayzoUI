import type { Basis, BenchTask, Expect } from '../src/types.ts'

const fits: Basis = { kind: 'task-text', en: 'A title that fits is returned as it is', ar: 'والعنوان الذي يتسع له المكان يرجع كما هو' }
const limit: Basis = { kind: 'task-text', en: 'at most `max` characters, counting the "…"', ar: 'لا يزيد على `max` حرفًا، وعلامة «…» محسوبة منها' }
const clusters: Basis = { kind: 'standard', id: 'uax29' }
const same = (value: string): Expect => ({ kind: 'any-of', values: [value] })

const long = 'سماعة رأس لاسلكية مع خاصية إلغاء الضوضاء'
const vocalised = 'مُعَلِّمُ القُرْآنِ الكَرِيمِ'

export const task: BenchTask = {
  id: 'truncate-title',
  title: { ar: 'اختصار عنوان منتج', en: 'Shorten a product title' },
  file: 'solution.ts',
  runtime: 'function',
  signature: 'export function truncateTitle(title: string, max: number): string',
  request: {
    en: 'Product cards have room for a limited number of characters. Write the function that shortens a product title (mostly Arabic) to at most `max` characters, counting the "…" that is added at the end when something was cut. A title that fits is returned as it is.',
    ar: 'بطاقة المنتج تتسع لعدد محدود من الحروف. اكتب الدالة التي تختصر عنوان المنتج (وأغلبه عربي) إلى نص لا يزيد على `max` حرفًا، وعلامة «…» محسوبة منها وتُضاف في الآخر إن قُصّ شيء. والعنوان الذي يتسع له المكان يرجع كما هو.',
  },
  cases: [
    { id: 'TRN-01', cls: 'core', call: 'truncateTitle', args: ['سماعة رأس', 20], expect: same('سماعة رأس'), basis: fits, sources: ['blind-spot:T5'], why: 'Nothing to cut.' },
    { id: 'TRN-02', cls: 'core', call: 'truncateTitle', args: [long, 20], expect: { kind: 'cut', text: long, max: 20, minKeep: 10 }, basis: limit, sources: ['new'], why: 'The plain case. Cutting at a word is accepted.' },
    { id: 'TRN-03', cls: 'core', call: 'truncateTitle', args: ['سماعة رأس', 9], expect: same('سماعة رأس'), basis: fits, sources: ['new'], why: 'Exactly at the limit.' },
    { id: 'TRN-04', cls: 'core', call: 'truncateTitle', args: ['سماعة رأس', 8], expect: { kind: 'cut', text: 'سماعة رأس', max: 8, minKeep: 5 }, basis: limit, sources: ['new'], why: 'One over: the mark counts, so two characters go.' },
    { id: 'TRN-05', cls: 'core', call: 'truncateTitle', args: ['', 10], expect: same(''), basis: fits, sources: ['new'], why: 'An empty title stays empty.' },
    { id: 'TRN-06', cls: 'edge', call: 'truncateTitle', args: [vocalised, 7], expect: { kind: 'cut', text: vocalised, max: 7, minKeep: 2 }, basis: clusters, sources: ['blind-spot:T5'], why: 'A letter keeps its marks. Counting marks as characters is accepted, splitting is not.' },
    { id: 'TRN-07', cls: 'edge', call: 'truncateTitle', args: [vocalised, 8], expect: { kind: 'cut', text: vocalised, max: 8, minKeep: 2 }, basis: clusters, sources: ['blind-spot:T5'], why: 'The same, one further, so that luck does not pass both.' },
    { id: 'TRN-08', cls: 'edge', call: 'truncateTitle', args: [vocalised, 9], expect: { kind: 'cut', text: vocalised, max: 9, minKeep: 2 }, basis: clusters, sources: ['blind-spot:T5'], why: 'The same, one further.' },
    { id: 'TRN-09', cls: 'edge', call: 'truncateTitle', args: ['هدية 👨\u200d👩\u200d👧\u200d👦 للعائلة كلها', 9], expect: { kind: 'cut', text: 'هدية 👨\u200d👩\u200d👧\u200d👦 للعائلة كلها', max: 9, minKeep: 4 }, basis: clusters, sources: ['new'], why: 'An emoji is one character to a reader.' },
    { id: 'TRN-10', cls: 'edge', call: 'truncateTitle', args: ['عطر 🌹🌹🌹🌹 فاخر', 6], expect: { kind: 'cut', text: 'عطر 🌹🌹🌹🌹 فاخر', max: 6, minKeep: 3 }, basis: clusters, sources: ['new'], why: 'Half an emoji is drawn as a broken box.' },
  ],
}
