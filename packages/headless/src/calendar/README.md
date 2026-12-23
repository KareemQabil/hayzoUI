<div dir="rtl" lang="ar">

# التقويم — `@hayzo/headless/calendar` (CAL)

```ts
import { monthGrid } from '@hayzo/headless/calendar'

monthGrid({ year: 2026, month: 11 }).weeks
// rows of 7 cells: { iso: '2026-11-01', year: 2026, month: 11, day: 1, inMonth: true, weekday: 'sun' }
```

نداء واحد يعطي أسابيع الشهر. ومنتقي التاريخ ثلاثة أسطر أخرى:

```ts
const config = { today: '2026-12-23' }                                  // the clock is injected
let state = createCalendarState(config)
state = calendarReducer(state, calendarKeyAction({ key: 'ArrowLeft' }, { dir: 'rtl' })!, config) // RTL: next day
state = calendarReducer(state, { type: 'select' }, config)              // state.value === '2026-12-24'
calendarView(state, config).weeks                                       // cells with selected / focused / disabled …
```

الاختباران `CAL-01` و`CAL-02` يشغّلان هذين المقطعين كما هما.

## الغرض

محرك شبكة التقويم الذي يقوم عليه التقويم ومنتقي التاريخ ومنتقي المدى: تخطيط الشهر، وحركة التركيز، والاختيار
المفرد واختيار المدى، والحدّان الأدنى والأعلى، والأيام غير المتاحة، وخريطة المفاتيح. لا يرسم شيئًا ولا يحمل أي
نوع من أنواع DOM.

القيمة دائمًا سلسلة ISO قياسية `YYYY-MM-DD` من `@hayzo/arabic/date`. والتقويم (`gregory` أو `islamic-umalqura`)
**عرضٌ** فقط: يحدد أي الأيام تجتمع في شبكة واحدة وما معنى «الشهر التالي»، ولا يمسّ القيمة. والمحرك نفسه يخدم
العرضين.

## مستوى الدليل: اختبارات وحدات فقط

49 اختبارًا (`CAL-01` … `CAL-49`) تعمل في Node. لا متصفح، ولا قارئ شاشة، ولا أحداث لوحة مفاتيح حقيقية، ولا شبكة
مرسومة. خريطة المفاتيح مفحوصة مقابل وحدة لوحة المفاتيح في المستودع، لا مقابل المتصفحات ولا تخطيطات لوحة
المفاتيح العربية. وإدارة التركيز وخصائص ARIA والإعلانات الصوتية من شأن طبقة React، ولا ندّعي هنا شيئًا منها.

## الواجهة العامة

### الشبكة

```ts
monthGrid(options: {
  year?: number; month?: number        // the month, in `calendar` …
  date?: string                        // … or: the month that holds this date
  calendar?: CalendarId                // default 'gregory'
  firstDayOfWeek?: Weekday             // default 'sat'
  fixedWeeks?: boolean                 // always six rows; default false (4–6 rows)
}): MonthGrid

interface MonthGrid { calendar; year; month; firstDayOfWeek; weekdays: Weekday[]; weeks: CalendarCell[][]; first: IsoDate; last: IsoDate; days: number }
interface CalendarCell { iso: IsoDate; year: number; month: number; day: number; inMonth: boolean; weekday: Weekday }

calendarViewRange(calendar): { firstMonth, lastMonth, min, max }   // frozen: shared by every caller
```

العمود 0 هو أول أيام الأسبوع، أي بداية السطر: العمود الأيمن في الواجهة من اليمين إلى اليسار. والحقول `year`
و`month` و`day` في الخلية بتقويم الشبكة؛ أما `iso` فميلادي دائمًا.

القيمة الافتراضية لـ`firstDayOfWeek` هي `sat` (مصر). والسعودية تبدأ أسبوعها بـ`sun`. هذه حقيقة تخص المنطقة: خذها
من `weekInfo(region).firstDay` في `@hayzo/arabic/date` ولا تكتبها ثابتة في الكود.

### الحالة

