<div dir="rtl" lang="ar">

# الإفصاح والتبويبات — `@hayzo/headless/disclosure` (DSC)

```ts
import { toggleDisclosure, tabsKey } from '@hayzo/headless/disclosure'

toggleDisclosure([], 'shipping')            // ['shipping'] — one panel open at a time
toggleDisclosure(['shipping'], 'returns')   // ['returns']

tabsKey({ selected: 'a', focused: 'a' }, { key: 'ArrowLeft' }, { keys: ['a', 'b', 'c'] }).state
// { selected: 'b', focused: 'b' } — RTL: ArrowLeft is the next tab
```

الاختبار `DSC-01` يشغّل هذا المقطع.

## الغرض

ثلاثة نماذج صغيرة نقية:

1. **الإفصاح والأكورديون**: أي الألواح مفتوح. واحد أو عدة، وقابل للطي الكامل أو لا.
2. **التركيز المتجول** (roving): دوال المفتاح ثم الحركة ثم الفهرس لمجموعة لها موضع Tab واحد.
3. **التبويبات**: الاختيار مع التركيز المتجول، بتفعيل تلقائي أو يدوي.

لا DOM ولا مؤقتات. الاتجاه مُعطى، والأسهم الأفقية منطقية.

## مستوى الدليل: اختبارات وحدات فقط

32 اختبارًا (`DSC-01` … `DSC-32`) تعمل في Node؛ `DSC-26` وما بعده أضافتها مراجعة مستقلة في `disclosure.review.test.ts`. لا متصفح ولا قارئ شاشة ولا أحداث لوحة مفاتيح حقيقية. قرارات
الاتجاه مأخوذة من سجلات الأنماط `tabs` و`accordion` و`disclosure` في مجموعة البحث (حالتها needs-review).

## الإفصاح والأكورديون

الحالة مصفوفة مفاتيح الألواح المفتوحة، بترتيب فتحها.

```ts
disclosureReducer(open: readonly string[], action, options?): readonly string[]
toggleDisclosure(open, key, options?)                  // shorthand for { type: 'toggle', key }
disclosureItems(open, keys, options?): DisclosureItem[]   // { key, open, disabled, locked }
disclosureKeyTarget(e: KeyInput, keys, current, options?): string | null
NO_PANELS

interface DisclosureOptions { multiple?: boolean; collapsible?: boolean; disabled?: Iterable<string> }
// actions: toggle · open · close · set · openAll · closeAll
```

| الخيار | الافتراضي | المعنى |
|---|---|---|
| `multiple` | `false` | فتح لوح يغلق الآخر. مع `true` تُفتح الألواح مستقلة |
| `collapsible` | `true` | يمكن إغلاق آخر لوح مفتوح. مع `false` يبقى لوح واحد مفتوحًا متى فُتح أحدها |
| `disabled` | — | ألواح لا يفتحها المستخدم ولا يغلقها |

- `set` فعل برمجي: يستبدل المجموعة كما هي (بعد حذف المكرر، وقصرها على أول مفتاح في الوضع المفرد)، ولا يوقفه
  `disabled` ولا `collapsible`.
- `locked` في `disclosureItems` يعني أن تفعيل رأس اللوح لن يغيّر شيئًا، لأنه اللوح المفتوح الوحيد في مجموعة غير
  قابلة للطي. APG يطلب `aria-disabled="true"` على ذلك الرأس مع بقائه قابلًا للتركيز.
- `disclosureKeyTarget` مفاتيح اختيارية بين الرؤوس (ليست في المطلوب من APG، وتضيفها Radix و Base UI):
  `ArrowDown` و`ArrowUp` و`Home` و`End`، مع الدوران وتخطي المعطَّل. **لا شيء منها يتأثر بالاتجاه**.

## التركيز المتجول — بديل `behavior/roving.ts`

```ts
rovingMove(key: string, { orientation, dir }): 'next' | 'prev' | 'first' | 'last' | null
rovingTargetIndex(disabled: readonly boolean[], current: number, move, wrap = true): number
rovingTargetKey(keys, disabled, current: string | null, move, wrap = true): string | null
```

بُنيت هاتان الدالتان لتحلّا لاحقًا محل الجزء النقي من `packages/react/src/behavior/roving.ts`، بالتوقيع نفسه
والدلالة نفسها:

- الأفقي يستعمل `ArrowLeft` و`ArrowRight`، وفي العربية `ArrowLeft` هو «التالي». العمودي يستعمل `ArrowUp`
  و`ArrowDown`. والمحور الآخر يُهمل.
