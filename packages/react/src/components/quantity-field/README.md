<div dir="rtl" lang="ar">

# QuantityField و`useQuantityField`

```tsx
<QuantityField label="الكمية" onValueChange={(count) => save(count)} />
```

حقل عدد صحيح بزرّي إنقاص وزيادة، من صفر فأعلى. القيمة `number` صحيح دقيق دائمًا (١٥ رقمًا على الأكثر) أو `null`. الاختبار `QF-01` يشغّل هذا المقطع.

**مستوى الدليل:** كما في [NumberField](../number-field/README.md): اختبارات وحدات، ونظرة إلى المختبر في Chromium بلا واجهة، ومنها ضغط مطوّل بالفأرة. اللمس الحقيقي لم يُجرَّب.

## الخطّاف مع مكتبة أخرى

```tsx
import { useQuantityField } from '@hayzo/react/components/quantity-field'

function Guests() {
  const guests = useQuantityField({ min: 1, max: 8, onValueChange: save })
  return (
    <div>
      <Label {...guests.getLabelProps()}>عدد الضيوف</Label>
      <Button {...guests.getDecrementButtonProps()}>−</Button>
      <Input {...guests.getInputProps()} />
      <Button {...guests.getIncrementButtonProps()}>+</Button>
    </div>
  )
}
```

المثال لـ shadcn/ui مكتوب ولم يُشغَّل. المختبَر `<input>` وزرّان عاديان بلا نطاق (`QF-12`).

## ما يزيده على NumberField

| الخاصية | الافتراضي |
|---|---|
| `min` | `0`. و`null` يسمح بالسالب (تسوية مخزون). |
| `max` | بلا حدّ |
| `step` | `1`، عدد صحيح موجب |

- **لوحة المفاتيح:** السهمان لأعلى ولأسفل خطوة، وPage Up/Down عشر خطوات، في الاتجاهين سواء. Home وEnd للمؤشر.
- **الزرّان:** الإنقاص في بداية السطر والزيادة في نهايته، فالإنقاص على اليمين في واجهة عربية. ليسا محطتي Tab لأن السهمين يؤديان عملهما، واسم كل منهما «زيادة» أو «إنقاص» مع اسم الحقل.
- **الضغط المطوّل** يكرر الخطوة حتى الحد. وباللمس تقع الخطوة عند رفع الإصبع، فالتمرير الذي يبدأ فوق الزر لا يغيّر شيئًا. المؤقتات تُمرَّر عبر `scheduler` في الاختبارات.
- **عند الحد** يُقال ذلك، ويصير الزر `aria-disabled` لا `disabled` كي لا يضيع التركيز أو الضغطة.
- الخطوة من مسودة خارج الحدود تعيدها إلى داخلها، ومن مسودة غير مقروءة لا تغيّر شيئًا وتُظهر السبب.

## حدود معروفة

- سرعة التكرار ثابتة ولا تتسارع.
- الخطوة لا تلتصق بمضاعفات `step`: من 7 بخطوة 6 إلى 13.

`pnpm exec vitest run packages/react/src/components/quantity-field` — المعرّفات `QF-01` … `QF-16`.

</div>
