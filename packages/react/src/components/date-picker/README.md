<div dir="rtl" lang="ar">

# منتقي التاريخ — DatePicker

```tsx
import { DatePicker } from '@hayzo/react/components/date-picker'

<DatePicker label="تاريخ التسليم" onValueChange={(date) => save(date)} />
```

حقل يُكتب فيه التاريخ، وزر يفتح تقويمًا، وكلاهما يحرّر قيمة واحدة: تاريخ ميلادي بصيغة ISO أو `null`.
الاختبار `DP-11` يشغّل هذا المقطع.

```tsx
<DatePicker label="تاريخ العقد" calendars={['gregory', 'islamic-umalqura']} dualDisplay />
<DatePicker label="موعد الزيارة" min="2026-12-08" max="2027-01-20" isDateUnavailable={isHoliday} required />
```

مع تقويمين يظهر التبديل في الحقل وفي النافذة، وهما تقويم عرض واحد. و`dualDisplay` يعرض التاريخين تحت الحقل
ورقم اليوم الآخر في كل خانة.

## الخصائص

كل خصائص [DateField](../date-field/README.md) (عدا `suffix`)، ومعها:

| الخاصية | الافتراضي | المعنى |
|---|---|---|
| `open` / `defaultOpen` / `onOpenChange(open, { reason })` | مغلق | `reason`: `trigger`، `keyboard`، `escape`، `outside`، `tab-out`، `select`، `today`، `clear`. |
| `firstDayOfWeek`، `weekend` | من المنطقة | |
| `labels` | عربي وإنجليزي | نصوص المنتقي، و`labels.field` و`labels.calendar` لما بداخله. |

`details.source` في `onValueChange` واحد من: `typing`، `step`، `paste`، `calendar`، `today`، `clear`.

لمن لا يستعمل مكوّناتنا: `useDateField` و`useCalendar` معًا على القيمة نفسها داخل نافذة مكتبته.

## السلوك

- النافذة تُفتح على اليوم المختار أو الحالي، لا على زر. وAlt مع السهم الأسفل يفتحها من أي خانة.
- الاختيار يغلقها ويعيد التركيز، ولو كان اليوم مختارًا من قبل. وEscape يغلقها بلا تغيير.
- «تاريخ اليوم» معطَّل إن كان خارج الحدود، و«مسح» يظهر لحقل اختياري فيه قيمة.

## في شاشة قصيرة

اللوحة لا تزيد على المكان المتاح فوق الحقل أو تحته: يتحرك التقويم داخلها، ويبقى «تاريخ اليوم» و«مسح» ظاهرين أسفلها، واليوم المركَّز عليه يُجلب
إلى ما يظهر (`WF-18`، وقيس في Chromium على 375×740).

## حدود معروفة

- اختبارات وحدات في jsdom، واستعمال بلوحة المفاتيح ولقطات في Chromium. لا قارئ شاشة ولا جهاز حقيقي.
- الجذر هو جذر `DateField` (أي `data-hz="date-field"`)، و`data-hz="date-picker"` على الزر والنافذة.
- على الشاشات الضيقة تبقى نافذة منبثقة، لا ورقة تملأ الشاشة. وليس لها حد ارتفاع: بمقاسات اللمس على شاشة قصيرة قد
  ينزل صف «تاريخ اليوم» و«مسح» تحت حافة الشاشة إلى أن تُمرَّر الصفحة.
- لا اختيار أسبوع أو شهر أو ربع سنة، ولا وقت.

</div>