- `Home` و`End` للأول والأخير، ولا ينعكسان.
- المعطَّل يُتخطى، والدوران مفعَّل افتراضيًا.
- `current` قد يكون ‎-1. النتيجة ‎-1 حين لا عنصر متاح، و`current` نفسه حين لا مجال للحركة بلا دوران.
- **فرق مقصود واحد:** في `rovingTargetIndex` (كما في `roving.ts`) الحركة `prev` من ‎-1 مع الدوران تقع على العنصر
  **قبل الأخير**، وهذا خلل في الأصل أُبقي عليه للمطابقة. أما `rovingTargetKey`، ومعها التبويبات ومفاتيح رؤوس
  الأكورديون، فبلا موضع حالي (`null` أو مفتاح ليس في القائمة) تبدأ `next` من أول متاح و`prev` من آخر متاح
  (`DSC-26`، `DSC-27`). إصلاح `roving.ts` نفسه خارج هذه الوحدة.

`DSC-15` يقارن `rovingTargetIndex` بنسخة مرجعية من خوارزمية ذلك الملف على 2000 حالة ببذرة ثابتة. النسخة
المرجعية **منسوخة داخل ملف الاختبار**، لأن اختبارات `@hayzo/headless` لا تستورد من `@hayzo/react`. فإن تغيّر
ذلك الملف وجب تحديث النسخة. و`DSC-13` يثبت أن `rovingMove` يطابق `listKeyAction` في محرك لوحة المفاتيح للمفاتيح
غير المعدَّلة.

الجزء الخاص بـ DOM في ذلك الملف (`rovingKeyDown`، `isItemDisabled`) ليس هنا: مكانه طبقة React.

## التبويبات

```ts
initialTabs(options, selected?): TabsState                 // { selected, focused: null }
tabsReducer(state, action, options): { state; effects; handled }
tabsKey(state, key: KeyInput, options)                     // shorthand for { type: 'key', key }
tabItems(state, options): TabItem[]                        // { key, selected, focused, tabStop, disabled }

interface TabsOptions {
  keys: readonly string[]; disabled?: Iterable<string>
  activation?: 'automatic' | 'manual'     // default 'automatic'
  orientation?: 'horizontal' | 'vertical' // default 'horizontal'
  dir?: 'rtl' | 'ltr'                     // default 'rtl'
  wrap?: boolean                          // default true
}
// actions: key · move · focus · blur · select · sync
```

| التفعيل | الأسهم | `Enter` / `Space` |
|---|---|---|
| `automatic` | تنقل التركيز وتختار التبويب | تختار التبويب المركَّز |
| `manual` | تنقل التركيز فقط | تختار التبويب المركَّز |

الآثار: `{ type: 'focus', key }` لنقل تركيز DOM، و`{ type: 'select', key }` عند تغيّر التبويب النشط (استدعِ
`onValueChange`).

## ثوابت السلوك

- موضع Tab هو التبويب المختار دائمًا، حتى حين يتجول التركيز في الوضع اليدوي، وبعد خروج التركيز.
- التبويب المعطَّل أو المجهول لا يُختار ولا يُركَّز. واختيار المختار لا يصدر أثرًا.
- المفاتيح مع `Alt` أو `Ctrl` أو `⌘`، والمفاتيح التي ليست لنا، تعيد `handled: false` بلا تغيير.
- `sync` يصلح الاختيار إذا حُذف التبويب المختار أو عُطِّل، فيختار أول تبويب متاح ويصدر أثر `select`.
- مفاتيح الألواح المفتوحة فريدة. وفي الوضع المفرد لا يزيد المفتوح على واحد (`DSC-10`، 800 فعل ببذرة ثابتة).
- التبويبات التلقائية تطابق نموذج «امشِ في قائمة المتاح» في الاتجاهين (`DSC-25`، 1000 ضغطة ببذرة ثابتة).
- الفعل الذي لا يغيّر شيئًا يعيد الكائن نفسه.

## حدود معروفة

- لا حذف للتبويبات بمفتاح `Delete`، ولا إعادة ترتيب، ولا تبويبات متجاوزة للعرض مع تمرير.
- عند `sync` يُختار **أول** تبويب متاح، لا الأقرب إلى المحذوف: المحرك لا يعرف موضع المحذوف السابق.
- `PageUp` و`PageDown` ليسا من مفاتيح هذه الوحدة، بخلاف `listKeyAction`.
- حركة فتح اللوح وإغلاقه وقياس ارتفاعه عمل طبقة الربط والأنماط.
- اتجاه سهم الإفصاح (يشير إلى نهاية السطر حين يكون اللوح مغلقًا) شأن الأيقونات، وليس هنا.

</div>
