<div dir="rtl" lang="ar">

# @hayzo/headless/numeric-input

```ts
import { createNumericInput } from '@hayzo/headless/numeric-input'

const field = createNumericInput()            // a decimal field, zero configuration
let state = field.focus(field.initial()).state
let caret = 0
;({ state, caret } = field.insert(state, '١٢٥٠٫٥', caret))   // typed in Arabic-Indic digits
state.text    // '١٢٥٠٫٥'  — the draft, exactly as typed
state.value   // '1250.5'  — the exact value; null when empty (empty is not zero)
;({ state } = field.blur(state))
state.text    // '1,250.5' — formatted on blur; the value did not change
```

الاختبار `NI-01` يشغّل هذا المقطع كما هو مكتوب.

**مستوى الدليل: اختبارات وحدات فقط** (Vitest على Node 22، بلا DOM). الربط بين أحداث `beforeinput` الحقيقية
ومحررات الإدخال (IME) ولوحات مفاتيح الهواتف والمتصفحات وبين هذه المخفِّضات **لم يُجرَّب** في أي متصفح ولا على أي
جهاز. الوحدة مكتوبة لهذا الإصدار، وليست استعادة لكود سابق.

## الغرض

المحرك الواحد وراء كل حقل رقمي: الرقم، والمال، والنسبة، والكمية، وسلاسل الأرقام مثل رمز التحقق. لا يعتمد على
إطار عمل: تدخله حالة وتخرج منه حالة وموضع المؤشر. وخطّاف React (أو أي ربط آخر) يملك عنصر `<input>`، ويمرّر
الأحداث إلى المخفِّضات، ثم يكتب `state.text` وموضع المؤشر المُعاد.

ما يقرره المحرك حتى لا يقرره كل حقل وحده:

- **المسودة نص المستخدم.** أثناء التحرير لا يُعاد تجميع شيء ولا يُضاف صفر ولا يُقرَّب ولا «يُصحَّح». وفيها
  تبديلان فقط، كلاهما لا يغيّر الطول: المسافة العادية تصير U+202F (لأن المسافة العادية بين مجموعتين من الأرقام
  العربية تعكسهما على الشاشة)، والأرقام تُكتب بأرقام العرض إذا كان `transliterate: true` فقط.
- **الفارغ `null`، والصفر `"0"`.**
- **المسودة غير الصالحة تبقى ويُبلَّغ عنها** بخطأ له رمز (ومعه اقتراحات إذا كانت الفاصلة ملتبسة). ولا تصير
  قيمة أبدًا، لا عند مغادرة الحقل ولا في غيرها.
- **التنسيق شأن الدخول والخروج.** مغادرة الحقل (blur) تعرض صورة العرض (مجمَّعة، مكمَّلة بالأصفار، بأرقام العرض)،
  والتركيز (focus) يعيد صورة التحرير المجردة. والمؤشر يحفظ مكانه في الحالتين لأنه يُحسب بالأرقام لا بالمحارف.
- **كل تعديل يعيد موضع المؤشر الجديد.**

القراءة والعرض من `@hayzo/arabic/number`، ولا شيء عن الأرقام أو الفواصل مكتوب هنا مرة ثانية.

## ربطه بعنصر `<input>` (ما يفعله الخطّاف)

```ts
el.addEventListener('beforeinput', (e) => {
  const u = field.beforeInput(state, { inputType: e.inputType, data: e.data ?? e.dataTransfer?.getData('text') ?? null, selectionStart: el.selectionStart!, selectionEnd: el.selectionEnd! })
  if (!u.handled) return                 // IME composition, undo/redo: let the browser do it, then call input()
  e.preventDefault(); state = u.state; el.value = state.text; el.setSelectionRange(u.caret, u.caret)
})
el.addEventListener('input', () => { const u = field.input(state, el.value, el.selectionStart!); state = u.state; el.value = state.text; el.setSelectionRange(u.caret, u.caret) })
el.addEventListener('focus', () => { const u = field.focus(state, el.selectionStart!); state = u.state; el.value = state.text; el.setSelectionRange(u.caret, u.caret) })
el.addEventListener('blur', () => { state = field.blur(state).state; el.value = state.text })
```

