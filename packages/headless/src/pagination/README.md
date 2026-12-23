<div dir="rtl" lang="ar">

# ترقيم الصفحات — `@hayzo/headless/pagination` (PGN)

```ts
import { paginate, describePagination } from '@hayzo/headless/pagination'

const model = paginate({ total: 95 })   // page 1, 20 rows a page
model.pageCount                          // 5
model.items                              // page buttons and ellipses, in order
model.canPrev                            // false
model.canNext                            // true
describePagination(model).range          // '١ إلى ٢٠ من ٩٥'
```

نداء واحد يعطي كل ما يرسمه عنصر الترقيم. الاختبار `PGN-01` يشغّل هذا المقطع.

## الغرض

نموذج الصفحات خلف عنصر الترقيم: أي أزرار الصفحات تظهر وأين تقع علامات الحذف، وهل السابق والتالي متاحان، وأي
الصفوف على الشاشة، ونموذج تسمية من أرقام خام تصوغها طبقة الربط بأرقام العرض. لا يرسم شيئًا ولا يحتفظ بحالة.

## مستوى الدليل: اختبارات وحدات فقط

34 اختبارًا (`PGN-01` … `PGN-34`) تعمل في Node؛ `PGN-27` وما بعده أضافتها مراجعة مستقلة في `pagination.review.test.ts`. لا متصفح ولا قارئ شاشة. ترتيب الأزرار على الشاشة واتجاه الأسهم
المرسومة مسؤولية طبقة الربط، والقرار فيهما مأخوذ من سجل النمط `pagination` في مجموعة البحث (حالته needs-review).

## الواجهة العامة

```ts
paginate(input?: {
  page?: number                 // 1-based, default 1; clamped in the model
  pageSize?: number             // default 20
  total?: number | null         // null or omitted = unknown
  totalIsEstimate?: boolean
  hasNext?: boolean             // unknown totals: is there a later page? default: assume yes
  rowsOnPage?: number           // unknown totals: rows actually on this page
  siblings?: number             // pages each side of the current one, default 1
  boundaries?: number           // pages always shown at each end, default 1
}): PaginationModel

interface PaginationModel {
  page; pageSize; pageCount: number | null; total: number | null
  totalKind: 'exact' | 'estimated' | 'unknown'
  items: readonly PageItem[]
  canPrev; canNext; prevPage: number | null; nextPage: number | null
  offset: number                // 0-based index of the first row: what to ask the server for
  label: { kind: 'empty' } | { kind: 'rows'; from; to: number | null; total: number | null; totalKind }
}
type PageItem = { type: 'page'; page: number; current: boolean }
              | { type: 'ellipsis'; from: number; to: number | null }

paginationReducer(state: { page; pageSize }, action, ctx?: { total?; hasNext? }): PaginationState
// actions: goTo · next · prev · first · last · setPageSize · sync

describePagination(model, { language?: 'ar' | 'en', numerals?: 'arab' | 'latn' }): PaginationText
pageChevron(move: 'prev' | 'next', dir): 'left' | 'right'
paginationKeyAction(e: KeyInput, { dir }): PaginationAction | null
pageCountOf(total, pageSize): number
```

## أزرار الصفحات وعلامات الحذف

```
total: 1000, page: 25   →   1 … 24 [25] 26 … 50
total: 1000, page: 1    →   [1] 2 3 4 5 … 50
total: 1000, page: 4    →   1 2 3 [4] 5 … 50      // a gap never hides a single page
```

- تظهر دائمًا أول `boundaries` صفحات وآخرها، والصفحة الحالية ومعها `siblings` من كل جهة.
- عدد الخانات ثابت (‎`2·boundaries + 2·siblings + 3`‎) متى زادت الصفحات على ذلك، فلا يتغير عرض العنصر عند التنقل.
- علامة الحذف لا تخفي صفحة واحدة أبدًا: تُعرض تلك الصفحة مكانها.
- كل علامة حذف تحمل `from` و`to`: الصفحات التي تخفيها.

## الإجمالي: دقيق، تقديري، مجهول

| الحالة | المدخل | ما يتغير |
|---|---|---|
| دقيق | `total: 95` | كل شيء معروف |
| تقديري | `total: 12400, totalIsEstimate: true` | `totalKind: 'estimated'`، والصياغة الافتراضية تقول «من نحو» |
| مجهول | بلا `total` | `pageCount: null`. «التالي» متاح حتى يقول الخادم `hasNext: false`. وفي آخر القائمة علامة حذف مفتوحة (`to: null`) |

في الإجمالي المجهول، إن لم تُعطَ `rowsOnPage` في الصفحة الأخيرة فنهاية المدى مجهولة (`to: null`). النموذج يقول
ذلك صراحة ولا يخمّن.

## تغيير حجم الصفحة

