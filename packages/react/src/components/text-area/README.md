<div dir="rtl" lang="ar">

# مربع النص — TextArea

```tsx
import { TextArea } from '@hayzo/react/components/text-area'

<TextArea label="ملاحظة للمندوب" maxLength={280} autoGrow />
```

الحد والعدّاد يعدّان الحروف كما يعدّها القارئ: «مُحَمَّد» أربعة أحرف لا ثمانية. والعدّاد يقول «بقيت ٣ أحرف» و«بقي ١١ حرفًا». الاختبارات `TA2-01` و`TA2-02` و`TA2-11` تشغّل هذه الخصائص.

مستوى الدليل: **اختبارات وحدات** (jsdom)، ونظرة على صفحة المختبر في إصدار واحد من Chromium بالعربية والإنجليزية، فاتحًا وداكنًا، بمقاسي المحاسبة واللمس. لم يُجرَّب بقارئ شاشة ولا بلوحة مفاتيح هاتف ولا في متصفح آخر.

## الخطّاف: لأي `<textarea>`

```tsx
const note = useTextArea({ maxLength: 280, autoGrow: true })

<label {...note.getLabelProps()}>ملاحظة</label>
<textarea {...note.getTextAreaProps()} />
<p {...note.getCounterProps()}>{note.counter}</p>
<p {...note.getAnnouncementProps()}>{note.announcement}</p>
```

يعمل بلا `ExperienceScope` (`TA2-15`). السطر الأخير منطقة حية لقارئ الشاشة، ويمكن إخفاؤها عن العين.

## الخيارات

| الخاصية | الافتراضي | ما تفعله |
|---|---|---|
| `value` / `defaultValue` / `onValueChange(value)` | `null` | النص كما كُتب. |
| `maxLength` | — | بالعناقيد الحرفية (grapheme clusters)، ولا يُمرَّر إلى المتصفح لأنه يعدّ وحدات UTF-16. |
| `counter` | يظهر مع `maxLength` | أظهره بلا حد، أو أخفه. |
| `autoGrow`، `rows`، `maxRows` | `false`، `3`، بلا حد | الارتفاع يتبع النص بين `rows` و`maxRows`. |
| `contentDirection` | `'auto'` | لكل فقرة اتجاه نصها. أو `inherit` أو `ltr`. |
| `validateOn` | `'blur'` | أو `none`. |
| `description`، `error`، `invalid`، `required`، `disabled`، `readOnly` | الحالات المشتركة. `error` نصّك أنت، ويحل محل الرسالة المدمجة ويجعل الحقل غير صالح. |
| `labels` | عربي وإنجليزي | `required` و`remaining(n, numerals)` و`used(n, numerals)`. |

`ref` يصل إلى عنصر `<textarea>`. و`className` و`style` و`id` و`data-*` تذهب إلى الجذر، وكل خاصية أخرى (`autoFocus`، `aria-*`، `onFocus`، …) إلى عنصر `<textarea>`.

## ثوابت

- عند الحد يُقصَّر ما أُدخل، لا ما كان مكتوبًا، ولا يُقطع حرف عن تشكيله، ويُعلَن ذلك (`TA2-05`).
- الحذف ممكن دائمًا، وكذلك إضافة حركة إلى آخر حرف عند الحد.
- نص مخزَّن أطول من الحد يبقى كما هو ويُقال كم زاد، ولا يُسمح له إلا بأن يقصر (`TA2-07`).
- المنطقة الحية تتكلم عند 20 و5 و0 حرفًا متبقيًا، لا مع كل حرف.

## حدود معروفة

- «لا» حرفان، والرمز التعبيري المركّب حرف واحد. وحدّ قاعدة البيانات بالبايت أو بوحدات UTF-16 يُفحص منفصلًا.
- تقصير المُدخل ينهي سجل التراجع الخاص بالمتصفح في هذا الحقل.
- صياغة العدّاد لم يراجعها مدقق لغوي.

</div>
