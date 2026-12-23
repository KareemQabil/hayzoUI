<div dir="rtl" lang="ar">

# الشجرة — `@hayzo/headless/tree` (TRE)

```ts
import { createTree } from '@hayzo/headless/tree'

const tree = createTree([
  { key: 'docs', textValue: 'المستندات', children: [{ key: 'invoices', textValue: 'الفواتير' }] },
  { key: 'images', textValue: 'الصور' },
])
let state = tree.initial
state = tree.key(state, { key: 'ArrowDown' }).state // focus «المستندات»
state = tree.key(state, { key: 'ArrowLeft' }).state // RTL: expands it
state = tree.key(state, { key: 'ArrowLeft' }).state // RTL: moves into «الفواتير»
tree.rows(state) // visible rows: key, level, posInSet, setSize, expanded, selected, tabStop …
```

استيراد واحد ونداء واحد، بلا إعداد: الاتجاه من اليمين إلى اليسار، والاختيار مفرد، ولا شيء مفتوح. الاختبار
`TRE-01` يشغّل هذا المقطع كما هو.

## الغرض

سلوك عرض الشجرة (نمط Tree View في WAI-ARIA APG) بلا إطار عمل: الفتح والطي، وحركة التركيز بالأسهم، والاختيار،
والبحث بالكتابة، وتحميل الأبناء عند الطلب. لا يرسم شيئًا ولا يلمس DOM.

يقوم على ثلاثة محركات موجودة ولا يكرر منطقها:

- **المجموعة** (`collection`): الصفوف الظاهرة هي ناتج `flatten(expanded)`.
- **الاختيار** (`selection`): مفرد أو متعدد أو مدى، بالمخفِّض نفسه.
- **البحث بالكتابة** (`typeahead`): مطابقة تتسامح مع الهمزات والتشكيل والتطويل، والتنقل بتكرار الحرف.

## مستوى الدليل: اختبارات وحدات فقط

44 اختبارًا (`TRE-01` … `TRE-44`) تعمل في Node؛ `TRE-34` وما بعده أضافتها مراجعة مستقلة في `tree.review.test.ts`. لا متصفح، ولا قارئ شاشة، ولا أحداث لوحة مفاتيح حقيقية. قرار
الأسهم في الواجهة العربية مأخوذ من سجل النمط `tree-view` في مجموعة البحث (حالته needs-review، والمكتبات فيه
مختلفة: React Aria و MUI X تعكسان السهمين، و Ant Design لا تعكسهما).

## الأسهم منطقية لا فيزيائية

الأبناء يُزاحون نحو نهاية السطر. فالسهم الذي يشير إلى جهة الإزاحة يفتح الفرع أو يدخله، والسهم المعاكس يطويه أو
يعود إلى الأب.

| المفتاح | من اليمين إلى اليسار | من اليسار إلى اليمين |
|---|---|---|
| `ArrowLeft` | فرع مغلق: يفتحه. فرع مفتوح: ينتقل إلى أول ابن. ورقة: لا شيء | فرع مفتوح: يطويه. غير ذلك: ينتقل إلى الأب |
| `ArrowRight` | فرع مفتوح: يطويه. غير ذلك: ينتقل إلى الأب | فرع مغلق: يفتحه. فرع مفتوح: ينتقل إلى أول ابن |
| `ArrowDown` / `ArrowUp` | الصف الظاهر التالي / السابق، ولا ينعكسان | كذلك |
| `Home` / `End` | أول صف ظاهر / آخر صف ظاهر | كذلك |
| `Enter` | تفعيل العقدة (أثر `activate`)، ويختارها في الاختيار المفرد | كذلك |
| `Space` | تبديل الاختيار. مع Shift في الاختيار المتعدد: مدّ المدى | كذلك |
| `*` | فتح كل الفروع الشقيقة | كذلك |
| `Ctrl/⌘ + A` | اختيار كل الصفوف الظاهرة (في الاختيار المتعدد) | كذلك |
| حرف أو رقم | بحث بالكتابة | كذلك |

`Shift` مع `ArrowDown` أو `ArrowUp` أو `Home` أو `End` يمدّ الاختيار المتعدد. و`Alt` مع أي مفتاح، و`Ctrl/⌘` مع
الأسهم، ليست لنا: تعود `handled: false` ويُترك الحدث كما هو.

مفتاح «لا» في لوحة المفاتيح العربية يكتب حرفين معًا، فيُعامل نصًّا للبحث لا مفتاحًا مسمّى (`TRE-33`).

## الواجهة العامة

```ts
createTree<T>(nodes: readonly TreeNode<T>[], options?: TreeOptions): Tree<T>

interface TreeNode<T> { key: string; textValue: string; value?: T; disabled?: boolean
                        children?: readonly TreeNode<T>[]; hasChildren?: boolean }   // hasChildren: lazy branch
interface TreeOptions { dir?: 'rtl' | 'ltr'                 // default 'rtl'
                        selectionMode?: 'none' | 'single' | 'multiple'              // default 'single'
                        selectionFollowsFocus?: boolean; defaultExpanded?: Iterable<string>
                        typeaheadTimeoutMs?: number; now?: () => number }           // the clock is injected
interface Tree<T> {
  collection; context; initial: TreeState
  reduce(state, action: TreeAction): { state; effects }
  key(state, e: KeyInput): { state; effects; handled }     // handled === false → do not preventDefault
  rows(state): readonly TreeRow[]
}
```

للتحكم الكامل، الدوال نفسها بلا كائن وسيط:

