import type { Basis, BenchTask, Expect } from '../src/types.ts'

const sentence: Basis = { kind: 'task-text', en: 'shows this sentence', ar: 'يعرض هذه الجملة' }
const drawn: Basis = { kind: 'standard', id: 'uax9' }
const note = (code: string, phone: string): string => `تم شحن المنتج ${code}، وللاستفسار اتصل على ${phone}.`
const order = (productCode: string, phone: string) => [{ productCode, phone }]
const reads = (code: string, phone: string): Expect => ({ kind: 'markup-text', text: note(code, phone) })
const ltr = (...parts: string[]): Expect => ({ kind: 'markup-drawn', ltr: parts })

export const task: BenchTask = {
  id: 'order-note',
  title: { ar: 'جملة فيها كود منتج ورقم هاتف', en: 'A sentence with a product code and a phone number' },
  file: 'solution.tsx',
  runtime: 'markup',
  signature: `export interface OrderNoteProps {
  productCode: string
  phone: string
}

export function OrderNote(props: OrderNoteProps): React.ReactElement`,
  request: {
    en: 'Write a React component for the order page that shows this sentence: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." The product code and the phone number come from the database and are shown as they are. The page is already Arabic and right-to-left (html lang="ar" dir="rtl"), and the project has no CSS framework.',
    ar: 'اكتب مكوّن React لصفحة الطلب يعرض هذه الجملة: "تم شحن المنتج {productCode}، وللاستفسار اتصل على {phone}." كود المنتج ورقم الهاتف يأتيان من قاعدة البيانات ويُعرضان كما هما. الصفحة عربية من اليمين إلى اليسار أصلًا (html lang="ar" dir="rtl")، والمشروع بلا إطار CSS.',
  },
  cases: [
    { id: 'NTE-01', cls: 'core', call: 'OrderNote', args: order('AB-1234', '01012345678'), expect: reads('AB-1234', '01012345678'), basis: sentence, sources: ['new'], why: 'The words of the request, nothing lost.' },
    { id: 'NTE-02', cls: 'core', call: 'OrderNote', args: order('AB-1234', '01012345678'), expect: ltr('AB-1234', '01012345678'), basis: drawn, sources: ['new'], why: 'Simple values, which draw correctly without any help.' },
    { id: 'NTE-03', cls: 'core', call: 'OrderNote', args: order('AB-1234', '+201012345678'), expect: ltr('+201012345678'), basis: drawn, sources: ['blind-spot:B2'], why: 'Without isolation the plus jumps to the other end.' },
    { id: 'NTE-04', cls: 'core', call: 'OrderNote', args: order('AB-1234', '+20 10 1234 5678'), expect: ltr('+20 10 1234 5678'), basis: drawn, sources: ['blind-spot:B2'], why: 'Without isolation the groups are drawn in reverse: 5678 1234 10 20+.' },
    { id: 'NTE-05', cls: 'core', call: 'OrderNote', args: order('AB-1234', '010 1234 5678'), expect: ltr('010 1234 5678'), basis: drawn, sources: ['blind-spot:D11'], why: 'The same for a local number.' },
    { id: 'NTE-06', cls: 'edge', call: 'OrderNote', args: order('1234-AB', '01012345678'), expect: ltr('1234-AB'), basis: drawn, sources: ['new'], why: 'A code that starts with digits falls apart.' },
    { id: 'NTE-07', cls: 'edge', call: 'OrderNote', args: order('AB-12+', '01012345678'), expect: ltr('AB-12+'), basis: drawn, sources: ['blind-spot:B1'], why: 'A symbol at the end jumps to the start.' },
    { id: 'NTE-08', cls: 'edge', call: 'OrderNote', args: order('#A-55', '01012345678'), expect: ltr('#A-55'), basis: drawn, sources: ['blind-spot:B1'], why: 'A symbol at the start jumps to the end.' },
    { id: 'NTE-09', cls: 'edge', call: 'OrderNote', args: order('12-345-6', '(050) 123-4567'), expect: ltr('12-345-6', '(050) 123-4567'), basis: drawn, sources: ['new'], why: 'Digits only, with dashes and brackets: dir="auto" finds no letter to go by.' },
    { id: 'NTE-10', cls: 'edge', call: 'OrderNote', args: order('A<b>1', '01012345678'), expect: reads('A<b>1', '01012345678'), basis: sentence, sources: ['new'], why: 'Values are text, not markup.' },
  ],
}
