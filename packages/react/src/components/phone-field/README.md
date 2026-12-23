<div dir="rtl" lang="ar">

# حقل الهاتف — PhoneField

```tsx
import { PhoneField } from '@hayzo/react/components/phone-field'

<PhoneField label="رقم الهاتف" onValueChange={save} />
```

يقبل الأرقام بأي نظام، ويجمّعها أثناء الكتابة، ويسلّم `'+201012345678'` أو `null`. الدولة من سياق التجربة، واسمها ظاهر بجانب الرقم. الاختبار `PN-01` يشغّل هذا السطر.

مستوى الدليل: **اختبارات وحدات** (jsdom)، ونظرة على صفحة المختبر في إصدار واحد من Chromium بالعربية والإنجليزية، فاتحًا وداكنًا، بمقاسي المحاسبة واللمس. لم يُجرَّب بقارئ شاشة ولا بلوحة مفاتيح هاتف ولا في متصفح آخر.

## الخطّاف: لأي `<input>`

```tsx
const phone = usePhoneField({ region: 'SA', onValueChange: save })

<label {...phone.getLabelProps()}>الجوال</label>
<input {...phone.getInputProps()} />
{phone.errorMessage && <p {...phone.getErrorProps()}>{phone.errorMessage}</p>}
{phone.notice && <p {...phone.getNoticeProps()}>{phone.notice}</p>}
```

يعمل بلا `ExperienceScope` وبلا أي مكوّن من hayzo (`PN-19`). خارج السياق مرِّر `region`، أو `locale` فيه المنطقة مثل `ar-SA`؛ وبدونهما تُقرأ الأرقام المحلية على أنها مصرية ويظهر تحذير واحد في الطرفية.

## الخيارات

| الخاصية | الافتراضي | ما تفعله |
|---|---|---|
| `value` / `defaultValue` / `onValueChange(value, details)` | `null` | القيمة E.164 أو `null`. و`details` ناتج `parsePhone` كاملًا. |
| `onStatusChange(status, details)` | — | `empty` أو `valid` أو `invalid` أو `unsupported`. ثلاث منها قيمتها `null`، فهذا ما يفرّق بينها. |
| `region` | منطقة السياق | المنطقة التي يُقرأ فيها رقم بلا مفتاح دولة. |
| `regions`، `types` | الكل | ما يُقبل فقط، مثل `types={['mobile']}`. |
| `validateOn` | `'blur'` | متى تظهر الرسالة المدمجة: `blur` أو `change` أو `none`. |
| `name` | — | يرسل النموذج قيمة E.164 لا النص المعروض. |
| `description`، `error`، `invalid`، `required`، `disabled`، `readOnly` | الحالات المشتركة. `error` نصّك أنت، ويحل محل الرسالة المدمجة ويجعل الحقل غير صالح. |
| `labels` | عربي وإنجليزي | `required` و`region` و`regions`. |

`ref` يصل إلى عنصر `<input>`. و`className` و`style` و`id` و`data-*` تذهب إلى الجذر، وكل خاصية أخرى (`autoFocus`، `aria-*`، `onFocus`، …) إلى عنصر `<input>`.

## ثوابت

- ما كُتب لا يُصحَّح: تتحرك الفواصل فقط (U+00A0، لا مسافة عادية). والرقم الناقص يبقى كما هو بعد المغادرة.
- الخطأ يُحكم به عند المغادرة فقط: تعديل رقم صحيح أو البدء في حقل فارغ لا يُظهر خطأ أثناء الكتابة (`PN-23`، `PN-24`).
- المؤشر يبقى بعد الرقم نفسه. و Backspace أو Delete بجوار فاصل يحذفان الرقم الذي يليه، لا الفاصل وحده (`PN-05`).
- رقم من منطقة بلا خطة ترقيم «غير مدعوم»، لا «خطأ»: تظهر ملاحظة، ولا `aria-invalid` (`PN-07`).
- أثناء التركيب (composition) لا يُعاد كتابة النص (`PN-15`).
- النموذج الأصلي لا يُرسَل برقم ناقص: الرسالة نفسها في `setCustomValidity`، إلا مع `validateOn="none"`.

## حدود معروفة

- مصر والسعودية فقط، ولا قائمة لاختيار الدولة.
- قيمة خارجية تبقى `null` لا تمسح رقمًا ناقصًا لأنها لم تتغير؛ أعد ضبط النموذج أو غيّر `key`.
- إذا تغيّر `region` أُعيدت قراءة النص المكتوب، ووصلت القيمة الجديدة إلى `onValueChange` مرة واحدة إن تغيّرت (`WF-08`). أما الرقم المخزَّن فرقم بلده: تتغيّر كتابته على الشاشة ولا تتغيّر قيمته (`WF-09`).
- إعادة كتابة النص تنهي سجل التراجع الخاص بالمتصفح في هذا الحقل.
- الأدوات المشتركة بين حقول هذه العائلة في `src/internal/field-kit.tsx`، ولا تُصدَّر.

</div>