(توضيح للعقد فقط: ليس كودًا مشحونًا، ولم يُشغَّل في متصفح.)

## الواجهة العامة

```ts
createNumericInput(config?: NumericInputConfig): NumericInput

interface NumericInputConfig {              // every field optional
  kind?: 'decimal' | 'integer' | 'percent' | 'digits'   // default 'decimal'
  numerals?: 'latn' | 'arab' | 'arabext'    // display numerals (blur, transliterate); default 'latn'. Input accepts all three, always.
  transliterate?: boolean                   // default false
  allowNegative?: boolean                   // default true (number kinds)
  min?: DecimalInput | null; max?: DecimalInput | null   // typed values outside are errors, never clamped
  step?: DecimalInput                       // default 1, must be > 0 and no finer than maxFractionDigits
  stepClamp?: 'clamp' | 'reject' | 'none'   // default 'clamp'
  maxFractionDigits?: number; maxIntegerDigits?: number  // beyond → error, never rounded
  minFractionDigits?: number; grouping?: boolean; formatOnBlur?: boolean   // display on blur
  decimalSeparator?: '.' | ','; groupSeparator?: ',' | '.'   // pin the comma/dot convention (read and write)
  length?: number; minLength?: number; maxLength?: number    // 'digits' kind
}

interface NumericInputState {               // frozen plain data
  text: string                              // the draft the person sees
  value: string | null                      // canonical decimal string ('1250.50'), or ASCII digits for 'digits'
  status: 'empty' | 'incomplete' | 'valid' | 'invalid'
  error: NumericInputError | null           // { code, char?, maxFractionDigits?, maxIntegerDigits?, bound?, length? }
  suggestions: readonly NumberSuggestion[]  // readings of an ambiguous comma
  focused: boolean
}

interface NumericInput {
  config
  initial(value?): NumericInputState
  beforeInput(state, { inputType, data, selectionStart, selectionEnd }): NumericInputUpdate & { handled: boolean }
  insert(state, text, selection?): NumericInputUpdate
  delete(state, 'backward' | 'forward', selection?, unit?: 'character' | 'word' | 'line'): NumericInputUpdate
  paste(state, pasted, selection?): NumericInputUpdate
  input(state, text, caret?): NumericInputUpdate          // the DOM already changed (IME, autofill, undo)
  focus(state, caret?): NumericInputUpdate
  blur(state, caret?): NumericInputUpdate
  step(state, 1 | -1, { multiplier?, clamp? }?): NumericInputUpdate
  setValue(state, value | null): NumericInputUpdate       // controlled usage, reset
  applySuggestion(state, suggestion): NumericInputUpdate
  display(value): string; editing(value): string
}

interface NumericInputUpdate {
  state: NumericInputState                  // the same object when nothing changed
  caret: number                             // UTF-16 offset to set in state.text
  textChanged: boolean; valueChanged: boolean
  rejected: { text, char, reason } | null   // typed input refused: 'invalid-character' | 'negative-not-allowed' | 'percent-not-allowed' | 'decimal-not-allowed' | 'too-long'
  paste: PasteReport | null                 // { original, inserted, bidiControls, trimmed, leading, trailing, separators, magnitudeWord, rejected }
  step: { applied, clamped: 'min' | 'max' | null, reason } | null
}

mapCaret(beforeText, afterText, caretBefore): number
sanitizeNumericPaste(pasted, kind?: 'number' | 'digits'): PasteReport
describeNumericInputError(error, { language?, numerals? }) · describeRejectedInput(rejected, { language?, numerals? })   // { code, message, fix } in Arabic or English
NUMERIC_SPACE                               // U+202F
```

