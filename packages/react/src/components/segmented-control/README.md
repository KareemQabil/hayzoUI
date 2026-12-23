# تحكم مقسَّم: SegmentedControl

```tsx
import { SegmentedControl } from '@hayzo/react/components/segmented-control'

<SegmentedControl label="الفترة" options={['يوم', 'أسبوع', 'شهر']} />
```

مجموعة راديو حقيقية، أول خيار فيها مختار. يشغّل الاختبار `SG-01` هذا السطر.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّب مرة واحدة بنص برمجي في Chromium وروجعت لقطات بالعربية والإنجليزية، فاتحًا وداكنًا، وفي وضع الألوان المفروضة. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس.

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `label`، `options` | مطلوبتان | الخيار نص، أو `{ value, label, icon, iconOnly, disabled }` |
| `value`، `defaultValue`، `onValueChange` | أول خيار متاح | `null` تعني «لا اختيار» وهي محكومة |
| `hideLabel` | `false` | يبقى الاسم لقارئ الشاشة |
| `size`، `fullWidth` | `md`، `false` | |
| `description`، `error`، `invalid`، `required`، `disabled`، `readOnly`، `name` | — | كبقية الحقول |

`ref` وخصائص `aria-*` تصل إلى المجموعة، والبقية إلى الجذر.

## لوحة المفاتيح

| المفتاح | RTL | LTR |
| --- | --- | --- |
| `ArrowLeft` | التالي | السابق |
| `ArrowRight` | السابق | التالي |
| `ArrowDown` / `ArrowUp` | التالي / السابق | كذلك |
| `Home` / `End` | الأول / الأخير | كذلك |

الأسهم تختار فورًا وتدور. نتولاها نحن لا المتصفح، حتى يكون معناها واحدًا في كل المتصفحات.

## مع مكتبة أخرى

```tsx
const view = useSegmentedControl({ options: ['list', 'grid'] })
<div {...view.getGroupProps()}>
  <label><input {...view.getInputProps('list')} /> قائمة</label>
</div>
```

يعمل على أي `<input>` بلا `ExperienceScope`، والاتجاه من الصفحة نفسها (`SG-09`).

## الحدود المعروفة

- المؤشر لا ينزلق بين المقاطع.
- أفقي فقط، ويلتف على أكثر من سطر إن ضاق المكان.
- لتبديل محتوى الصفحة استعمل التبويبات، فمعناها مختلف لقارئ الشاشة.

ملفات الأسلوب: `packages/styles/src/components/segmented-control/`.
