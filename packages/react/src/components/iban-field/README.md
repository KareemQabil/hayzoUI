<div dir="rtl" lang="ar">

# حقل الآيبان — IbanField

```tsx
import { IbanField } from '@hayzo/react/components/iban-field'

<IbanField label="الآيبان" onValueChange={save} />
```

مجموعات من أربعة، وحروف كبيرة، وأرقام بأي نظام. القيمة بالصيغة الإلكترونية (`'SA0380000000608010167519'`) أو `null`. الاختبار `IB-01` يشغّل هذا السطر.

**«صحيح» تعني سليم البناء فقط**: الدولة والطول والمحارف ورقما التحقق. لا يقول الحقل أبدًا إن الحساب موجود أو لمن هو.

مستوى الدليل: **اختبارات وحدات** (jsdom)، ونظرة على صفحة المختبر في إصدار واحد من Chromium بالعربية والإنجليزية، فاتحًا وداكنًا، بمقاسي المحاسبة واللمس. لم يُجرَّب بقارئ شاشة ولا بلوحة مفاتيح هاتف ولا في متصفح آخر.

## الخطّاف: لأي `<input>`

```tsx
const iban = useIbanField({ onValueChange: save })

<label {...iban.getLabelProps()}>الآيبان</label>
<input {...iban.getInputProps()} />
{iban.errorMessage && <p {...iban.getErrorProps()}>{iban.errorMessage}</p>}
```

يعمل بلا `ExperienceScope` (`IB-10`)، ويقبل حينها `locale` و`numerals`.

## الخيارات

| الخاصية | الافتراضي | ما تفعله |
|---|---|---|
| `value` / `defaultValue` / `onValueChange(value, details)` | `null` | و`details` ناتج `validateIban`، وفيه `bankCode` حيث هو معروف. |
| `onStatusChange(status, details)` | — | `empty` أو `valid` أو `invalid` أو `unsupported`. |
| `validateOn` | `'blur'` | `blur` أو `change` أو `none`. |
| `name` | — | يرسل النموذج الصيغة الإلكترونية بلا مسافات. |
| `description`، `error`، `invalid`، `required`، `disabled`، `readOnly` | الحالات المشتركة. `error` نصّك أنت، ويحل محل الرسالة المدمجة ويجعل الحقل غير صالح. |
| `labels` | عربي وإنجليزي | `required`. |

`ref` يصل إلى عنصر `<input>`. و`className` و`style` و`id` و`data-*` تذهب إلى الجذر، وكل خاصية أخرى (`autoFocus`، `aria-*`، `onFocus`، …) إلى عنصر `<input>`.

## ثوابت

- الحقل من اليسار إلى اليمين دائمًا، ويُعرض بحروف وأرقام لاتينية مهما كانت أرقام السياق. والأعداد في الرسائل تتبع السياق.
- المسافات وعلامات الاتجاه الملصوقة لا تدخل القيمة.
- دولة ليست في الجدول «غير مدعومة»، لا «خطأ» (`IB-06`).

## حدود معروفة

- لا أسماء بنوك ولا BIC.
- قيمة خارجية تبقى `null` لا تمسح آيبانًا ناقصًا؛ أعد ضبط النموذج أو غيّر `key`.
- إعادة كتابة النص تنهي سجل التراجع الخاص بالمتصفح في هذا الحقل.

</div>
