<div dir="rtl" lang="ar">

# أسلوب التجربة

طبقة الرموز ووصفة CSS للمكوّن `Experience`.

```ts
import { layer } from '@hayzo/styles/components/experience'
```

المعرّف `hz-components-experience`، والوصفة `@hayzo/styles/components/experience/experience.css`. الاختبار `XR-08` يستورد الاثنين.

**مستوى الدليل: اختبارات وحدة** (`XR-08` و`XR-09` و`XR-25` و`XR-28`)، ومراجعة بالعين في Chromium.

هنا تصير أدوار المعالجة المجردة في `@hayzo/experience/hierarchy` قيمًا:

| القناة | الدور ← الرمز |
| --- | --- |
| المقاس | ‎-1 ← `text-small-size`، 0 ← `text-size`، 1 ← `text-large-size`، 2 ← 1.4 من `text-large-size` |
| الوزن | 0 ← `normal`، 1 ← `weight.medium`، 2 ← `weight.strong` |
| النبرة | خافتة وهادئة ← `color.muted`، عادية وقوية ← `color.text` |
| الاحتواء | سطح مستقل ← `surface.sunken` مع زاوية وحشو |

معالجة الإجراءات يحملها `Button` نفسه.

## الحدود المعروفة

- لا رمز دلالي لمقاس فوق العنوان، ولذلك المقاس 2 نسبة في الوصفة.
- الطبقة تصل إلى `ExperienceScope` بعد أن تُسجَّل بالأمر `pnpm gen`.

</div>