`selection` موضع مؤشر أو `{ start, end }`، وغيابه يعني آخر النص. والمواضع تُحصر داخل النص.

## السلوك

| الحدث | ما يحدث |
|---|---|
| **insert** | الكل أو لا شيء. إذا كان كل محرف يصلح جزءًا من رقم لهذا النوع دخل النص عند التحديد ووقف المؤشر بعده. وإلا لم يتغير شيء، و`rejected` يسمّي أول محرف مرفوض وسبب رفضه. المشكلات البنيوية (علامة عشرية ثانية، خانة عشرية زائدة، فاصلة) **لا تُرفض**: تدخل المسودة والحالة تقول ما الخطأ. |
| **delete** | يحذف التحديد، أو محرفًا واحدًا أو كلمة تفصلها المسافات أو سطرًا قبل المؤشر أو بعده. فاصل الآلاف الذي كتبه المستخدم محرف كغيره؛ والتجميع الذي يكسره الحذف يُبلَّغ عنه (`invalid-grouping`) ولا يُصلَح. |
| **paste** | يشغّل `sanitizeNumericPaste`، ويُدخل الناتج عند التحديد كما كُتب، ويعيد التقرير. |
| **input** | يأخذ نص الحقل كما تركه المتصفح. المحارف التي كان `insert` سيرفضها تبقى في المسودة وتجعلها غير صالحة. وإذا كان النص هو المعروض أصلًا لم يتغير شيء وعادت الحالة نفسها، فلا يُعاد قراءة نص العرض «1,250.5» بعد المغادرة كأنه مسودة فيها فاصلة ملتبسة (`NI-49`). |
| **beforeInput** | `insertText` و`insertReplacementText` ← insert؛ `insertFromPaste` و`insertFromDrop` و`insertFromYank` ← paste؛ `deleteContent*` و`deleteWord*` و`delete*Line*` و`deleteByCut` و`deleteByDrag` ← delete؛ `insertLineBreak` ← معالَج بلا تغيير. والتركيب (composition) والتراجع والأنواع غير المعروفة تعيد `handled: false`. |
| **focus** | الحقل الصالح يعرض صورة التحرير لقيمته (بلا تجميع، بأرقام العرض)، والمؤشر يُنقل معها. وما عدا ذلك يبقى كما هو. |
| **blur** | الصالح ← صورة العرض، والمؤشر يُنقل معها. الفارغ (ومنه المسافات وحدها) ← `''`. الناقص أو غير الصالح ← يبقى النص محرفًا بمحرف، والحالة تصير `invalid`. |
| **step** | يجمع أو يطرح `step × multiplier` بدقة. والفارغ يُعدّ صفرًا. عند الحدّ: `clamp` يقف عنده ويذكر `clamped`؛ `reject` لا يغيّر شيئًا ويذكر `out-of-range`؛ `none` يتجاوزه والحالة تحمل خطأ المجال. والمسودة الفارغة أو الخارجة عن المجال أصلًا تُعاد إلى داخله دائمًا. والمسودة التي ليست رقمًا تُترك (`invalid-draft`). ومع `allowNegative: false` وبلا `min` يكون الصفر هو الأرضية. |

### الحالة (status)

- `empty` — لا شيء مكتوب، و`value` هي `null`.
- `incomplete` — أثناء التركيز فقط: `-`، `٫`، رمز أقصر من `length`. و`error` محدَّد من الآن لتلمّح الواجهة إن
  شاءت، لكنه ليس خطأً بعد.
- `valid` — `value` محدَّدة.
- `invalid` — `error` يقول السبب (رموز `parseNumber`، ومعها `too-short` و`too-long` لسلاسل الأرقام). أخطاء
  المجال (`below-min`، `above-max`) تظهر أثناء الكتابة أيضًا؛ والواجهة تعرض الأخطاء عادةً بعد المغادرة.

### الأنواع (kind)

