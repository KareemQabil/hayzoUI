<div dir="rtl" lang="ar">

# NumberField و`useNumberField`

```tsx
<NumberField label="الوزن" onValueChange={(value) => save(value)} />
```

حقل رقم عشري دقيق. يقبل `1250.5` و`١٢٥٠٫٥` و`۱۲۵۰٫۵` على السواء، ويسلّم `Decimal` من `@hayzo/arabic/number` (لا `number` عائمًا)، ويعرض الرقم عند المغادرة مجمَّعًا بأرقام النطاق. الاختبار `NF-01` يشغّل هذا المقطع.

**مستوى الدليل:** اختبارات وحدات في jsdom، ونظرة بالعين إلى المختبر في Chromium بلا واجهة (عربي وإنجليزي، فاتح وداكن، مكثف ولمس، وألوان إجبارية). لم يُجرَّب على هاتف ولا بقارئ شاشة ولا في متصفح آخر.

## الخطّاف مع مكتبة أخرى

الخطّاف لا يحتاج إلى أي مكوّن من حيز ولا إلى `ExperienceScope`. بلا نطاق يفترض `ar-EG`، ويمكن تمرير `locale` و`numerals` و`direction`.

```tsx
import { useNumberField } from '@hayzo/react/components/number-field'

// shadcn/ui
function Weight() {
  const weight = useNumberField({ min: 0, onValueChange: save })
  return (
    <div>
      <Label {...weight.getLabelProps()}>الوزن</Label>
      <Input {...weight.getInputProps()} />
      <div {...weight.getMessagesProps()}>
        {weight.error && <p {...weight.getErrorProps()}>{weight.error}</p>}
      </div>
      {weight.suggestions.map((s) => (
        <Button key={s.key} variant="outline" onClick={s.choose}><bdi dir="ltr">{s.text}</bdi> {s.meaning}</Button>
      ))}
    </div>
  )
}

// MUI
<TextField label="الوزن" error={weight.invalid} helperText={weight.error} slotProps={{ htmlInput: weight.getInputProps() }} />

// Ant Design — Input وليس InputNumber: الثاني يخزّن number ويرفض الأرقام العربية
<Input status={weight.invalid ? 'error' : undefined} {...weight.getInputProps()} />
```

أمثلة الكتابة فقط: هذه المكتبات غير مثبَّتة في المستودع ولم تُشغَّل معها. المختبَر هو `<input>` عادي (`NF-27`)، ومكوّن يلفّ العنصر ويعيد في `ref` كائنًا بدل العنصر كما يفعل Ant Design (`NF-28`).

لإضافة معالج خاص يُمرَّر عبر الدالة لا بعدها: `getInputProps({ onBlur })`. المعالجان يعملان معًا، و`preventDefault()` في معالجك يوقف معالج الحقل.

## القيمة

| الخاصية | المعنى |
|---|---|
| `value` / `defaultValue` | `Decimal` أو نص عشري (`"1250.5"`) أو `number` أو `bigint`. و`null` حقل فارغ متحكَّم فيه. |
| `onValueChange(value, details)` | `value` هي `Decimal` أو `null`. لا تُستدعى إن لم تتغير القيمة: `1.5` و`1.50` قيمة واحدة. |
| `details` | `reason`، `text`، `status` (تفرّق بين الفارغ وغير الصالح)، `canonical`، `error`، `suggestions`، `paste`، و`number: { value, lossy }`. |
| `onDraftChange(details)` | كل تغيّر في المسودة، ومنها ما لم يصر قيمة. |

الصفر قيمة، والفارغ `null`. والمسودة غير الصالحة قيمتها `null` ونصها باقٍ أمام المستخدم.

## الخيارات