```ts
interface CalendarConfig {
  today: string                                  // required: the engine never reads a clock
  mode?: 'single' | 'range'                      // default 'single'
  calendar?: CalendarId                          // default 'gregory'; may change between calls
  firstDayOfWeek?: Weekday                       // default 'sat'
  min?: string | null; max?: string | null       // inclusive
  isDateUnavailable?: (iso: IsoDate) => boolean  // pure and cheap
  rangeSpansUnavailable?: boolean                // default false
  weekend?: readonly Weekday[]                   // reported by cell state only
}

interface CalendarState {
  calendar: CalendarId
  focused: IsoDate                               // roving focus; always selectable and inside the visible month
  visible: { year: number; month: number }       // in `calendar`
  value: IsoDate | null                          // single mode
  range: { start: IsoDate; end: IsoDate } | null // range mode, committed, start ≤ end
  anchor: IsoDate | null                         // range mode, first end picked
  hovered: IsoDate | null                        // range mode, pointer preview
}

createCalendarState(config, init?: { value?, range?, focused? }): CalendarState
calendarReducer(state, action, config): CalendarState
```

الأفعال (actions): `move` (حركة من `CalendarMove`)، و`focus` (بالمؤشر)، و`select` (التاريخ المركَّز عليه أو
`date`)، و`hover`، و`page` (`months: ±n`، زرّا السابق والتالي)، و`show` (`year` و`month`، لمنتقيَي الشهر
والسنة)، و`setValue` و`setRange` (مزامنة القيمة المتحكَّم بها)، و`cancelRange`، و`clear`.

الحركات: `prevDay`، `nextDay`، `prevWeek`، `nextWeek`، `prevMonth`، `nextMonth`، `prevYear`، `nextYear`،
`weekStart`، `weekEnd`، `monthStart`، `monthEnd`.

### أدوات الرسم

```ts
calendarView(state, config, { fixedWeeks? })      // the visible month; every cell with its fields and its state
calendarGrid(state, config, { fixedWeeks? })      // the visible month without cell state
calendarCellState(state, config, iso)             // the state of one cell
calendarPreviewRange(state, config)               // { start, end, pending } to paint, or null
```

حالة الخلية: `focused`، `today`، `selected`، `inRange`، `rangeStart`، `rangeEnd`، `pending`، `disabled` (خارج
الحدّين أو خارج ما يعرضه التقويم)، `unavailable`، `selectable`، `weekend`.

### لوحة المفاتيح

```ts
calendarKeyAction(key: KeyInput, { dir }): CalendarAction | null
```

| المفتاح | الفعل |
| --- | --- |
| `ArrowLeft` / `ArrowRight` | اليوم السابق / التالي في LTR؛ و**ينعكسان في RTL** (`ArrowLeft` = اليوم التالي) |
| `ArrowUp` / `ArrowDown` | اليوم نفسه من الأسبوع السابق / التالي (لا ينعكسان أبدًا) |
| `PageUp` / `PageDown` | الشهر السابق / التالي بتقويم العرض |
| `Shift` + `PageUp` / `PageDown` | السنة السابقة / التالية |
| `Home` / `End` | أول / آخر يوم في الأسبوع (بحسب `firstDayOfWeek`) |
| `Ctrl` أو `Meta` + `Home` / `End` | أول / آخر يوم في الشهر |
| `Enter` / `Space` | اختيار التاريخ المركَّز عليه |
| `Alt` مع أي مفتاح، `Ctrl` أو `Meta` مع سهم أو مفتاح صفحة، `Escape`، `Tab`، الحروف | `null`: ليس لنا، فاترك الحدث كما هو |

الحركات تُقرأ من `gridKeyAction` في `@hayzo/headless/keyboard` على شبكة اختبارية، فالانعكاس وسياسة مفاتيح التعديل
هما ما تقرره تلك الوحدة، لا نسخة ثانية منهما. و`Escape` يخص ما يحتوي التقويم، وله أن يرسل
`{ type: 'cancelRange' }`.

## أين تستقر الحركة

1. الهدف الحسابي. الشهور والسنوات تُعدّ بتقويم العرض، والشهر الأقصر يقصّ اليوم (31 يناير ← 28 فبراير؛ 30 محرم
   ← 29 صفر).
