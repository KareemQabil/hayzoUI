<div dir="rtl" lang="ar">

# حقل التاريخ — DateField

```tsx
import { DateField } from '@hayzo/react/components/date-field'

<DateField label="تاريخ الميلاد" onValueChange={(date) => save(date)} />
```

ثلاث خانات بترتيب اللغة (يوم، شهر، سنة بالعربية)، تقبل `٢٣` و`23` و`۲۳` ولو اختلطت، وتنتقل وحدها، وتشرح ما ليس
تاريخًا. `date` تاريخ ميلادي بصيغة ISO أو `null`. الاختبار `DF-01` يشغّل هذا المقطع.

```tsx
<DateField label="تاريخ الإصدار" calendar="islamic-umalqura" />                      // يُكتب بالهجري ويُخزَّن ميلاديًّا
<DateField label="تاريخ الميلاد" calendars={['gregory', 'islamic-umalqura']} dualDisplay />
<DateField label="التسليم" min="2026-12-20" name="delivery" required />
```

## من دون مكوّناتنا: shadcn وMUI وAnt Design

كل السلوك في `useDateField`، وخصائصه توضع على أي `<input>`. لا يحتاج `ExperienceScope` (الافتراضي عندها `ar-EG`
وأرقام لاتينية وتقويم ميلادي). الاختبار `DF-24` يشغّله على ثلاث خانات عادية.

```tsx
const date = useDateField({ onValueChange: save })

<label {...date.getLabelProps()}>تاريخ الميلاد</label>
<div {...date.getGroupProps()}>
  {date.segments.map((s) => <Input key={s.segment} {...date.getInputProps(s.segment)} />)}
</div>
{date.issue && <p {...date.getErrorProps()} role="alert">{date.issue.message}</p>}
```

ومعه `getDescriptionProps` (مع `hasDescription: true`)، و`getHiddenInputProps(name)`، و`dualDate`، و`setCalendar`، و`focus()`.

## الخصائص

| الخاصية | الافتراضي | المعنى |
|---|---|---|
| `label` | مطلوبة | اسم الحقل الظاهر. |
| `value` / `defaultValue` / `onValueChange(value, { source, calendar, issue })` | `null` | تاريخ ISO أو `null`. |
| `calendar` / `defaultCalendar` / `onCalendarChange` | من النطاق | التقويم الذي تُكتب به الخانات. |
| `calendars` | — | إن كانا اثنين صار اسم التقويم في الحقل زرًّا للتبديل. |
| `min`، `max`، `isDateUnavailable` | — | تاريخ خارجها يُسلَّم للتطبيق ومعه السبب. |
| `dualDisplay` | `false` | سطر تحت الحقل بالتقويمين: «٧ رجب ١٤٤٨ هـ — ١٦ ديسمبر ٢٠٢٦ م». |
| `error`، `invalid`، `description` | — | رسالة التطبيق تحل محل رسالة الحقل. |
| `required`، `disabled`، `readOnly` | `false` | |
| `name` | — | يرسل تاريخ ISO مع النموذج. |
| `suffix` | — | محتوى في آخر الحقل، كزر التقويم. |
| `labels` | عربي وإنجليزي | نصوص الحقل. |

`className` و`style` و`id` و`data-*` والمعالجات تصل إلى الجذر، و`aria-*` إلى المجموعة، وما عداها (`autoFocus`،
`form` …) إلى الخانات. و`ref` هي أول خانة. و`autoComplete="bday"` يتوزع على الخانات الثلاث.

## لوحة المفاتيح واللصق

- الأسهم الأفقية بين الخانات بحسب اتجاه القراءة. والرأسية تزيد وتنقص، وتلتف داخل طول الشهر الحقيقي.
- Page Up وPage Down: سبعة أيام، أو ثلاثة أشهر، أو عشر سنوات. وHome وEnd: أصغر قيمة وأكبرها.
- الشرطة المائلة أو النقطة أو المسافة تُنهي الخانة. وBackspace في خانة فارغة يعود إلى ما قبلها.
- الحرف الشارد لا يمسح الخانة ولا يغيّر القيمة (`DF-28`)، ورقم أطول من خانته يُقال عنه ذلك ولا يُقصّ (`DF-32`).
- لصق تاريخ كامل يملأ الخانات: `٢٣/١٢/٢٠٢٦`، أو `2026-12-23`، أو نص منسوخ من الشاشة بمحارفه الخفية، أو
  `01/09/1447 هـ` ولو كان الحقل ميلاديًّا.

## الثوابت

- **لا شيء يُصحَّح.** 31 في شهر من 30 يبقى 31، والقيمة `null`، والرسالة تقول ما آخر يوم في الشهر (`DF-07`، `DF-15`).
- **القرن لا يُخمَّن.** سنة برقمين تُسأل عن رقميها الباقيين (`DF-09`).
- **التقويم لا يُخمَّن.** سنة مثل 1447 في حقل ميلادي تظهر معها كلمة سؤال وجوابان، كلٌّ منهما زر عليه تاريخه: هجري أم ميلادي. والقيمة `null` حتى
  يُجاب، والجواب يصل بـ `source: 'answer'` (`WF-10`). وفي الخطاف: `question.text` و`question.answers` و`question.answer(calendar)`.
- **لا تاريخ هجري تقريبي.** ما هو خارج 1300–1600 هـ يُرفض مع ذكر المدى؛ والقيمة المخزَّنة خارجه تبقى كما هي ويُقال
  إنها لا تُعرض هنا (`DF-11`).
- التطبيق لا يسمع بالسنة 2 ولا 20 في الطريق إلى 2026 (`DF-05`).
- تبديل التقويم يعيد كتابة الخانات للتاريخ نفسه ولا يغيّر القيمة (`DF-21`).

`issue.code` واحد من: `date-incomplete`، `date-short-year`، `date-invalid-month`، `date-invalid-day`،
`date-day-out-of-month`، `date-out-of-range`، `date-not-in-calendar`، `invalid-date`، `date-before-min`،
`date-after-max`، `date-unavailable`، `date-year-looks-hijri`.

## حدود معروفة

- اختبارات وحدات في jsdom، وكتابة بلوحة المفاتيح ولقطات في Chromium. لا قارئ شاشة ولا لوحة لمس حقيقية.
- لا تُكتب أسماء الشهور ولا تُلصق («٣ أبريل ٢٠٢٦»).
- انتقال القيمة من `null` إلى `null` لا يمسح خانات ناقصة؛ غيّر `key`. وزر إعادة ضبط النموذج لا يصل إلى حقل غير متحكَّم فيه.
- تبديل التقويم وفي الخانات تاريخ ناقص يمسحها، لأن أرقامها بلا معنى في التقويم الآخر.
- الرسائل العربية لم يراجعها محرر لغوي.

</div>