| الخاصية | الافتراضي |
|---|---|
| `min` / `max` | بلا حدّ |
| `outOfRange` | `error`: يبقى المكتوب ويظهر السبب. `clamp`: يُنقل إلى الحد عند المغادرة ويُقال ذلك. |
| `step` | غير موجود. وجوده يجعل الحقل `spinbutton`: السهمان خطوة، وPage Up/Down عشر خطوات. |
| `stepButtons` | `false` (في المكوّن) |
| `maxFractionDigits` | بلا حدّ. `0` للأعداد الصحيحة. الزائد خطأ، ولا يُقرَّب. |
| `minFractionDigits`، `grouping`، `maxIntegerDigits` | شكل العرض، وأقصى طول |
| `allowNegative` | مقبول. وذكره صراحة (أو `min` سالب) يطلب من الهاتف لوحة فيها علامة السالب. |
| `decimalSeparator` | غير مثبَّت: الفاصلة تُسأل ولا تُخمَّن. `,` لصيغة المغرب العربي `1.234,5`. |
| `transliterate` | `false`: الأرقام تبقى كما كُتبت حتى المغادرة |
| `validateOn` / `showValidation` | `blur` / `false` |
| `name` | يُضاف حقل مخفي فيه القيمة الدقيقة بأرقام ASCII |

`ref` هو `<input>`. و`id` و`className` و`style` و`hidden` و`data-*` تذهب إلى الجذر، وكل ما عداها (`autoFocus`، `maxLength`، `aria-*`، المعالجات) إلى `<input>`.

## السلوك

- **المسودة كما كُتبت.** لا تجميع ولا تقريب ولا حذف أثناء الكتابة. حرف مثل `12a` يبقى ويُشرح بعد المغادرة، فلا تضيع ضغطة بلا تفسير. التبديل الوحيد أن المسافة العادية تصير U+202F كي لا تنعكس المجموعات العربية.
- **المؤشر** يبقى بين الرقمين نفسيهما عند التركيز والمغادرة وتبديل الأرقام، وكذلك التحديد (`NF-09` … `NF-13`).
- **الفاصلة الملتبسة** (`1,234`) لا تُخمَّن: تظهر القراءتان زرّين، وبجانب كل منهما معنى الفاصلة فيها.
- **اللصق** من إكسل أو واتساب أو PDF: تُحذف الكلمات والرموز حول الرقم وعلامات الاتجاه الخفية، ويُكتب ما حُذف. وما قد يغيّر الرقم («١٢ ألف») يبقى ظاهرًا كخطأ. وCtrl+Z يتراجع عن اللصق (جُرّب في Chromium).
- **Escape** يعيد المسودة إلى ما كانت عليه عند التركيز ولا يغلق النافذة المحيطة. والضغطة التالية تغلقها.
- **القيمة خارج الحدود التي جاءت من المالك** (١٢ والحد الأدنى ١٨) تبقى عنده: المرور على الحقل يُظهر السبب ولا يستدعي `onValueChange`. تصير `null` عند أول تعديل، وEscape يعيدها.
- **النموذج الأصلي (native):** المسودة غير المقروءة تمنع الإرسال بدل أن تُرسَل فارغة، وزر إعادة الضبط يعيد القيمة الأولى.
- أثناء التركيب (composition) لا يُعاد كتابة شيء.
- المالك المتحكِّم الذي لا يقبل تغييرًا تعود قيمته إلى الحقل عند المغادرة، لا في وسط الكتابة.

## حدود معروفة

- لا خطوة بعجلة الفأرة، عن قصد.
- النص المسحوب إلى الحقل (drag and drop) يُقرأ كما هو ولا يُنظَّف كاللصق.
- المسودة المختلطة الأرقام (`١2٣`) مقبولة بلا إشارة.
- لوحة iOS الرقمية ليس فيها علامة سالب؛ والحقل الافتراضي يطلبها رغم أنه يقبل السالب. اذكر `allowNegative` إن كان السالب متوقعًا.
- المالك الذي قيمته `null` أصلًا لا يستطيع مسح مسودة غير صالحة بتمرير `null` مرة أخرى؛ أعد ضبط النموذج أو غيّر `key`.
- رسائل أخطاء القراءة من `@hayzo/arabic/number` لأن دليل الرسائل لا يحوي رموز `number.*` بعد.

## الملفات

`use-numeric-core.ts` هو التنفيذ الواحد وراء الحقول الأربعة، و`numeric-shell.tsx` هيكلها المشترك، و`environment.ts` قراءة النطاق أو بدائله. كلها داخلية. و`typing.ts` أدوات اختبار: `CurrencyField` و`PercentField` و`QuantityField` تستعملها أيضًا.

`pnpm exec vitest run packages/react/src/components/number-field` — المعرّفات `NF-01` … `NF-40`، ومنها 600 تعديل عشوائي مقابل نموذج نصي (`NF-13`، البذرة 20261401).

</div>
