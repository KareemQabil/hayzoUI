<div dir="rtl" lang="ar">

# التقويم — Calendar وRangeCalendar

```tsx
import { Calendar } from '@hayzo/react/components/calendar'

<Calendar label="تاريخ التسليم" onValueChange={(date) => save(date)} />
```

شبكة شهر كاملة بلا إعداد: أسماء عربية، وأرقام النطاق، وأسبوع يبدأ كما في المنطقة (السبت في مصر، الأحد في السعودية)،
ولوحة مفاتيح تتبع الاتجاه. `date` دائمًا تاريخ ميلادي بصيغة ISO، مثل `2026-12-16`، أيًّا كان التقويم المعروض.
يعمل داخل `ExperienceScope`. الاختبار `CL-01` يشغّل هذا المقطع.

```tsx
<Calendar label="تاريخ التسليم" calendars={['gregory', 'islamic-umalqura']} dualDisplay />
<Calendar label="موعد الزيارة" min="2026-12-08" max="2027-01-20" isDateUnavailable={isHoliday} />
<RangeCalendar label="مدة الإقامة" onValueChange={(range) => save(range)} />   // { start, end } أو null
```

## من دون مكوّناتنا

الخطّاف `useCalendar` يعطي كل شيء عدا الرسم، ويعمل على أي عناصر، ومن دون `ExperienceScope` (الافتراضي عندها `ar-EG`
وأرقام لاتينية وتقويم ميلادي). الاختبار `CL-20` يشغّله على عناصر عادية.

```tsx
const cal = useCalendar({ defaultValue: '2026-12-23' })

<h2>{cal.heading}</h2>
<div {...cal.getGridProps()}>
  {cal.weeks.map((week) => (
    <div role="row" key={week[0].iso}>
      {week.map((day) => <span key={day.iso} {...cal.getCellProps(day)}>{day.inMonth && day.text}</span>)}
    </div>
  ))}
</div>
```

ومعه `getPreviousProps` و`getNextProps` و`getMonthSelectProps` و`getYearSelectProps` و`getCalendarProps(id)`،
والقوائم `weekdays` و`months` و`years`، والحالتان `pending` و`valueOutOfRange`. ولمدة من تاريخين: `mode: 'range'`.

## الخصائص

| الخاصية | الافتراضي | المعنى |
|---|---|---|
| `label` | مطلوبة | اسم التقويم لقارئ الشاشة. لا يُرسم. |
| `value` / `defaultValue` / `onValueChange(value, { calendar })` | `null` | تاريخ ISO، أو `{ start, end }` في `RangeCalendar`. لا يُرسل نصف مدة أبدًا. |
| `calendar` / `defaultCalendar` / `onCalendarChange` | من النطاق | التقويم المعروض: `gregory` أو `islamic-umalqura`. |
| `calendars` | التقويم الحالي وحده | المسموح التبديل بينها. إن كانا اثنين ظهر زرّا التبديل. |
| `min`، `max`، `isDateUnavailable` | — | حدود داخلة في المدى، وأيام لا تُختار. |
| `rangeSpansUnavailable` | `false` | هل تمر المدة فوق يوم غير متاح؟ الافتراضي أن تتوقف قبله. |
| `dualDisplay` | `false` | رقم اليوم بالتقويم الآخر في كل خانة، وشهوره تحت العنوان. |
| `firstDayOfWeek`، `weekend`، `today` | من النطاق والمنطقة | `sat` … `fri`؛ و`today` تاريخ ISO. |
| `disabled`، `readOnly` | `false` | للقراءة: يتغير الشهر ولا تتغير القيمة. |
| `onPick` | — | عند كل اختيار مكتمل ولو لم تتغير القيمة. تُغلق به النافذة. |
| `labels` | عربي وإنجليزي | نصوص المكوّن. |

وكل خاصية DOM أخرى و`ref` تصل إلى الجذر.

## لوحة المفاتيح

| المفتاح | الفعل |
|---|---|
| السهم الأيسر والأيمن | اليوم التالي والسابق في RTL، والعكس في LTR |
| الأعلى والأسفل | الأسبوع السابق والتالي |
| Home وEnd | أول الأسبوع وآخره؛ ومع Ctrl أول الشهر وآخره |
| Page Up وPage Down | الشهر السابق والتالي في التقويم المعروض؛ ومع Shift السنة |
| Enter والمسافة | اختيار اليوم |
| Escape | التراجع عن بداية مدة لم تكتمل |

## الثوابت

- تبديل التقويم أو الأرقام أو اللغة لا يغيّر القيمة ولا يستدعي `onValueChange` (`CL-05`).
- شبكة الشهر الهجري من جدول أم القرى: 36 شهرًا متتاليًا قورنت يومًا بيوم مع ICU، ولا شهر فيه يوم 31 (`CL-03`).
- قيمة خارج الجدول (قبل 1300 هـ أو بعد 1600 هـ) يُقال عنها ذلك، ولا يُعرض لها تاريخ تقريبي (`CL-07`).
- زر «الشهر السابق» يعود في الزمن في الاتجاهين (`CL-12`).
- لا حالة تُعرف باللون وحده: اليوم الحالي تحته خط، وغير المتاح مشطوب، والاختيار ظاهر في وضع الألوان القسرية.

## حدود معروفة

- اختبارات وحدات في jsdom، ونظر في لقطات Chromium. لا قارئ شاشة ولا جهاز حقيقي.
- حقائق الأسبوع لمصر والسعودية فقط. في غيرهما يبدأ الأسبوع بالاثنين (ISO 8601) بلا عطلة معلَّمة، إلى أن تُمرَّر
  `firstDayOfWeek` و`weekend`. ومن ذلك النطاق الإنجليزي الافتراضي (`en-US`).
- الأيام غير المتاحة تتخطاها الأسهم، فلا يصل إليها قارئ الشاشة إلا في وضع التصفح.
- شهر واحد في كل مرة. لا أسابيع مرقّمة ولا أحداث.
- النصوص العربية لم يراجعها محرر لغوي.

</div>
