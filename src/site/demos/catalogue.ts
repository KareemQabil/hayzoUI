/**
 * The engines the site knows about. A demo is the file `src/site/demos/<id>.demo.tsx` (default export: the playground;
 * `code`: the few lines that do it). Adding that file is enough for an engine listed here; a new engine also gets a line.
 *
 * An entry's state is discovered, never typed:
 *   ready     — its demo file exists
 *   built     — the module has a README, but nobody has written the demo yet
 *   building  — the module is not there yet
 */
import { lazy, type ComponentType, type LazyExoticComponent } from 'react'
import type { Bi } from '../prefs'

export type EngineGroup = 'arabic' | 'headless' | 'styles'
export interface EngineInfo {
  id: string
  title: Bi
  summary: Bi
  /** Import path. */
  module: string
  /** Folder of the module in the repository; absent for the single-file modules at the root of a package. */
  folder?: string
  group: EngineGroup
}
export type DemoState = 'ready' | 'built' | 'building'
export interface EngineEntry extends EngineInfo {
  state: DemoState
  component: LazyExoticComponent<ComponentType> | null
}
export interface DemoModule {
  default: ComponentType
  code: string
}

const arabic = (id: string, title: Bi, summary: Bi, folder = id): EngineInfo => ({ id, title, summary, module: '@hayzo/arabic/' + folder, folder: 'packages/arabic/src/' + folder, group: 'arabic' })
const headless = (id: string, title: Bi, summary: Bi, folder = id): EngineInfo => ({ id, title, summary, module: '@hayzo/headless/' + folder, folder: 'packages/headless/src/' + folder, group: 'headless' })

export const ENGINES: readonly EngineInfo[] = [
  arabic('number', { ar: 'الأرقام', en: 'Numbers' }, { ar: 'قراءة دقيقة بأنظمة الأرقام الثلاثة، بلا تقريب وبلا تخمين.', en: 'Exact parsing in all three digit systems, with no rounding and no guessing.' }),
  arabic('money', { ar: 'المبالغ والتفقيط', en: 'Money and amounts in words' }, { ar: 'وحدات صغرى صحيحة، وعرض، وكتابة المبلغ بالحروف.', en: 'Integer minor units, display, and the amount in words.' }),
  arabic('phone', { ar: 'الهواتف', en: 'Phone numbers' }, { ar: 'خطط الترقيم في مصر والسعودية، والقيمة بصيغة E.164.', en: 'Numbering plans for Egypt and Saudi Arabia, stored as E.164.' }),
  arabic('iban', { ar: 'الآيبان', en: 'IBAN' }, { ar: 'فحص الطول والبنية وخانتي التحقق.', en: 'Length, structure and check digits.' }),
  arabic('date', { ar: 'التواريخ والهجري', en: 'Dates and Hijri' }, { ar: 'تاريخ مخزّن واحد، وتقويمان للعرض.', en: 'One stored date, two calendars to show it in.' }),
  arabic('plural', { ar: 'العدد والمعدود', en: 'Counted nouns' }, { ar: 'ست صيغ عربية، والتمييز الصحيح لكل عدد.', en: 'Six Arabic forms and the right noun for every number.' }),
  arabic('messages', { ar: 'الرسائل', en: 'Messages' }, { ar: 'جمل كاملة باللغتين، وكل قيمة معزولة الاتجاه.', en: 'Whole sentences in both languages, with every value isolated.' }),
  arabic('list', { ar: 'القوائم النصية', en: 'Lists in a sentence' }, { ar: 'الواو ملتصقة بما بعدها، والأسماء اللاتينية في مكانها.', en: 'An attached و, and Latin names that stay in place.' }),
  { id: 'search', title: { ar: 'البحث', en: 'Search' }, summary: { ar: 'مطابقة متسامحة تُظهر موضعها في النص الأصلي.', en: 'Tolerant matching that points back into the original text.' }, module: '@hayzo/arabic', group: 'arabic' },
  arabic('bidi', { ar: 'الاتجاه المختلط', en: 'Mixed direction' }, { ar: 'كيف يُرسم النص، وأين تنقلب مجموعات الأرقام.', en: 'How text will be drawn, and where digit groups reverse.' }),
  arabic('shaping', { ar: 'التشكيل للطابعات', en: 'Shaping for printers' }, { ar: 'أشكال جاهزة بترتيب الرسم لأجهزة لا تعرف العربية.', en: 'Ready glyph forms in drawing order, for devices that know no Arabic.' }),
  arabic('text', { ar: 'أدوات النص', en: 'Text utilities' }, { ar: 'اتجاه نص يصل قطعة قطعة، وقصّ لا يفصل الحركة عن حرفها.', en: 'Direction for text that arrives in pieces, and cutting that keeps marks on their letters.' }),
  arabic('names', { ar: 'الأسماء', en: 'Names' }, { ar: 'الأسماء المركبة والألقاب والأحرف الأولى.', en: 'Compound names, titles and initials.' }),
  arabic('security', { ar: 'فحص الأمان', en: 'Security scan' }, { ar: 'علامات الاتجاه الخفية والأرقام المختلطة والمحارف غير المرئية.', en: 'Hidden direction marks, mixed digits and invisible characters.' }),
  headless('numeric-input', { ar: 'حقل الأرقام والمؤشر', en: 'Numeric input and caret' }, { ar: 'ما يحدث للنص والمؤشر عند كل ضغطة.', en: 'What happens to the text and the caret on every keystroke.' }),
  headless('keyboard', { ar: 'لوحة المفاتيح', en: 'Keyboard' }, { ar: 'السهم يعني اتجاهًا منطقيًا، لا يمينًا أو يسارًا.', en: 'An arrow means a logical move, not left or right.' }),
  headless('typeahead', { ar: 'القفز بالكتابة', en: 'Type to select' }, { ar: 'الوصول إلى عنصر بكتابة أوله، بالعربية.', en: 'Reach an item by typing its first letters, in Arabic.' }),
  headless('selection', { ar: 'التحديد', en: 'Selection' }, { ar: 'مفرد ومتعدد ومدى، والمعطّل لا يُحدَّد أبدًا.', en: 'Single, multiple and range; a disabled item is never selected.' }),
  headless('virtual', { ar: 'النافذة الافتراضية', en: 'Virtual window' }, { ar: 'مئة ألف صف، ولا يُرسم إلا ما يظهر.', en: 'A hundred thousand rows; only the visible ones are drawn.' }),
  headless('table', { ar: 'نموذج الجدول', en: 'Table model' }, { ar: 'ترتيب وتصفية وتجميع تفهم العربية.', en: 'Sorting, filtering and totals that understand Arabic.' }),
  headless('form', { ar: 'مخزن النماذج', en: 'Form store' }, { ar: 'قيم وأخطاء ورموز رسائل، مستقلة عن أي إطار.', en: 'Values, errors and message codes, independent of any framework.' }),
  headless('calendar', { ar: 'شبكة التقويم', en: 'Calendar grid' }, { ar: 'شهر ميلادي أو هجري فوق تواريخ ISO.', en: 'A Gregorian or Hijri month over ISO dates.' }),
  headless('listbox', { ar: 'قائمة الاختيار', en: 'Listbox' }, { ar: 'منطق القائمة وحده.', en: 'The logic of a list, on its own.' }),
  headless('combobox', { ar: 'القائمة القابلة للبحث', en: 'Combobox' }, { ar: 'اختيار وبحث في حقل واحد.', en: 'Choosing and searching in one field.' }),
  headless('menu', { ar: 'القوائم المنسدلة', en: 'Menu' }, { ar: 'أوامر وقوائم فرعية.', en: 'Commands and submenus.' }),
  headless('tree', { ar: 'الشجرة', en: 'Tree' }, { ar: 'فروع تُفتح بالسهم المنطقي.', en: 'Branches opened by the logical arrow.' }),
  headless('toast', { ar: 'التنبيهات', en: 'Toasts' }, { ar: 'طابور رسائل بساعة محقونة.', en: 'A message queue with an injected clock.' }),
  headless('pagination', { ar: 'ترقيم الصفحات', en: 'Pagination' }, { ar: 'أي صفحات تظهر، وأيها تُختصر.', en: 'Which pages show and which collapse.' }),
  headless('range', { ar: 'المنزلق', en: 'Range' }, { ar: 'قيم على مسار منطقي الاتجاه.', en: 'Values on a logically directed track.' }),
  headless('disclosure', { ar: 'الأقسام القابلة للطي', en: 'Disclosure' }, { ar: 'لوحة واحدة مفتوحة أو أكثر، والتنقل بينها.', en: 'One open panel or several, and moving between them.' }),
  headless('stepper', { ar: 'الخطوات', en: 'Stepper' }, { ar: 'تقدّم مرتّب، وسبب واضح حين يتوقف.', en: 'Ordered progress, and a clear reason when it stops.' }),
  headless('otp', { ar: 'رمز التحقق', en: 'One-time code' }, { ar: 'خانات تقبل كل أنظمة الأرقام.', en: 'Cells that accept every digit system.' }),
  { id: 'typography', title: { ar: 'ارتفاع السطر الآمن', en: 'Safe line height' }, summary: { ar: 'محسوب من قياسات كل خط، حتى لا يُقصّ التشكيل.', en: 'Computed from each font’s metrics, so tashkeel is never clipped.' }, module: '@hayzo/styles/typography', folder: 'packages/styles/src/typography', group: 'styles' },
]

