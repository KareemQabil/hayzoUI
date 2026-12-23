<div dir="rtl" lang="ar">

# المنزلق والمدى — `@hayzo/headless/range` (RNG)

```ts
import { createRange } from '@hayzo/headless/range'

const range = createRange()                              // 0…100, step 1, RTL
range.valueAt(0.25)                                      // 75 — a quarter of the way from the LEFT edge
range.positionOf(0)                                      // 1  — the minimum is at the right edge
range.key([50], 0, { key: 'ArrowLeft' }).values          // [51] — toward the maximum
```

بلا أي خيار: منزلق من 0 إلى 100 بخطوة 1 في واجهة من اليمين إلى اليسار، وحدّه الأدنى على اليمين. الاختبار
`RNG-01` يشغّل هذا المقطع.

## الغرض

حساب المنزلق ومنزلق المدى: تحويل القيمة إلى موضع والعكس مع الخطوة، وعدة مقابض لا تتجاوز بعضها (أو تتبادل
المواضع باختيارك)، وخطوات لوحة المفاتيح، والاتجاه المنطقي، والوضع العمودي والمعكوس. لا يقيس شيئًا في DOM:
المواضع كسور من 0 إلى 1 من طول المسار، وطبقة الربط تقيس المسار والمؤشر.

## مستوى الدليل: اختبارات وحدات فقط

38 اختبارًا (`RNG-01` … `RNG-38`) تعمل في Node؛ `RNG-29` وما بعده أضافتها مراجعة مستقلة في `range.review.test.ts`. لا متصفح، ولا مؤشر أو لمس حقيقي، ولا قارئ شاشة. جدول المفاتيح
في الواجهة العربية مأخوذ من سجلّي النمط `slider` و`slider-multithumb` في مجموعة البحث (حالتهما needs-review)،
والحالة الاختبارية المذكورة هناك منفَّذة في `RNG-11`.

## الموضع: كسر من حافة ثابتة

`position` يُقاس دائمًا من **الحافة اليسرى** (في الأفقي) أو **العليا** (في العمودي)، لأن هذا ما تقيسه طبقة
الربط من المؤشر. أما `percent` فيُقاس دائمًا من الحد الأدنى، ولا يتأثر بالاتجاه.

| الوضع | موضع الحد الأدنى |
|---|---|
| أفقي، من اليمين إلى اليسار (الافتراضي) | اليمين |
| أفقي، من اليسار إلى اليمين | اليسار |
| أفقي معكوس (`inverted`) | ينقلب: اليسار في العربية، واليمين في الإنجليزية |
| عمودي | الأسفل، في الاتجاهين |
| عمودي معكوس | الأعلى |

لمنزلق محوره فيزيائي لا نصي داخل واجهة عربية (توازن الصوت، خط زمني يبقى من اليسار إلى اليمين) أعطِ
`dir: 'ltr'` لذلك المنزلق.

## المفاتيح

| المفتاح | المعنى |
|---|---|
| `ArrowLeft` / `ArrowRight` | في الأفقي: السهم المتجه نحو الحد الأعلى يزيد. في العربية `ArrowLeft` يزيد و`ArrowRight` ينقص |
| `ArrowUp` / `ArrowDown` | يزيد / ينقص، في الاتجاهين. ينعكسان في العمودي المعكوس فقط |
| `PageUp` / `PageDown` | خطوة كبيرة زيادةً / نقصًا (الافتراضي 10 خطوات، أو `largeStep`) |
| `Shift` + سهم | خطوة كبيرة |
| `Home` / `End` | الحد الأدنى / الأعلى، ولا ينعكسان |

في المنزلق العمودي يتبع السهمان الأفقيان اتجاه النص وحده. و`Alt` و`Ctrl` و`⌘` مع أي مفتاح ليست لنا
(`handled: false`). والمفتاح الذي لا يغيّر القيمة عند الطرف يبقى `handled: true`، حتى لا تتحرك الصفحة.

## خطوات عشرية دقيقة

القيم تُحسب على أعداد صحيحة عبر `@hayzo/arabic/number`، لا بجمع الكسور العائمة:

```ts
const range = createRange({ dir: 'ltr', min: 0, max: 1, step: 0.1 })
// three ArrowUp presses from 0 → exactly 0.3   (0.1 + 0.1 + 0.1 === 0.30000000000000004)
```

كل قيمة هي `min + k × step` بعدد صحيح `k`. وإن لم يقع `max` على خطوة فأعلى قيمة ممكنة هي آخر خطوة تحته، كما في
`<input type="range">`. و`range.max` يعيد تلك القيمة.

## عدة مقابض

```ts
createRange({ dir: 'ltr' }).move([20, 60], 0, 90)                     // { values: [60, 60], index: 0 } — stops
createRange({ dir: 'ltr', minDistance: 10 }).move([20, 60], 0, 90)    // { values: [50, 60], index: 0 }
createRange({ dir: 'ltr', crossing: 'swap' }).move([20, 60], 0, 90)   // { values: [60, 90], index: 1 } — passes
```

