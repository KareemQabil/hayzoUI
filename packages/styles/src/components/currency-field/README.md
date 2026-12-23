<div dir="rtl" lang="ar">

# styles/components/currency-field

```ts
import { layer } from '@hayzo/styles/components/currency-field'
```

ما ينفرد به حقل المبلغ: العملة بجانب الرقم. مكانها يتبع اللغة بـ`:lang(ar)`: بعد المبلغ في العربية وقبله في الإنجليزية. الإطار في `number-field.css`.

كل رمز اسم بديل لرمز دلالي (`overridableBy: []`)، والوصفة داخل `@layer hayzo` ولا تقرأ غير رموز مكوّنها. **مستوى الدليل:** اختبارات وحدات (`CF-17` و`CF-18` في `packages/react/src/components/currency-field`).

الطبقة `hz-components-currency-field` لا تصل إلى `ExperienceScope` إلا بعد أن يسجّلها المولّد (`pnpm gen`).

</div>