- `decimal` — الافتراضي.
- `integer` — يرفض العلامة العشرية لحظة كتابتها (`decimal-not-allowed`)، و`12.5` الملصوقة خطأ.
- `percent` — يقبل `%` و`٪` على أي الجانبين؛ و`value` هي الرقم كما كُتب (`'12.5'`)، وعند المغادرة تُعرض العلامة.
- `digits` — الرموز ورموز التحقق: أرقام فقط، والأصفار الأولى محفوظة، و`value` سلسلة أرقام ASCII، وبلا `step`.
  الكتابة بعد `maxLength` مرفوضة (`too-long`)، واللصق الذي لا يتسع يُرفض كله ولا يُقتطع.

المال هو `decimal` مع `maxFractionDigits` و`minFractionDigits` بعدد خانات الوحدة الصغرى للعملة؛ والعملة نفسها في
الحقل المبني فوق هذا المحرك.

### اللصق

يُحذف ويُذكر في التقرير: محارف الاتجاه غير المرئية (`bidiControls`)، والفراغ الخارجي (`trimmed`)، والنص قبل
الرقم أو بعده (`leading`، `trailing`) إذا كان كله حروفًا وعلامات تشكيل ورموز عملات وفراغًا و`.` و`:` —
«‏١٬٢٥٠٫٥٠ ر.س»، ` 1,250.50 EGP`، `Rs.50`، «السعر: ٥٠ جنيهًا».

ويبقى في مكانه، فتظهر المسودة غير صالحة أمام المستخدم بدل أن تتغير بصمت:

- أي شيء آخر حول الرقم — `(50)` (سالب المحاسبة)، `Total - 50`، علامات التنصيص، `~50`، `50!`؛
- كلمة تضاعف الرقم — «١٢ ألف»، «٣ مئتين»، `50k`، `2.5M`، `5 hundred`، `5 lakh`، `3 dozen`
  (و`magnitudeWord` يسمّيها)؛
- كلمة تقلب إشارته أو تضيف إليه كسرًا — «سالب ٥٠»، «ناقص 50»، `minus 50`، «٥ ونصف»، «5 ونص»، «٥ وربع»،
  `5 and a half`. تُبحث على جانبي الرقم، بعد حذف التشكيل والتطويل، ومع تجاهل واو العطف الملتصقة. حذفها كان
  سيلصق رقمًا آخر (`NI-39`، `NI-40`)؛
- شرطة ملتصقة بكلمة — `COVID-19`، `A-50`، `EGP-50`: هذه واصلة لا علامة سالب. أما `EGP -50` و`-50 EGP` فسالب
  خمسين (`NI-42`)؛
- أي شيء داخل الرقم — `50 - 100`، `12/05/2026`، `1e3`، والمحارف عديمة العرض (U+200B، U+200D).

الفواصل تبقى كما كُتبت: `1.250,50` الملصوقة في حقل غير مثبَّت `ambiguous-comma` والقراءة 1250.50 معروضة؛ وفي حقل
مثبَّت بـ`decimalSeparator: ','` هي القيمة 1250.50.

في `digits`: كل ما حول الأرقام يذهب، والمسافات والشرطات بينها تذهب (`separators`)، وأي شيء آخر بينها يرفض
اللصق (`invalid-character`).

### `mapCaret`

تحفظ عدد الأرقام إلى يسار المؤشر. أرقام الأنظمة الثلاثة سواء في العدّ؛ والإشارات والفواصل والمسافات وعلامات
النسبة والمحارف غير المرئية لا تُعدّ. إذا كان المؤشر بعد فاصل مباشرة بقي بعده ما دام بعد ذلك الرقم فاصل؛
والأصفار الأولى المحذوفة أو المضافة تزيح العدّ. وإذا لم يكن قبل المؤشر رقم بقي بعد الإشارات التي ما زالت في
أول النص، ولا يتجاوز العلامة العشرية إلا إذا كان قد تجاوزها: «-|.5» ← «-|0.5» و«.|5» ← «0.|5» (`NI-45`).
استعملها مع أي إعادة كتابة لنص رقمي: تبديل الأرقام، والتجميع عند المغادرة، وفكّه عند التركيز، أو إعادة تجميع
حيّة في ربط يختارها بعد الحذف.