- `crossing: 'block'` (الافتراضي): المقبض يقف عند جاره. و`minDistance` أصغر مسافة بينهما.
- `crossing: 'swap'`: المقبض يتجاوز جاره، والنتيجة تحمل فهرسه الجديد لينتقل التركيز معه.
- القيم مرتبة تصاعديًا دائمًا. في العربية مقبض الحد الأدنى هو الأيمن، وترتيب المقابض (وترتيب Tab) يبقى من
  الأدنى إلى الأعلى.
- `thumbs(values)` يعطي لكل مقبض `value` و`percent` و`position` و`min` و`max`، والأخيران هما `aria-valuemin`
  و`aria-valuemax` بعد تضييق الجارين.

## الواجهة العامة

```ts
createRange(options?: {
  min?: number; max?: number; step?: number; largeStep?: number      // 0, 100, 1, 10 × step
  dir?: 'rtl' | 'ltr'; orientation?: 'horizontal' | 'vertical'; inverted?: boolean
  crossing?: 'block' | 'swap'; minDistance?: number
}): Range

interface Range {
  min; max; step; steps; dir; orientation; inverted; crossing
  snap(value): number                        // nearest allowed value, ties go up
  normalize(values): number[]                // snapped, clamped, sorted
  percentOf(value): number                   // 0…1 from the minimum
  positionOf(value): number                  // 0…1 from the left / top edge
  valueAt(position): number
  move(values, index, target): { values; index }
  key(values, index, e: KeyInput): { values; index; handled }
  keyIntent(e): { type: 'step'; steps } | { type: 'min' } | { type: 'max' } | null
  nearestThumb(values, value): number
  thumbs(values): RangeThumb[]
  fill(values): { from; to }                 // the filled part of the track, as two positions
  initial(values?): RangeState
  reduce(state, action): { state; effects }
}
```

المخفِّض لتفاعل السحب. حالته `{ values, active, dragging }`، وأفعاله `pointerDown` `pointerMove` `pointerUp`
`key` `setValues` `focus` `blur`. وآثاره:

| الأثر | متى |
|---|---|
| `change { values }` | تغيّرت القيم (يتكرر في أثناء السحب) |
| `commit { values }` | انتهى التفاعل: ضغطة مفتاح، أو رفع المؤشر |
| `focusThumb { index }` | انقل التركيز إلى هذا المقبض (بعد ضغط المؤشر، أو عند تبادل المقابض) |

`setValues` من الخارج (قيمة مُتحكَّم بها) لا يصدر أي أثر.

## ثوابت السلوك

- كل قيمة ناتجة تقع على خطوة داخل المدى. الموضع خارج المسار و`NaN` يُحصران ولا يرميان.
- القيم مرتبة دائمًا، والمسافة بين الجارين لا تقل عن `minDistance` (`RNG-22`، 700 حركة ببذرة ثابتة).
- كل قيمة ممكنة تساوي العدد العشري المبني من أعداد صحيحة (`RNG-10`، 600 حالة ببذرة ثابتة).
- الفعل الذي لا يغيّر شيئًا يعيد كائن الحالة نفسه بلا آثار.
- القيمة تحت موضع المقبض هي قيمة المقبض نفسها، في الأوضاع الثمانية (اتجاهان × أفقي وعمودي × معكوس أو لا)
  (`RNG-29`، 640 حالة ببذرة ثابتة). والعربية صورة مرآة تامة للإنجليزية في المواضع والسهمين الأفقيين (`RNG-30`).
- `setValues` بعدد مقابض أقل: إن زال المقبض النشط انتهى سحبه وصار `active` يساوي `null`، بلا آثار (`RNG-37`).
  وفهرس مقبض ليس عددًا صحيحًا داخل المدى يُهمل في `focus` و`key` (`RNG-36`).

## حدود معروفة

- لا علامات على المسار (marks)، ولا مقياس غير خطي (لوغاريتمي)، ولا خطوة `any`.
- `minDistance` لا يُطبَّق مع `crossing: 'swap'`.
- ضغط المؤشر يأخذ أقرب مقبض. وعند تطابق مقبضين يحسم الأمرَ الجانبُ الذي وقع فيه الضغط.
- `aria-valuetext` بأرقام العرض ووحداته عمل طبقة الربط.
- الأرقام بدقة `number` في JavaScript. خيارات يتجاوز عدد خطواتها 2^53 ترمي `TOO_MANY_STEPS`.
- أخطاء الخيارات ترمي `RangeUsageError` وفيه `code` (`INVALID_BOUNDS` أو `INVALID_STEP` أو `TOO_MANY_STEPS`) و`fix`.
- المقيس: 20,000 حركة مؤشر على منزلق خطوته 0.01 في أقل من ثانيتين (`RNG-28`، بهامش واسع).

</div>
