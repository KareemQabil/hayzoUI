<div dir="rtl" lang="ar">

# أنماط النموذج — `styles/components/form`

```ts
import { layer } from '@hayzo/styles/components/form'
```

طبقة الرموز `hz-components-form` والوصفة `form.css` لثلاثة جذور: `form` و`form-field` و`form-summary`. الاختبارات `FM-41`
إلى `FM-44` في `packages/react/src/components/form/form.test.tsx`.

- كل رمز اسم بديل لرمز دلالي، و`overridableBy: []`. والوصفة تقرأ رموز الطبقة كلها ولا تقرأ غيرها.
- الوصفة لا تنسّق عنصر الإدخال نفسه: لحقول حيز وصفاتها، وللعنصر العادي أنماط التطبيق.
- ارتفاع السطر 1.95 يترك مكانًا للتنوين والشدة في خطوط الواجهة الثلاثة.

## الحدود المعروفة

- المسافة بين الحقول (`gap`) تستعير `control.overlay-padding` لأنه لا يوجد رمز دلالي للمسافة بين الأقسام.
- الطبقة غير مسجّلة إلى أن يسجّلها المولّد، فلا أنماط داخل `ExperienceScope` قبل ذلك.

</div>
