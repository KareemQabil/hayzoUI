<div dir="rtl" lang="ar">

# حقل البحث — SearchField

```tsx
import { SearchField } from '@hayzo/react/components/search-field'

<SearchField label="بحث في الأصناف" onSearch={run} resultCount={rows.length} />
```

زر مسح، ومفتاح Escape، وبحث ينتظر توقف الكتابة، وعدد نتائج يُنطق بعربية صحيحة: «لا نتائج»، «نتيجتان»، «٣ نتائج». الاختبار `SF-01` يشغّل الحقل بلا أي إعداد.

مستوى الدليل: **اختبارات وحدات** (jsdom)، ونظرة على صفحة المختبر في إصدار واحد من Chromium بالعربية والإنجليزية، فاتحًا وداكنًا، بمقاسي المحاسبة واللمس. لم يُجرَّب بقارئ شاشة ولا بلوحة مفاتيح هاتف ولا في متصفح آخر.

المطابقة نفسها ليست هنا. النص يُسلَّم كما كُتب، والمطابقة المتسامحة مع الهمزة والتشكيل والأرقام في `@hayzo/arabic/search`:

```tsx
import { matchTokens } from '@hayzo/arabic'
const rows = items.filter((item) => matchTokens(query ?? '', item.name).match)
```

## الخطّاف: لأي `<input>`

```tsx
const search = useSearchField({ onSearch: run, resultCount: rows.length })

<label {...search.getLabelProps()}>بحث</label>
<input {...search.getInputProps()} />
{search.canClear && <button {...search.getClearButtonProps()}>×</button>}
<p {...search.getStatusProps()}>{search.status}</p>
```

يعمل بلا `ExperienceScope` (`SF-12`). أبقِ عنصر الحالة موجودًا ولو كان نصه فارغًا، فالمنطقة الحية يجب أن توجد قبل أن تتغير.

## الخيارات

| الخاصية | الافتراضي | ما تفعله |
|---|---|---|
| `value` / `defaultValue` / `onValueChange(value, { reason })` | `null` | النص كما كُتب. `reason`: ‏`input` أو `clear` أو `escape` أو `reset`. |
| `onSearch(query, { reason })` | — | بعد توقف الكتابة، وفورًا مع Enter والمسح و Escape. لا يتكرر للنص نفسه إلا مع Enter. |
| `searchDelay` | `300` | بالملّي ثانية. |
| `scheduler` | مؤقتات المتصفح | `setTimeout` و`clearTimeout` من عندك، للاختبار مثلًا. |
| `resultCount` | — | العدد، أو `null` ما دام غير معروف. |
| `loading` | `false` | يُنطق «جارٍ البحث» بدل العدد. |
| `hideLabel` | `false` | يخفي العنوان عن العين ويُبقيه لقارئ الشاشة. |
| `description`، `error`، `invalid`، `required`، `disabled`، `readOnly` | الحالات المشتركة. `error` نصّك أنت، ويحل محل الرسالة المدمجة ويجعل الحقل غير صالح. |
| `labels` | عربي وإنجليزي | `clear` و`searching` و`results(count, numerals)` و`required`. |

`ref` يصل إلى عنصر `<input>`. و`className` و`style` و`id` و`data-*` تذهب إلى الجذر، وكل خاصية أخرى (`autoFocus`، `aria-*`، `onFocus`، …) إلى عنصر `<input>`.

## ثوابت

- Escape يمسح النص ولا يغلق الحوار المحيط؛ وإذا كان الحقل فارغًا تركه للحوار (`SF-05`).
- الاتجاه يتبع الواجهة حتى يُكتب حرف، ثم يتبع النص. والأرقام وحدها لا تقلب الحقل.
- نص الحالة ثابت أثناء الكتابة ويتغير عند توقفها، فلا يُنطق عدد مع كل حرف (`SF-18`).
- إذا غيّرت `value` من الخارج فالبحث المنتظر يأخذ النص الجديد، والنص القديم يمكن البحث عنه مرة أخرى (`SF-15`، `SF-16`).
- إلغاء المكوّن يلغي البحث المنتظر.

## حدود معروفة

- عدد النتائج لقارئ الشاشة فقط. لإظهاره للجميع خذ `status` من الخطّاف.
- لا قائمة اقتراحات؛ هذه وظيفة Combobox.
- صياغة الحالة لم يراجعها مدقق لغوي.

</div>