## الثوابت

- نقي وثابت النتيجة: لا DOM ولا مؤقتات ولا ساعة. والمحركات لا تتشارك شيئًا، والحالات بيانات عادية مجمَّدة.
- `state.text` لا تحتوي U+0020 بعد `insert` أو `paste` أو `input`.
- `status === 'valid'` إذا وفقط إذا `value !== null`.
- في أنواع الأرقام `value` تساوي `parseNumber(state.text, …).canonical` أثناء التحرير؛ والمغادرة والتركيز يغيّران
  النص ولا يغيّران القيمة أبدًا.
- المخفِّض الذي لا يغيّر شيئًا يعيد كائن الحالة نفسه، و`textChanged` و`valueChanged` كلاهما `false`. والمغادرة مرتين
  والتركيز مرتين و`setValue` بالقيمة نفسها كلها تعيد الكائن نفسه (`NI-50`).
- `caret` دائمًا داخل `state.text`.
- الإدخال المرفوض لا يغيّر المسودة، ولا يُدخل شيء جزئيًا ولا يُقتطع.
- أخطاء الإعداد ترمي `NumberUsageError` (رمز + إصلاح) عند إنشاء المحرك لا أثناء الكتابة: حدّان معكوسان، خطوة
  غير موجبة، خطوة أدق مما يسمح به الحقل (`step: '0.5'` في حقل `integer`)، عدد خانات عرض خارج المدى، اسم أرقام
  غير معروف (`NI-47`).

## حدود معروفة

- **غير مجرَّب مع أحداث حقيقية.** أيّ `inputType` يرسله متصفح أو لوحة مفاتيح أندرويد أو محرر إدخال، وهل يمكن
  منعه، لم يُختبر. ويُذكر أن لوحات مفاتيح أندرويد ترسل الكتابة العادية تركيبًا (composition) (لم يُتحقق منه
  هنا)؛ فتصل تلك الضغطات عبر `input()`، حيث لا تُرفض المحارف بل يُبلَّغ أنها غير صالحة. ومنع الحدث
  `insertLineBreak` افتراض لم يُتحقق من أثره على إرسال النموذج بمفتاح Enter.
- **اللصق يثق بالتسمية التي يحذفها.** `50 USD` الملصوقة في حقل بالجنيه تعطي 50؛ فالمحرك لا يعرف عملة الحقل.
  والتقرير يحمل `leading` و`trailing` ليقارن الربط أو يحذّر.
- **قوائم الكلمات قصيرة ومكتوبة يدويًا، وليست من مجموعة البحث.** كلمات المقدار: صيغ الألف والمئة والمليون
  والمليار بالعربية، و`hundred` و`thousand` و`million` و`billion` و`trillion` و`lakh` و`crore` و`dozen`، و`k`
  و`m` و`mm` و`mn` و`b` و`bn` و`tn`. وكلمات الإشارة والكسر: «سالب»، «بالسالب»، «ناقص»، «نصف»، «نص»، «ربع»،
  «ثلث» وما يقابلها بالإنجليزية. كلمة خارج القائمتين تُحذف ككلمة عادية: «٥ أضعاف»، «٣ أخماس»، `50 CR`/`DR`
  (دائن ومدين). و`5 m` بمعنى أمتار تُعامل مقدارًا وتبقى في مكانها (خطأ ظاهر، لا قيمة خاطئة)، ومثلها «نص» بمعنى
  text و«ربع» بمعنى ربع السنة إذا جاءتا كلمة مستقلة بجوار الرقم.
