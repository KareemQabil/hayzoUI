<div dir="rtl" lang="ar">

# PercentField و`usePercentField`

```tsx
<PercentField label="نسبة الخصم" onValueChange={(ratio) => save(ratio)} />
```

حقل نسبة مئوية. يكتب المستخدم «١٢٫٥» أو `12.5%` أو `٪١٢٫٥`، والقيمة هي النسبة الدقيقة `0.125` من النوع `Decimal`. الاختبار `PF-01` يشغّل هذا المقطع.

**مستوى الدليل:** كما في [NumberField](../number-field/README.md): اختبارات وحدات، ونظرة إلى المختبر في Chromium بلا واجهة.

## الخطّاف مع مكتبة أخرى

```tsx
import { usePercentField } from '@hayzo/react/components/percent-field'

function Discount() {
  const discount = usePercentField({ min: 0, max: 1, onValueChange: save })
  return <Input suffix={discount.percentSign} status={discount.invalid ? 'error' : undefined} {...discount.getInputProps()} />
}
```

المثال لـ Ant Design مكتوب ولم يُشغَّل. المختبَر `<input>` عادي بلا نطاق (`PF-07`).

## ما يزيده على NumberField

كل سلوك [NumberField](../number-field/README.md) هنا كما هو. ويختلف في أن `value` و`min` و`max` و`step` كلها **نسب**: ‏`max={1}` مئة بالمئة، و`step="0.01"` نقطة مئوية. و`maxFractionDigits` تعدّ خانات الرقم الذي يراه المستخدم.

- `details.percent` هو الرقم كما كُتب (`12.5`)، و`details.number` النسبة كـ`number` مع `lossy`.
- العلامة جزء من النص المعروض، فالرقم وعلامته في اتجاه واحد معزول. وأثناء التحرير تقف العلامة في مكانها نفسه خارج النص، فلا تتحرك الأرقام.
- مع `name` يستلم النموذج الأصلي النسبة نفسها (`0.125`)، لا الرقم المعروض.
- الرسائل تتكلم بالنسبة المئوية: «أعلى قيمة مقبولة ١٠٠٪».

## حدود معروفة

- العلامة على يمين الأرقام دائمًا. جهتها في العربية عرف يحتاج مراجعة مختص (البند D5 في `docs/arabic/BLIND_SPOTS.md`)، ولا يوجد خيار لتغييرها.
- كتابة `0.125` تعني ثُمن الواحد بالمئة، لا 12.5%.

`pnpm exec vitest run packages/react/src/components/percent-field` — المعرّفات `PF-01` … `PF-11`.

</div>
