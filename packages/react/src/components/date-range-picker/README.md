<div dir="rtl" lang="ar">

# منتقي المدة — DateRangePicker

```tsx
import { DateRangePicker } from '@hayzo/react/components/date-range-picker'

<DateRangePicker label="فترة الإجازة" onValueChange={(range) => save(range)} />
```

حقلان «من» و«إلى» وتقويم واحد. `range` هي `{ start, end }` بتاريخين ميلاديين بصيغة ISO وكلاهما داخل المدة، أو
`null`. الاختبار `DR-11` يشغّل هذا المقطع.

```tsx
<DateRangePicker
  label="مدة التقرير"
  startName="from"
  endName="to"
  presets={[{ label: 'الربع الأول ٢٠٢٧', value: { start: '2027-01-01', end: '2027-03-31' } }]}
/>
```

## الخصائص

`label`، و`value` / `defaultValue` / `onValueChange(value, { source, calendar, issue })`، و`calendar` و`calendars`
و`dualDisplay`، و`min` و`max` و`isDateUnavailable` و`rangeSpansUnavailable`، و`presets`، و`startName` و`endName`،
و`open` / `defaultOpen` / `onOpenChange(open, { reason })`، و`description` و`error` و`invalid` و`required` و`disabled` و`readOnly`،
و`firstDayOfWeek` و`weekend` و`today`، و`labels` (ومنها `field` و`calendar`). وباقي خصائص DOM تصل إلى الجذر،
و`ref` هي أول خانة في تاريخ البداية.

## السلوك

- الاختيار الأول بداية والثاني نهاية، بأي ترتيب زمني، ومعاينة المدة تتبع المؤشر بينهما. وتُرسل القيمة مرة واحدة.
- Escape الأول يتراجع عن بداية لم تكتمل، والثاني يغلق النافذة.
- **نصف المدة ليس قيمة**: ما دام أحد التاريخين ناقصًا فالقيمة `null`، والمكتوب باقٍ.
- **لا تبديل تلقائي**: نهاية مكتوبة قبل البداية تبقى كما كُتبت، والقيمة `null`، والسبب ظاهر (`date-end-before-start`).
- `issue` يشمل الطرفين أيًّا كان آخر ما كُتب: بداية قبل `min` تُذكر ولو اكتملت المدة بكتابة النهاية (`DR-23`).
- مدة مكتوبة تمر بيوم غير متاح يُقال عنها ذلك (`date-range-unavailable`)، والقيمة تُسلَّم ومعها السبب.

## حدود معروفة

- اختبارات وحدات في jsdom، واستعمال بالفأرة ولوحة المفاتيح ولقطات في Chromium. لا قارئ شاشة ولا جهاز حقيقي.
- شهر واحد في النافذة. لا حد أدنى أو أقصى لطول المدة، ولا مدة مفتوحة الطرف.
- المدة المكتوبة الأطول من عشر سنوات تُفحص أيامها غير المتاحة في العشر الأولى فقط.
- حدود `DateField` و`Calendar` تنطبق هنا.

</div>
