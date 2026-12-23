<div dir="rtl" lang="ar">

# styles/components/number-field

```ts
import { layer } from '@hayzo/styles/components/number-field'
```

إطار الحقول الرقمية الأربعة: `number-field.css` تختار `[data-numeric-field]`، وهي السمة التي يحملها جذر `NumberField` و`CurrencyField` و`PercentField` و`QuantityField`. فلا نسخة ثانية من هذه القواعد، وكل حقل من الثلاثة الأخرى يضيف وصفة صغيرة لما ينفرد به.

كل رمز اسم بديل لرمز دلالي (`overridableBy: []`)، والوصفة داخل `@layer hayzo` ولا تقرأ غير رموز مكوّنها. **مستوى الدليل:** اختبارات وحدات (`NF-30` … `NF-32` في `packages/react/src/components/number-field`).

الطبقة `hz-components-number-field` لا تصل إلى `ExperienceScope` إلا بعد أن يسجّلها المولّد (`pnpm gen`).

</div>