- **التجميع المكتوب لا يُصان.** حذف رقم من `1٬234` يترك `1٬23`، وهو `invalid-grouping`. الربط الذي يريد تجميعًا
  حيًّا يفعله ويستعمل `mapCaret`؛ والمحرك نفسه لا يعيد تجميع مسودة.
- **`value` تحفظ الخانات العشرية كما كُتبت**، فـ`'1.50'` و`'1.5'` نصّان مختلفان و`valueChanged` بينهما `true`.
  قارن عدديًا بـ`compareDecimal` من `@hayzo/arabic/number`.
- **الخطوة** لا تلتصق بشبكة خطوات، والمضاعِف عدد صحيح فقط. وحدّ (`min`/`max`) بخانات عشرية أكثر مما يسمح به
  الحقل لا يُفحص عند الإنشاء، والوقوف عنده بخطوة يترك مسودة غير صالحة.
- **`insert` على حالة خارج التركيز** يجعلها في التركيز ويحرر نص العرض؛ استدعِ `focus` أولًا.
- **الحذف بنقطة الترميز** لا بالعنقود الكتابي (grapheme). وحذف الكلمة يقسم على الفراغ فقط. وموضع مؤشر يمرّره
  الربط وسط زوج بديل لا يُصحَّح.
- **رسالة نصية كاملة تُلصق في حقل `digits` تُرفض** إذا كان فيها أكثر من رقم؛ فالمحرك لا يخمّن أيّها الرمز.
- **حقل رمز التحقق المقسَّم إلى خانات** له محرك آخر في `@hayzo/headless/otp`؛ والنوع `digits` هنا حقل واحد
  لسلسلة أرقام. لم يُفحص في هذه المراجعة اتفاق المحركين على القواعد نفسها.
- لا سجل تراجع، ولا نموذج خانات لرمز التحقق، ولا حالة تحديد (التحديد يملكه DOM)، ولا إعلانات لقارئ الشاشة —
  هذه كلها على الربط.
- أرقام العرض الافتراضية `latn`؛ والربط يمرّر أرقام التجربة. ورموز عرض `arabext` عُرف من المكتبة (انظر الحدود
  المعروفة في `@hayzo/arabic/number`).
- الرسائل العربية والإنجليزية قيم افتراضية كُتبت لهذه الوحدة ولم تمرّ بمراجعة تحريرية.

## الاختبارات

`pnpm exec vitest run packages/headless/src/numeric-input` — 54 اختبارًا في ملفين:

- `numeric-input.test.ts`، المعرّفات `NI-01` … `NI-38`. خصائص ببذرة ثابتة (mulberry32 داخل الملف، والبذرة في
  عنوان كل اختبار): `mapCaret` على 600 رقم أُعيد تجميعه وتبديل أرقامه عند كل موضع مؤشر (`NI-34`)، و600 جلسة
  تحرير عشوائية مقابل نموذج نصي بسيط للنص والمؤشر والقيمة (`NI-35`)، و500 دورة مغادرة وتركيز (`NI-36`)،
  وميزانية زمن (`NI-37`).
- `numeric-input.adversarial.test.ts`، المعرّفات `NI-39` … `NI-54`، كتبها المراجع المستقل: كلمات الإشارة
  والكسر والمقدار في اللصق، والشرطة الملتصقة بكلمة، و600 لصقة «كلمات رقم كلمات» مقابل نموذج بسيط (`NI-43`،
  البذرة 20261303)، والمؤشر قبل أول رقم (`NI-45`، و`NI-46` بالبذرة 20261304 على 600 مسودة)، وأخطاء الإعداد،
  ودقة الخطوة، وثبات التكرار (`NI-50`، البذرة 20261305، 500 حالة)، وتناظر الكتابة من اليمين ومن اليسار،
  والتشكيل والتطويل والأزواج البديلة، والمسودة الفارغة، وسلاسل الأرقام المخلوطة الأنظمة.

</div>