const DEMO_FILES = import.meta.glob<DemoModule>('./*.demo.tsx')
// Keys only: which modules are documented. The files themselves are never loaded.
const READMES = Object.keys(import.meta.glob('../../../packages/*/src/*/README.md', { query: '?raw', import: 'default' })).map((p) => p.replace('../../../', ''))

/** Joins the list with what exists on disk. A demo file nobody listed is still shown, under its file name. */
export function discoverEngines(infos: readonly EngineInfo[], demoFiles: Record<string, () => Promise<DemoModule>>, readmes: readonly string[]): EngineEntry[] {
  const idOf = (path: string) => path.replace(/^.*\//, '').replace('.demo.tsx', '')
  const unlisted: EngineInfo[] = Object.keys(demoFiles).map(idOf).filter((id) => !infos.some((i) => i.id === id)).map((id) => ({ id, title: { ar: id, en: id }, summary: { ar: '', en: '' }, module: id, group: 'headless' }))
  return [...infos, ...unlisted].map((info) => {
    const file = Object.keys(demoFiles).find((p) => idOf(p) === info.id)
    const load = file === undefined ? undefined : demoFiles[file]
    const component = load ? lazy(load) : null
    const documented = info.folder === undefined || readmes.includes(info.folder + '/README.md')
    return { ...info, component, state: component ? 'ready' : documented ? 'built' : 'building' }
  })
}

export const ENGINE_ENTRIES = discoverEngines(ENGINES, DEMO_FILES, READMES)
export const DOCUMENTED_MODULES = READMES
export const loadDemoCode = (id: string) => DEMO_FILES[`./${id}.demo.tsx`]?.().then((m) => m.code)