```ts
treeReducer(state, action, ctx: TreeContext): TreeTransition
treeKeyAction(e: KeyInput, state, ctx, now?): TreeAction | null
treeRows(state, ctx): readonly TreeRow[]
buildTreeCollection(nodes): { collection; lazy }
EMPTY_TREE, DEFAULT_TREE_DIR
```

الحالة بيانات عادية: `{ expanded, focused, selection, loading, typeahead }`.

الأفعال: `expand` `collapse` `toggleExpanded` `expandSiblings` `expandAll` `collapseAll` `focus` `blur` `move`
`into` `out` `toggleSelected` `selectOnly` `extendSelectionTo` `selectAllVisible` `clearSelection` `activate`
`typeahead` `loadSucceeded` `loadFailed` `sync`.

الآثار التي تنفذها طبقة الربط:

| الأثر | المطلوب |
|---|---|
| `{ type: 'focus', key }` | انقل تركيز DOM إلى هذه العقدة |
| `{ type: 'load', key }` | اجلب أبناء الفرع، ثم أرسل `loadSucceeded` أو `loadFailed` |
| `{ type: 'activate', key }` | نفّذ الفعل الافتراضي للعقدة |

`TreeRow` يحمل ما تحتاجه خصائص `treeitem`: ‏`level` و`posInSet` و`setSize` و`expanded` (‏`null` للورقة) و`selected`
و`tabStop` و`disabled` و`loadStatus`.

## تحميل الأبناء عند الطلب

العقدة التي فيها `hasChildren: true` بلا أبناء فرعٌ مؤجَّل.

1. أول فتح له يضع حالته `loading` ويصدر أثر `load` مرة واحدة. الطي ثم الفتح في أثناء التحميل لا يطلب مرة ثانية.
2. عند وصول البيانات تبني طبقة الربط مجموعة جديدة فيها الأبناء، وترسل `loadSucceeded` مع السياق الجديد.
3. إن جاءت النتيجة فارغة صارت العقدة ورقة. وعند `loadFailed` يُطوى الفرع وتصير حالته `error`، وفتحه مرة أخرى
   يعيد المحاولة.
4. الجواب المتأخر أو المكرر لعقدة ليست في حالة `loading` يُهمل.

## ثوابت السلوك

- التركيز على صف ظاهر غير معطَّل، أو `null`. طيّ فرع فيه التركيز ينقل التركيز إلى الفرع نفسه؛ وإن كان الفرع
  معطَّلًا فإلى أقرب صف متاح يبقى ظاهرًا (الأعلى أولًا ثم الأسفل)، وإن لم يوجد صار `focused` يساوي `null`
  (`TRE-34` … `TRE-36`). و`sync` يُسقط تركيزًا صار صفه معطَّلًا أو غير ظاهر في المجموعة الجديدة (`TRE-44`).
- صف واحد يحمل `tabStop` ما دام في الشجرة صف متاح ظاهر: الصف المركَّز، وإلا أول صف مختار، وإلا أول صف متاح.
- علامات الاتجاه الخفية (RLM و LRM و ALM وعلامات العزل والتضمين) تُحذف من التسمية ومن الحرف المكتوب قبل
  المطابقة، فتسمية تبدأ بعلامة RLM يُعثر عليها بحرفها الأول. ومفتاح لا يحمل إلا علامة اتجاه ليس لنا
  (`TRE-37`، `TRE-38`). الحذف هنا في الشجرة وحدها: `normalizeForSearch` نفسه يُبقي هذه العلامات.
- مدّ الاختيار يجري على الصفوف الظاهرة فقط، فلا يُختار ما بداخل فرع مطوي.
- الفعل الذي لا يغيّر شيئًا يعيد كائن الحالة نفسه بلا آثار. المدخلات لا تُعدَّل أبدًا.
- الفرع المتداخل يحتفظ بحالة فتحه حين يُطوى أحد أسلافه.
- البحث بالكتابة لا يصل إلى صف مخفي أو معطَّل، ونتيجته مطابقة لمحرك `typeahead` إذا أُعطي المفاتيح نفسها
  (`TRE-24`، اختبار خصائص ببذرة ثابتة).

## حدود معروفة

- **الشجرة العمودية فقط.** الشجرة الأفقية (`aria-orientation="horizontal"`)، حيث يتبادل زوجا الأسهم الأدوار،
  غير مدعومة.
- **لا ساعة، لا بحث بعدة حروف.** إن لم تُعطَ `now` بدأ كل حرف بحثًا جديدًا. طبقة React تعطيها دائمًا.
- **`Space` للاختيار دائمًا**، فلا يمكن كتابة مسافة داخل بادئة البحث.
- سجل البحث بالكتابة يُحفظ في الحالة ويُعاد تشغيله عند كل حرف. يُفرَّغ بعد انقضاء المهلة، لكنه يطول ما دام
  الضغط متصلًا بلا توقف.
- **«اختيار الكل» يختار الصفوف الظاهرة فقط**، لا ما بداخل الفروع المطوية أو غير المحمَّلة.
- لا سحب وإفلات، ولا إعادة ترتيب، ولا اختيار ثلاثي الحالة للآباء (مربعات اختيار متتالية).
- التكلفة خطية في عدد الصفوف الظاهرة لكل فعل. المقيس: 200 ضغطة على 5,000 عقدة في أقل من ثانيتين
  (`TRE-32`، بهامش واسع). لا افتراضية للصفوف هنا؛ ذلك عمل محرك `virtual`.
- المفاتيح المكررة أو العقد غير الصالحة ترمي `CollectionError` من محرك المجموعة.

</div>
