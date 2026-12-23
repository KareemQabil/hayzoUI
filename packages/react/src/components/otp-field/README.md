<div dir="rtl" lang="ar">

# حقل رمز التحقق — OtpField

```tsx
import { OtpField } from '@hayzo/react/components/otp-field'

<OtpField label="رمز التحقق" onComplete={verify} />
```

ست خانات من اليسار إلى اليمين في كل واجهة، تقبل الأرقام بأي نظام وتسلّم `'482913'`. الاختبار `OT-01` يشغّل هذا السطر.

مستوى الدليل: **اختبارات وحدات** (jsdom)، ونظرة على صفحة المختبر في إصدار واحد من Chromium بالعربية والإنجليزية، فاتحًا وداكنًا، بمقاسي المحاسبة واللمس. لم يُجرَّب بقارئ شاشة ولا بلوحة مفاتيح هاتف ولا في متصفح آخر.

## الخطّاف: لأي `<input>`

```tsx
const otp = useOtpField({ onComplete: verify })

<label {...otp.getLabelProps()}>رمز التحقق</label>
<div {...otp.getGroupProps()}>
  {otp.cells.map((cell) => <input key={cell.index} {...otp.getInputProps(cell.index)} />)}
</div>
<p {...otp.getRejectionProps()}>{otp.rejection}</p>
```

يعمل بلا `ExperienceScope` (`OT-14`). و`otp.clear()` يفرغ الخانات ويعيد التركيز إلى الأولى، بعد رمز خاطئ مثلًا.

## الخيارات

| الخاصية | الافتراضي | ما تفعله |
|---|---|---|
| `length` | `6` | عدد الخانات. |
| `type` | `'numeric'` | أو `'alphanumeric'`: حروف إنجليزية وأرقام. |
| `paste` | `'strict'` | أو `'extract'`: يقرأ الرمز من رسالة كاملة إذا كان فيها رمز واحد فقط. |
| `value` / `defaultValue` / `onValueChange(value)` | `null` | الرمز كاملًا بأرقام ASCII، و`null` ما دامت خانة فارغة. |
| `onComplete(code)` | — | امتلأت الخانات كلها. |
| `validateOn` | `'blur'` | عند مغادرة المجموعة كلها، أو `none`. |
| `name` | — | يرسل النموذج الرمز. |
| `description`، `error`، `invalid`، `required`، `disabled`، `readOnly` | الحالات المشتركة. `error` نصّك أنت، ويحل محل الرسالة المدمجة ويجعل الحقل غير صالح. |
| `labels` | عربي وإنجليزي | `required`. |

`ref` و`autoFocus` للخانة الأولى. و`className` و`style` و`id` و`data-*` للجذر، وما عداها لمجموعة الخانات.

## ثوابت

- الأسهم تتبع العين: السهم الأيمن إلى الخانة اليمنى في كل واجهة (`OT-03`).
- المجموعة محطة Tab واحدة، والتركيز لا يتجاوز أول خانة فارغة (`OT-04`).
- المرفوض لا يغيّر شيئًا ويُقال سببه (`OT-09`).
- الذهاب إلى نافذة أخرى لقراءة الرمز ليس مغادرة للحقل، فلا يظهر خطأ عند العودة (`OT-18`، بمحاكاة الحدث).
- الخانة الأولى وحدها تحمل `autocomplete="one-time-code"`.

## حدود معروفة

- التعبئة من الرسائل مختبَرة بمحاكاة الحدث فقط، لا على هاتف.
- بعض لوحات Android لا ترسل شيئًا عند Backspace في خانة فارغة، فلا يرجع المؤشر هناك.
- قيمة برمجية ليست رمزًا ترمي `OtpUsageError`، كما في المحرك.
- لا إخفاء للخانات، ولا WebOTP.

</div>