2. ثم يُحصر الهدف داخل `[min, max]` وداخل ما يستطيع التقويم عرضه (`calendarViewRange`).
3. فإن كان ذلك اليوم غير متاح:
   - الحركات التي تطلب شهرًا (`prevMonth`، `nextMonth`، `prevYear`، `nextYear`، و`page`، و`show`) تأخذ أولًا
     **أقرب يوم متاح داخل الشهر المطلوب نفسه**: في اتجاه السير ثم رجوعًا، دون أن تبلغ نقطة البداية. فمن طلب
     شهرًا رآه: `PageDown` من 29 يناير 2026 يستقر على 26 فبراير (28 فبراير سبت مغلق) ولا يقفز إلى مارس. ولا تغادر
     الشهر إلا إذا كان كله غير متاح (`CAL-47`، `CAL-48`)؛
   - ثم هي وحركات اليوم والأسبوع تواصل **في اتجاه السير** إلى أول يوم متاح (تنظر 400 يوم على الأكثر)؛
     فإن لم تجد عادت نحو نقطة البداية؛
   - وحركات الأطراف (`weekStart`، `weekEnd`، `monthStart`، `monthEnd`) تعود نحو نقطة البداية فقط، فلا تخرج من
     أسبوعها أو شهرها.
4. وإن لم يوجد يوم متاح بقي التركيز في مكانه وأعاد المختزل (reducer) كائن الحالة نفسه.

و`focus` و`select` على تاريخ خارج الحدّين أو غير متاح أو ليس تاريخًا أصلًا لا أثر لهما.

## الاختيار

- **مفرد**: `select` يضبط `value`.
- **مدى**: أول `select` يضبط `anchor`؛ ويبقى المدى المثبَّت `range` كما كان حتى `select` الثاني، الذي يثبّت
  `{ start, end }` مرتَّبين ويمسح `anchor` و`hovered`. وما دام المدى معلّقًا فارسم `calendarPreviewRange`: من
  المرتكز إلى التاريخ الذي تحت المؤشر، أو إلى التاريخ المركَّز عليه إن لم يكن المؤشر فوق الشبكة.
- ما لم يُضبط `rangeSpansUnavailable`، يقف المدى قبل أول يوم غير متاح بعد المرتكز في أي من الاتجاهين. وينتقل
  التركيز إلى حيث انتهى المدى فعلًا.

## الثوابت

1. `value` و`range` و`anchor` و`hovered` و`focused` تواريخ ISO قياسية. وتبديل تقويم العرض يغيّر `calendar`
   و`visible` ولا يغيّر تاريخًا.
2. `focused` داخل `[min, max]`، وداخل مدى عرض التقويم، ومتاح (متى وُجد يوم متاح في المتناول)، وداخل الشهر
   المعروض.
3. حركات اليوم والأسبوع والأطراف والاختيارات تعطي تواريخ ISO نفسها في العرضين (`CAL-20`). أما حركات الشهر
   والسنة فتختلف بحكم تعريفها: تتبع تقويم العرض.
4. المختزل نقي، لا يعدّل مُدخله أبدًا (مختبَر على حالة وإعداد مجمَّدين)، ويعيد الكائن نفسه إذا لم يتغير شيء.
5. RTL يعكس `ArrowLeft` و`ArrowRight` فقط.
6. المدى المثبَّت بـ`select` لا يحوي يومًا غير متاح ما لم يُضبط `rangeSpansUnavailable`.
7. لا ساعة ولا DOM ولا مؤقتات؛ والاستيراد من `@hayzo/arabic/date` و`../keyboard` فقط (`CAL-39`).

## حدود معروفة

- شهر معروض واحد. منتقي المدى ذو الشهرين عليه أن يرسم الشبكة الثانية بنفسه (`monthGrid` للشهر التالي)؛ ولا توجد
  حالة تصفّح لعدة شهور.
- **مدى العرض.** يُحجب شهر واحد عند كل طرف من التقويم لتبقى كل خلية قابلة للتعبير به: الميلادي من 0001-02 إلى
  9999-11؛ وأم القرى من صفر 1300 إلى ذي القعدة 1600 (1882-12-12 … 2174-10-26). في العرض الهجري لا يغادر التركيز
  هذه النافذة؛ والقيمة المخزَّنة خارجها تبقى كما هي لكنها لا تظهر في الشبكة الهجرية.
- الأيام غير المتاحة يتخطاها التركيز، لا أنها تُمنع من الاختيار فقط. والتصميم الذي يريدها قابلة للتركيز (ليُقرأ
  سبب عدم إتاحتها) يحتاج خيارًا غير موجود بعد.
