# المنزلق والمدى: Slider و RangeSlider

```tsx
import { RangeSlider, Slider } from '@hayzo/react/components/slider'

<Slider label="مستوى الصوت" />
<RangeSlider label="السعر" max={5000} step={50} onValueCommit={([from, to]) => search(from, to)} />
```

من 0 إلى 100 بلا إعداد، والحد الأدنى يمينًا في العربية، والقيمة تُعرض وتُقرأ بأرقام العرض. يشغّل الاختباران `SLD-01` و`SLD-09` هذين السطرين.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّب مرة واحدة بنص برمجي في Chromium وروجعت لقطات بالعربية والإنجليزية، فاتحًا وداكنًا، وفي وضع الألوان المفروضة. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس.

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `min`، `max`، `step`، `largeStep` | `0`، `100`، `1`، عشر خطوات | الخطوات العشرية دقيقة: 0.1 ثلاث مرات تساوي 0.3 |
| `value`، `defaultValue`، `onValueChange` | `min`، أو `[min, max]` | يُستدعى مع كل خطوة في أثناء السحب |
| `onValueCommit` | — | مرة واحدة عند انتهاء السحب أو الضغطة: هنا تحفظ |
| `minDistance` | `0` | في `RangeSlider`: أصغر مسافة بين القيمتين |
| `formatValue(value, numerals)` | الرقم بأرقام العرض | للوحدات والعملة، ويُقرأ كذلك |
| `marks` | — | أرقام، أو `{ value, label }` |
| `orientation` | `horizontal` | العمودي حدّه الأدنى أسفل في الاتجاهين |
| `contentDirection` | اتجاه الواجهة | `ltr` لمقياس فيزيائي كتوازن السماعتين |
| `hideLabel`، `showValue`، `description`، `error`، `invalid`، `disabled`، `readOnly`، `name` | — | |

## لوحة المفاتيح

| المفتاح | RTL | LTR |
| --- | --- | --- |
| `ArrowLeft` | يزيد | ينقص |
| `ArrowRight` | ينقص | يزيد |
| `ArrowUp` / `ArrowDown` | يزيد / ينقص | كذلك |
| `PageUp` / `PageDown`، و`Shift` مع سهم | خطوة كبيرة | كذلك |
| `Home` / `End` | الأدنى / الأعلى | كذلك |

## مع مكتبة أخرى

```tsx
const volume = useSlider({ defaultValue: 40 })
<label {...volume.getLabelProps()}>الصوت</label>
<input {...volume.getInputProps()} />
```

يعمل على أي `<input>` بلا `ExperienceScope` (`SLD-14`): المتصفح يرسم ويسحب، ونحن نتولى الأسهم والنص المقروء. ولترسم المسار بنفسك ضع
`getTrackProps()` عليه، وموضع كل مقبض `thumbs[n].percent` من بداية السطر. و`useRangeSlider` مثله، ومعه `getGroupProps()` و`getInputProps('from' | 'to')`.

## ما تتولاه عنك

- كل مقبض فيه `<input type="range">` حقيقي، فيعمل مع النماذج ومع إيماءات قارئ الشاشة.
- المدى مكتوب بالكلمات: «من ٢٠ إلى ٨٠».
- القيمة تُرسل في النموذج رقمًا لاتينيًا مهما كانت أرقام العرض.

## الحدود المعروفة

- لا حالة فارغة: للمنزلق قيمة دائمًا.
- مقياس خطي فقط، ومقبضان على الأكثر، يقف كل منهما عند الآخر.
- تسميات العلامات المتقاربة قد تتداخل: اختر عددًا يتسع له المكان.
- حلقة التركيز قد تظهر بعد السحب بالفأرة.

ملفات الأسلوب: `packages/styles/src/components/slider/`.