`setPageSize` يُبقي **أول صف ظاهر** على الشاشة: الصفحة الجديدة هي التي تحوي ذلك الصف. من الصفحة 3 بحجم 20
(تبدأ بالصف 41): بحجم 50 تصير الصفحة 1، وبحجم 10 تصير الصفحة 5.

## التسمية: أرقام تصوغها طبقة الربط

`model.label` أرقام خام بلا نص. و`describePagination` صياغة افتراضية جاهزة:

```ts
describePagination(model).range                        // '٢١ إلى ٤٠ من ١ ٢٤٠'   (U+202F between the groups)
describePagination(model, { numerals: 'latn' }).range  // '21 إلى 40 من 1,240'
describePagination(model, { language: 'en' }).range    // '21 to 40 of 1,240'
```

الأرقام تُكتب بين كلمات، لا حول شرطة ولا مسافة عادية، لأن المسافة العادية بين مجموعتي أرقام قد تقلب ترتيبهما
المرئي في النص العربي. والفاصل بين الآلاف في الأرقام العربية هو U+202F كما في `formatCount`. وفيها كذلك تسميات
الأزرار: «الصفحة السابقة»، «الصفحة التالية»، «صفحة ٣، الصفحة الحالية»، «التنقل بين الصفحات».

## السابق والتالي منطقيان

«التالي» هو الصفحة اللاحقة أيًّا كان موضعها على الشاشة. في الواجهة العربية يقع «السابق» يمينًا بسهم يشير إلى
اليمين، و«التالي» يسارًا بسهم يشير إلى اليسار:

```ts
pageChevron('next', 'rtl')   // 'left'
pageChevron('prev', 'rtl')   // 'right'
```

`paginationKeyAction` اختصارات اختيارية (APG لا يعرّف أسهمًا للترقيم): `ArrowLeft` و`ArrowRight` ينعكسان مع
الاتجاه، و`Home` و`End` لا ينعكسان. اربطها بعنصر الترقيم نفسه لا بالصفحة كلها، حتى لا تسرق مفاتيح المؤشر من
حقول الإدخال.

## ثوابت السلوك

- الأزرار وعلامات الحذف معًا تغطي الصفحات من 1 إلى الأخيرة، مرة واحدة وبالترتيب (`PGN-08`، 800 حالة ببذرة ثابتة).
- الصفحة خارج المدى تُحصر في النموذج. `NaN` يصير 1 والكسور تُقطع.
- رقم صفحة يتجاوز الأعداد الصحيحة الدقيقة (2^53 − 1)، كالذي يأتي من عنوان URL، يُحصر ويُجاب فورًا: مع إجمالي
  مجهول عند آخر صفحة تبقى أرقام صفوفها دقيقة (`PGN-27`، `PGN-28`). وإجمالي أو حجم صفحة يتجاوز ذلك الحد يرمي
  `INVALID_TOTAL` أو `INVALID_PAGE_SIZE` (`PGN-29`).
- `rowsOnPage` غير العددي كأنه لم يُعطَ، وما زاد منه على حجم الصفحة يُقطع إليه (`PGN-30`).
- لا تسمية تضع مسافة عادية بين مجموعتي أرقام، في اللغتين ونظامي الأرقام (`PGN-31`).
- النتيجة الفارغة صفحة واحدة فارغة، وتسميتها `{ kind: 'empty' }`.
- المخفِّض يعيد الكائن نفسه حين لا يتغير شيء، ويطابق تقطيع مصفوفة صفوف حقيقية (`PGN-22`، 1000 خطوة ببذرة ثابتة).

## حدود معروفة

- **الإجمالي التقديري حدٌّ أعلى صارم.** الصفحة تُحصر في عدد الصفحات المقدَّر و`hasNext` يُهمل معه. فإن كان
  التقدير أقل من الحقيقة تعذّر الوصول إلى الصفحات الزائدة. إن لم يكن التقدير حدًّا أعلى موثوقًا فمرّر
  `total: null` مع `hasNext`. (ثغرة مفتوحة سجّلتها المراجعة.)
- الترقيم بالإزاحة فقط. الترقيم بالمؤشر (cursor) مدعوم بقدر ما يقدّمه `hasNext`، بلا قفز إلى صفحة بعيدة.
- لا حالة تحميل، ولا جلب بيانات، ولا تذكّر للصفحة بين الزيارات.
- `describePagination` لا تذكر اسم المعدود (صف، نتيجة، طلب): تمييز العدد في العربية عمل `@hayzo/arabic/plural`
  وتضيفه طبقة الربط.
- الصياغة بالعربية والإنجليزية فقط.
- أخطاء المطوّر (حجم صفحة صفر، إجمالي سالب) ترمي `PaginationUsageError` وفيه `code` و`fix`. التنقل نفسه لا يرمي.

</div>