- البحث عن يوم متاح يتوقف بعد 400 يوم؛ وفحص المدى يسير 36,600 يوم على الأكثر. و`isDateUnavailable` تُستدعى مرة
  لكل خلية في كل `calendarView`، ومرة لكل يوم من المدى المعلّق.
- `setValue` و`setRange` يقبلان أي تاريخ صحيح، ولو كان خارج الحدّين أو غير متاح: قيمة التطبيق هي حقيقته. وإنما
  ينتقل التركيز وحده إلى يوم قابل للاختيار.
- لا اختيار متعدد (غير متصل)، ولا نمط لاختيار أسبوع أو شهر، ولا حدّ أدنى أو أعلى لطول المدى.
- لا أرقام للأسابيع. ولا عناوين ولا إعلانات: العناوين مثل «نوفمبر 2026» تأتي من `monthNames` و`formatDate` في
  `@hayzo/arabic/date`.
- الإعداد الخاطئ (`today` ليس تاريخًا، `min` بعد `max`، نافذة خارج الجدول الهجري) يرمي `DateError`.
- لا يوجد في `packages/react` مكوّن تقويم ولا خطّاف (hook) فوق هذا المحرك بعد.

## التعقيد والميزانية

`monthGrid` كلفتها بعدد الخلايا (28–42). ونداء المختزل ثابت الكلفة، ويُضاف إليه، إن كان الهدف غير متاح، 400
استدعاء للدالة على الأكثر في كل اتجاه؛ وتثبيت المدى كلفته بطول المدى. والمقيس هنا (Node 22، تشغيل Vitest واحد):
20,000 حركة و3,000 نداء `calendarView` في نحو 0.2 ثانية؛ والاختبار يشترط أقل من 5 ثوانٍ. هذا قياس في Node، لا
ادعاء عن المتصفحات.

## الاختبارات

```
pnpm exec vitest run packages/headless/src/calendar
pnpm exec tsc -p packages/headless/tsconfig.json --noEmit 2>&1 | grep -E "src/calendar/"   # prints nothing
```

`calendar.test.ts` من `CAL-01` إلى `CAL-49`: مقاطع هذا الملف؛ وتخطيطات محددة (نوفمبر 2026، رمضان 1447، حدّ السنة
الهجرية، شهر بأربعة صفوف وآخر بستة، طرفا كل تقويم)؛ وجدول المفاتيح في LTR وقانون الانعكاس في RTL على 14 مفتاحًا
× 6 مجموعات من مفاتيح التعديل؛ والحركة عبر الشهور والسنوات في العرضين؛ والحدّان وأطراف الجدول والأيام غير
المتاحة؛ والاختيار المفرد واختيار المدى، ومنه مدى عبر شهرين وعبر سنة ميلادية وعبر سنة هجرية؛ والمزامنة
المتحكَّم بها؛ وتبديل العرض؛ وحالة الخلية؛ وأربعة اختبارات خصائص ببذرة ثابتة (mulberry32، والبذور في العناوين:
800 شبكة، و600 مسير في العرضين معًا، و10,000 فعل عشوائي على حالة مجمَّدة، و1,500 حركة مقابل نموذج `Date` بتوقيت
UTC)؛ وفحص نقاء؛ وميزانية واحدة.

الاختبارات `CAL-41` … `CAL-49` أضافتها مراجعة مستقلة للوحدة: تجميد جواب `calendarViewRange`؛ والحركات والأفعال
المجهولة ومنها الأسماء الموروثة؛ واتفاق `calendarCellState` و`calendarView` بعد تغيّر الإعداد تحت الحالة؛ وتناظر
RTL و LTR على 600 مسير بالمفاتيح (بذرة 1300)؛ وأطراف كل عرض ونافذة اليوم الواحد والمقادير غير المعقولة؛ وتكرار
الأفعال (600 حالة، بذرة 77)؛ وبقاء حركات الشهر داخل الشهر المطلوب (حالات محددة و800 حركة ببذرة 2026)؛ واليوم
المركَّز عليه إذا صار غير متاح. وشُغّلت معها 13 طفرة يدوية في فروع المصدر، وأسقطها كلها اختبار واحد على الأقل.

</div>
