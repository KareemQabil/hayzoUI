<div dir="rtl" lang="ar">

# @hayzo/arabic/number

```ts
import { parseNumber, formatNumber } from '@hayzo/arabic/number'

const typed = parseNumber('١٬٢٥٠٫٥٠')        // what a person typed or pasted
typed.status                                  // 'valid'
typed.canonical                               // '1250.50' — exact; null when empty or invalid
formatNumber(typed.value, { numerals: 'arab' }) // '١ ٢٥٠٫٥٠' (U+202F between the groups)
formatNumber(typed.value)                     // '1,250.50'
```

بلا إعداد ولا مزوِّد (provider) ولا استدعاء تهيئة. الاختبار `NUM-01` يشغّل هذا المقطع كما هو مكتوب.

**مستوى الدليل: اختبارات وحدات فقط** (Vitest على Node 22). لم يُفحص شيء هنا في متصفح ولا بقارئ شاشة ولا مع
محرر إدخال (IME) ولا على جهاز. الوحدة مكتوبة لهذا الإصدار، وليست استعادة لكود سابق. ولم يراجع الصياغةَ
العربية للرسائل مدققٌ لغوي.

## الغرض

الأرقام المجردة — الأعداد الصحيحة والكسور العشرية والنسب المئوية — كما يكتبها من يستعمل الأرقام اللاتينية
أو العربية المشرقية (٠-٩) أو الفارسية (۰-۹)، وأحيانًا أكثر من نظام في الرقم الواحد، وكما يلصقها من جدول أو
محادثة. دالتان:

- `parseNumber(text, options?)` تقرأ النص إلى **قيمة عشرية دقيقة**، أو تقول بالضبط لماذا لم تستطع. لا ترمي
  خطأً على ما يكتبه المستخدم، ولا تقرّب، ولا تحذف محرفًا لا تفهمه، ولا تقرر عن المستخدم معنى فاصلة ملتبسة.
- `formatNumber(value, options?)` تكتب القيمة الدقيقة للعرض بالأرقام المطلوبة، بصورة تحفظ ترتيبها داخل النص
  المكتوب من اليمين إلى اليسار.

المال (وحدات صغرى + عملة) يُبنى على هذه الوحدة، وليس جزءًا منها.

## الواجهة العامة

```ts
// values
interface Decimal { readonly sign: -1 | 0 | 1; readonly digits: string; readonly scale: number } // 12.50 → { 1, '1250', 2 }
type DecimalInput = Decimal | string | number | bigint
decimal(input: DecimalInput): Decimal            // developer data only; throws NumberUsageError on anything else
isDecimal(value: unknown): value is Decimal
toCanonical(d: Decimal): string                  // '-1250.50'
toNumber(d: DecimalInput): { value: number; lossy: boolean }   // the one lossy exit, flagged
compareDecimal(a, b): -1 | 0 | 1                 // numeric: '1.50' equals '1.5'
addDecimal(a, b) · subtractDecimal(a, b) · multiplyDecimal(a, b) · negateDecimal(a): Decimal
shiftDecimal(a, places): Decimal                 // × 10^places, exact; shiftDecimal(v, -2) turns 12.5 % into 0.125
padDecimal(a, minFractionDigits): Decimal        // 12.5 → 12.50
stripTrailingZeros(a): Decimal                   // 12.500 → 12.5
roundDecimal(a, fractionDigits, mode: RoundingMode): Decimal
unscaledValue(d): bigint · fromUnscaled(unscaled: bigint, scale: number): Decimal
type RoundingMode = 'ceil' | 'floor' | 'expand' | 'trunc' | 'halfCeil' | 'halfFloor' | 'halfExpand' | 'halfTrunc' | 'halfEven'

// parsing
parseNumber(input: string | null | undefined, options?: ParseNumberOptions): NumberParseResult
interface ParseNumberOptions {
  decimalSeparator?: '.' | ','      // pin: '.' reads 1,250.50 · ',' reads 1.250,50
  groupSeparator?: ',' | '.'        // the same pin said the other way round
  allowNegative?: boolean           // default true
  allowPercent?: boolean            // default true
  trailingSign?: 'accept' | 'reject' // default 'accept' («٥٠-» is −50)
  maxFractionDigits?: number        // default 20; more is an error, never rounded
  maxIntegerDigits?: number         // default 15; more is 'too-large'
  min?: DecimalInput | null; max?: DecimalInput | null   // inclusive
}
interface NumberParseResult {
  status: 'empty' | 'valid' | 'invalid'
  input: string; normalized: string
  value: Decimal | null; canonical: string | null
  percent: boolean                  // a percent sign was written; the value is NOT divided by 100
  error: NumberError | null         // { code, char?, maxFractionDigits?, maxIntegerDigits?, bound? }
  suggestions: NumberSuggestion[]   // { kind, value, canonical, pin } — readings of an ambiguous comma
  steps: NumberParseStep[]          // { kind: 'bidi'|'trim'|'digits'|'sign'|'percent'|'decimal'|'grouping', count?, detail? }
}

// formatting
formatNumber(value: DecimalInput | null | undefined, options?: FormatNumberOptions): string   // null → ''
interface FormatNumberOptions {
  numerals?: 'latn' | 'arab' | 'arabext'   // default 'latn'
  grouping?: boolean                        // default true
  minFractionDigits?: number
  maxFractionDigits?: number; rounding?: RoundingMode   // maxFractionDigits REQUIRES rounding (type + runtime)
  percent?: boolean                         // appends % or ٪; does not multiply
  signDisplay?: 'auto' | 'always' | 'exceptZero' | 'never'
  decimalSeparator?: '.' | ','; groupSeparator?: ',' | '.'   // Latin output only: 1.250,50
  isolate?: boolean                         // wrap in U+2066 … U+2069
}
transliterateDigits(text, numerals): string  // any of the three digit systems → the requested one, same length
NUMBER_SYMBOLS · NUMBER_NUMERALS · ROUNDING_MODES · DEFAULT_MAX_FRACTION_DIGITS · DEFAULT_MAX_INTEGER_DIGITS

// errors
describeNumberError(error, { language?: 'ar' | 'en', numerals? }): { code, message, fix }
class NumberUsageError extends Error { code: 'invalid-value' | 'invalid-option' | 'conflicting-separators' | 'rounding-required'; fix: string }
```

### ما يقبله القارئ

| الجزء | المحارف | القاعدة |
|---|---|---|
| الأرقام | `0-9` و`٠-٩` (U+0660…) و`۰-۹` (U+06F0…) | أي خليط داخل الرقم الواحد، وسجل الخطوات يعدّ كل نظام |
| العلامة العشرية | `.` و`٫` (U+066B) | واحدة على الأكثر، و`.5` و`12.` مقبولتان |
| فاصل الآلاف | `٬` (U+066C) وU+00A0 وU+202F وU+2009 والمسافة العادية | في الجزء الصحيح فقط، المجموعة الأولى من رقم إلى ثلاثة وكل مجموعة بعدها ثلاثة بالضبط، ويجوز خلط الفواصل |
| الفاصلة | `,` و`،` (U+060C) | للآلاف إذا تلتها علامة عشرية أو تكررت، وإلا فهي **ملتبسة** ما لم يُثبَّت العُرف — انظر أدناه |
| الإشارة | `+` و`-` و`−` (U+2212) | مرة واحدة، قبل الرقم أو بعده، وتجوز مسافة بينها وبين الرقم |
| النسبة | `%` و`٪` (U+066A) | مرة واحدة، على أي الجانبين، وتجعل `percent: true` |
| محارف الاتجاه | LRM وRLM وALM وLRE/RLE/PDF/LRO/RLO وLRI/RLI/FSI/PDI | تُحذف أينما وقعت وتُعدّ في `steps` |
| الفراغ الخارجي | كل ما تحذفه `String.prototype.trim` | يُحذف ويُسجَّل خطوةَ `trim` |

كل ما عدا ذلك `invalid-character`، والمحرف نفسه في `error.char` (نقطة الترميز كاملة، ولو كانت زوجًا بديلًا).
ومن ذلك ما يشبه جزءًا من الرقم وليس منه: التشكيل، والتطويل «ـ»، والمحارف عديمة العرض (U+200B، U+200C،
U+200D، U+00AD، U+2060)، وأرقام الأنظمة الأخرى (العريضة، الديوناغارية…)، والشرطات غير علامة الطرح. الاختبار
`NUM-44` يسردها.

### الفاصلة

الفاصلة التي لا يمكن أن تكون عشرية تُقرأ فاصلة آلاف: `1,250.50` هي 1250.50، و`1,234,567` هي 1234567، بشرط أن تكون
كل مجموعة بعد الأولى ثلاثة أرقام ([ADR 0011](../../../../docs/adr/0011-a-comma-that-cannot-be-decimal-is-grouping.md)).
وما عدا ذلك سؤال، ومنه الفاصلة الوحيدة وحدها: `1,25` قد تكون `1,250` لم تكتمل كتابتها.

`1,234` ألف ومئتان وأربعة وثلاثون في القاهرة والرياض، وواحد وكسر في تونس والجزائر والرباط وبيروت (تعطي CLDR
المحليات `ar-DZ` و`ar-LB` و`ar-LY` و`ar-MA` و`ar-MR` و`ar-TN` فاصلةً عشرية ونقطةً للآلاف مع الأرقام اللاتينية).
والفاصلة العربية `،` هي المفتاح المجاور للأرقام في لوحة المفاتيح العربية، فيكتب الناس `١٢٣٤،٥٠` ويقصدون كسرًا
عشريًا. لذلك كانت الفاصلة الملتبسة غير المثبَّتة خطأ `ambiguous-comma`، وتسرد `suggestions` كل قراءة تعطي رقمًا صالحًا
بالخيارات نفسها (صفر أو واحدة أو اثنتان)، والقراءة العشرية أولًا. في كل اقتراح `pin`، فأعِد القراءة
بـ`{ ...options, ...suggestion.pin }` حين يختاره المستخدم. والقراءة الواحدة الصالحة تبقى خطأً: الاختيار للمستخدم
لا للمكتبة.

ما دامت في النص فاصلة ملتبسة فدور النقطة لم يُعرف بعد، فلا تُعدّ العلامات العشرية إلا داخل كل قراءة:
`1.250.000,50` خطأ `ambiguous-comma` ومعه القراءة 1250000.50، مثل `1.250,50` تمامًا، وليس `multiple-decimal`
(`NUM-42`). وإذا لم تصلح أي قراءة (`1.2.3,4`) بقي الخطأ `ambiguous-comma` بلا اقتراحات.

ثبِّت العُرف حين يُعرف المصدر (استيراد من جدول، أو حقل مكتوب عليه صيغته):

```ts
parseNumber('1.250,50', { decimalSeparator: ',' }).canonical   // '1250.50'
parseNumber('1,250.50', { groupSeparator: ',' }).canonical     // '1250.50'
```

مع التثبيت يصير المحرف الآخر فاصل آلاف، ويبقى ملزمًا بمجموعات الثلاثة: `1.5` مع `decimalSeparator: ','` خطأ
`invalid-grouping` لا خمسة عشر. و`٫` و`٬` يحتفظان بمعناهما مع أي تثبيت.

### رموز الأخطاء

`invalid-character` · `ambiguous-comma` · `multiple-decimal` · `invalid-grouping` · `negative-not-allowed` ·
`percent-not-allowed` · `sign-position` · `too-many-fraction-digits` · `too-large` · `no-digits` · `below-min` ·
`above-max`. ترتيب الفحص: المحارف، ثم وجود أرقام، ثم الإشارة، ثم النسبة، ثم الفاصلة الملتبسة إن وُجدت، وإلا
فعدد العلامات العشرية، ثم المجموعات، ثم الحدود القصوى، ثم المجال. وتعطي `describeNumberError` لكل رمز رسالة
وطريقة إصلاح بالعربية (الافتراضي) وبالإنجليزية، والأعداد فيها بالأرقام التي تطلبها. والحدّ السالب داخل الرسالة
يُعزل بـU+2066 … U+2069، لأن `-50` المكتوبة بلا عزل وسط جملة عربية تُرسم `50-` (`NUM-52`).

### العلاقة مع `arabic.amount.v1` (`../amount`)

الحالات نفسها، وأنواع الخطوات نفسها (مع زيادة `percent`)، والرموز نفسها للمواقف نفسها. وبالخيارات
`{ maxFractionDigits: <minor digits>, maxIntegerDigits: 12, allowNegative, allowPercent: false, trailingSign: 'reject' }`
تعطي `parseNumber` ما يعطيه عقد المبالغ في حالات مجموعة البحث الإحدى والثمانين التي لها قيمة متوقعة (انظر
أدناه). والفروق المقصودة:

- الإشارة بعد الرقم مقبولة افتراضيًا (و`trailingSign: 'reject'` يعيد `sign-position`).
- علامة النسبة مفهومة (و`allowPercent: false` يجعلها `percent-not-allowed`).
- الأعداد السالبة مسموحة افتراضيًا.
- القيمة `Decimal` بخاناتها العشرية كما كُتبت، لا وحدات صغرى، والحدان الافتراضيان 15 خانة صحيحة و20 عشرية.
- في `1.234,56` لا يقترح عقد المبالغ شيئًا، وهذا القارئ يقترح القراءة 1234.56 (النقطة للآلاف والفاصلة عشرية).
  وقارئ المبالغ في الفرع `main` يتجاوز حدّ المكدس على هذا الإدخال (تدقيق مجموعة البحث، الحالة AM-044)، أما هذا
  فلا يستدعي نفسه.
- في `1.250.000,50` يعطي قارئ المبالغ `multiple-decimal`، وهذا القارئ يعطي `ambiguous-comma` مع القراءة
  الأوروبية. ولا توجد حالة من هذا الشكل في مجموعة البحث.

## الثوابت

- لا يدخل عدد عائم (float) في القراءة ولا المقارنة ولا الجمع ولا التقريب ولا العرض. `toNumber` هو التحويل
  الوحيد الذي قد يضيّع شيئًا، ويعيد `lossy: true` إذا ضاعت خانات.
- `parseNumber` لا ترمي خطأً على أي نص ولا على `null` ولا `undefined`. ولا يُرمى `NumberUsageError` إلا على خطأ
  من المطوّر (تثبيتان متعارضان، عدد خانات غير صحيح، `maxFractionDigits` بلا `rounding`، قيمة ليست رقمًا، اسم
  أرقام غير معروف)، وفيه `code` و`fix`.
- الفارغ `status: 'empty'` وقيمته `null`. والصفر قيمة. ولا يوجد صفر سالب.
- لا تحمل قيمةً إلا النتيجة التي حالتها `'valid'`. والنتيجة غير الصالحة فيها `value: null` و`canonical: null`.
- لا تقريب صامتًا: القارئ يرفض الخانات العشرية الزائدة، والعارض يرفض `maxFractionDigits` بلا `rounding`
  صريح، ولو كانت القيمة تتسع.
- `parseNumber(formatNumber(v, o), pin)` تعيد `v` (الإشارة والخانات والمقياس نفسها) مع كل اختيار للأرقام،
  بالتجميع وبدونه، حيث `pin` هو `decimalSeparator`/`groupSeparator` المعطى لـ`formatNumber`. وبلا تثبيت يصح
  هذا دائمًا مع `arab` و`arabext`، ومع `latn` إلا في حالة واحدة: فاصلة وحيدة بلا كسر، مثل `1,250`، تعود
  `ambiguous-comma` و`v` بين الاقتراحات.
- ناتج `arab`/`arabext` ليس فيه مسافة عادية ولا رقم لاتيني ولا `٬`، والعلامة الوحيدة الشبيهة بالفاصلة فيه هي
  العلامة العشرية `٫`.
- النتائج بيانات عادية، وكائنات `Decimal` مجمَّدة وتصلح لـJSON.

## نقاط يسهل أن تفوت

- **`٬` و`٫` يُرسمان متشابهين.** في التعليق عند `formatAmount` (`../amount.ts`) أن الخطين IBM Plex Sans Arabic
  وReadex Pro يرسمان فاصل الآلاف والعلامة العشرية بالشكل نفسه، فيُقرأ `١٬٢٣٤٫٥٠` كأنه `١,٢٣٤,٥٠` (لم يُعَد
  قياس ذلك هنا). لذلك يجمِّع العرض بـU+202F — قرار المشروع، متسق مع `formatAmount`، وفاصل CLDR نفسه هو `٬`.
  والإدخال يقبل `٬`.
- **المسافة العادية بين مجموعتين من الأرقام العربية تعكسهما على الشاشة.** `١ ٢٣٤` بالمحرف U+0020 يُرسم
  `٢٣٤ ١` داخل النص العربي. U+00A0 وU+202F لا يفعلان ذلك. والعارض لا يكتب U+0020 أبدًا.
- **الناس يكتبون السالب بعد الرقم.** `٥٠-` سالب خمسين عند من يكتب من اليمين إلى اليسار، وتُقرأ هكذا افتراضيًا.
  والكتابتان — الإشارة والنسبة قبل الرقم أو بعده — تعطيان القيمة نفسها (`NUM-47`).
- **ناتج المنصة يحمل محارف غير مرئية.** `Intl.NumberFormat('ar-EG')` يكتب U+061C قبل السالب وبعد `٪`، وU+200E
  حول الإشارات مع الأرقام اللاتينية (شوهد على Node 22، ICU 78.3 / CLDR 48، ومجموعة البحث تسجل مثله عن
  CLDR 49). تُحذف عند الإدخال وتُذكر في `steps`.
- **المحارف عديمة العرض ليست محارف اتجاه.** U+200B وU+200D وU+00AD وسط الرقم لا تُحذف، بل هي
  `invalid-character`، والمحرف في `error.char` غير مرئي، فتظهر علامتا التنصيص في الرسالة الافتراضية كأن ما
  بينهما فارغ. على الواجهة أن تسمّي المحرف إن أرادت رسالة أوضح.
- **علامة النسبة ترميز لا حساب.** `١٢٫٥٪` تُقرأ 12.5 مع `percent: true`، وتخزين 12.5 أو 0.125 قرار المنتج
  (`shiftDecimal(value, -2)` دقيقة).
- **خلط أنظمة الأرقام عادي** (`١٢34` بعد تبديل لوحة المفاتيح وسط الرقم) ومقبول؛ وأنظمة الأرقام الأخرى غير
  مقبولة، ويُذكر محرفها.
- **موضع الإشارة و`٪` يتبع اتجاه ما حولهما.** `-١٢٣` و`١٢٫٥٪` ثابتان داخل عنصر معزول من اليسار إلى اليمين
  (`<bdi dir="ltr">` أو `<input dir="ltr">`). وفي النص العربي الحر تنتقل علامة السالب إلى يمين الرقم و`٪` إلى
  يساره. استعمل `isolate: true` إذا كانت الوجهة نصًا عاديًا لا تستطيع وسمه.
- **العدد العائم وعاء خاطئ حتى للعرض.** `formatNumber(1.005, { maxFractionDigits: 2, rounding: 'halfExpand' })`
  تعطي `1.01` هنا لأن العدد يدخل بالصورة العشرية التي تطبعها JavaScript له. مرِّر نصوصًا أو قيم `Decimal` من
  `parseNumber` لتحفظ كل خانة كتبها المستخدم.

## حدود معروفة

- **المناطق.** لا جدول مناطق في هذه الوحدة ولا قرار إقليمي: المستدعي يختار الأرقام، ويثبّت الفواصل إن عرف
  المصدر. القيم الافتراضية تتبع المعمول به في مصر والسعودية مع الأرقام اللاتينية (نقطة عشرية وفاصلة للآلاف).
  وعُرف الفاصلة العشرية لا يُدعم إلا بالتثبيت الصريح. ولا يُستنتج شيء من وسم محلية.
- **رموز `arabext` عُرف من المكتبة، ويحتاج مراجعة (needs-review).** لا تعطي CLDR رموزًا لـ`arabext` في
  المحليات العربية، فيستعمل ناتج `arabext` رموز `arab` (`٫` وU+202F و`٪`). والعُرف الفارسي (علامة عشرية تشبه
  الشرطة المائلة، و`٬` للآلاف) غير منفَّذ؛ و`۳/۵` خطأ `invalid-character`.
- **أرقام العرض الافتراضية `latn`.** نظام الأرقام الافتراضي في CLDR لـ`ar-EG` و`ar-SA` هو `arab`؛ والافتراضي
  هنا يتبع تفضيل المشروع الحالي. مرِّر `numerals` من سياق التجربة.
- **لا يُقرأ، عن قصد:** الصيغة الأسية (`1e3`)، وأقواس المحاسبة (`(50)`)، والشرطتان القصيرة والطويلة بمعنى
  السالب، والفاصلة العليا والشرطة السفلية للآلاف (`1'234`، `1_000`)، ومسافة الأرقام ومسافة الترقيم (U+2007،
  U+2008) للآلاف، والتجميع الهندي 2-2-3، وجزء من الألف (‰)، والكسور، والأعداد المكتوبة بالحروف وكلمات المقدار
  (`ألف`، `k`)، ورموز العملات. كلها `invalid-character` (أو `invalid-grouping`)، ولا تخمين.
- **الرسائل:** الحدّ في رسالتي `below-min` و`above-max` يُكتب مجمَّعًا، فهو مع الأرقام اللاتينية `1,250`، وهذه
  الصورة نفسها تُسأل عنها الفاصلة إذا كُتبت في حقل غير مثبَّت. مسألة مفتوحة للمراجعة، لم تُغيَّر.
- **العرض:** لا صيغة مختصرة، ولا تقريب بالأرقام المعنوية، ولا صفر سالب (`-0.004` مقرَّبًا إلى خانتين يُطبع
  `0.00`)، ولا محارف اتجاه CLDR في الناتج (استعمل `isolate` أو الوسم). و`signDisplay: 'never'` يطبع المقدار
  وحده. وقيمة غير معروفة لـ`signDisplay` أو `grouping` تُعامل كالافتراضي بلا خطأ.
- **`decimal(number)`** تأخذ أقصر صورة عشرية تعود إلى العدد العائم نفسه (`0.1` ← 0.1). ولا تستطيع أن تسترد
  خانات لم تكن في العدد العائم أصلًا. وNaN و±Infinity ترمي خطأً.
- **الحدود:** خيارات عدد الخانات سقفها 1000. والحساب بـ`BigInt`، فالقيم الطويلة جدًا دقيقة لكنها ليست سريعة.
- **الصياغة:** الرسائل العربية والإنجليزية قيم افتراضية كُتبت لهذه الوحدة ولم تمرّ بمراجعة تحريرية.

## بيانات الاختبار من مجموعة البحث (Corpus fixtures)

الملف `fixtures/corpus-amounts.ts` بيانات اختبار مولَّدة (غير مصدَّرة، وليست جدول تشغيل) من مجموعة البحث عند
الإيداع `b833d48`:

| ملف المجموعة | ثقة المجموعة | الحالات | الاستعمال |
|---|---|---:|---|
| `data/fixtures/amounts-harvested.json` | verified (منقولة بأمانة من `main`، ولم تُثبت استقلالًا) | 18 | `NUM-36`: الثماني عشرة كلها تصح |
| `data/fixtures/amounts.json` | **needs-review** | 69 | `NUM-37`: الثلاث والستون التي لها قيمة متوقعة تصح، و`NUM-38` يذكر الاقتراح الزائد (AM-044) |
| — ومنها AM-080…AM-085 (نسب) | **needs-review، ولا قيمة متوقعة لها في المجموعة** | 6 | `NUM-39` يذكر عقد هذه الوحدة لها، وهو غير مسنود بالمجموعة |
| `data/currencies/{EGP,KWD,SAR}.json` | `minorUnits` فقط | — | خانات الوحدة الصغرى اللازمة للمقابلة |

الحالات مكتوبة لعقد المبالغ، والاختبارات تقرؤها بالمقابلة المذكورة أعلاه. وبقية مجموعات البحث ليست على شكل
أرقام لهذه الوحدة (`numerals-in-copy` تخص `localizeNumbers`، و`formatting-harvested` تخص `formatAmount` وتنسيق
الهاتف، و`properties-harvested` نثر).

لإعادة التوليد (Node خالص، بلا اعتماديات، وناتجه ثابت ومطابق للملف المودَع بايتًا ببايت — أعاد المراجع
تشغيله وطابق الناتج):

```sh
HAYZO_KB=/path/to/corpus/data node number-fixtures.mjs > packages/arabic/src/number/fixtures/corpus-amounts.ts
```

````js
// Deterministic extraction of the number-shaped corpus fixtures. Plain Node, no dependencies.
// Usage: HAYZO_KB=/path/to/corpus/data node number-fixtures.mjs > corpus-amounts.ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const root = process.env.HAYZO_KB ?? './knowledge/data'
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'))
const esc = (s) => JSON.stringify(s).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
const sets = ['amounts-harvested', 'amounts']
const minor = {}
const rows = []
for (const id of sets) {
  const file = read(`fixtures/${id}.json`)
  for (const c of file.data.cases) {
    const cur = c.input.currency ?? null
    if (cur && !(cur in minor)) minor[cur] = read(`currencies/${cur}.json`).data.minorUnits
    const e = c.expected ?? null
    const fields = [
      `id: ${esc(c.id)}`,
      `set: ${esc(id)}`,
      `confidence: ${esc(file.provenance.confidence)}`,
      `text: ${esc(c.input.text)}`,
      `kind: ${esc(c.input.kind ?? 'amount')}`,
      `minorDigits: ${cur ? minor[cur] : 'null'}`,
      `allowNegative: ${c.input.allowNegative === true}`,
      `expected: ${e ? `{ status: ${esc(e.status)}${e.canonical !== undefined ? `, canonical: ${esc(e.canonical)}` : ''}${e.minor !== undefined ? `, minor: ${e.minor === null ? 'null' : esc(String(e.minor))}` : ''}${e.error !== undefined ? `, error: ${esc(e.error)}` : ''}${e.suggestions !== undefined ? `, suggestions: [${e.suggestions.map(esc).join(', ')}]` : ''} }` : 'null'}`,
    ]
    rows.push(`  { ${fields.join(', ')} },`)
  }
}
process.stdout.write(`/**
 * GENERATED — do not edit by hand. Test data only; not exported from the module and not a runtime table.
 *
 * Source: research corpus (branch knowledge-base, commit b833d48)
 *   - data/fixtures/amounts-harvested.json  (confidence: verified — copied faithfully from main, not independently proven)
 *   - data/fixtures/amounts.json            (confidence: needs-review; AM-080…AM-085 have no expected value)
 *   - data/currencies/{${Object.keys(minor).sort().join(',')}}.json  (minorUnits only)
 * Generator: the script printed in ./../README.md, section "Corpus fixtures" (number-fixtures.mjs).
 * Non-ASCII characters are written as \\u escapes so invisible characters survive editors and review.
 */
export interface CorpusAmountCase {
  id: string
  set: 'amounts-harvested' | 'amounts'
  confidence: 'verified' | 'needs-review' | 'unverified'
  text: string
  kind: 'amount' | 'percent'
  /** Minor-unit digits of the case's currency; null for percent cases. */
  minorDigits: number | null
  allowNegative: boolean
  /** null: the corpus has no expected value for this case (tag needs-expected). minor is a decimal string. */
  expected: { status: 'empty' | 'valid' | 'invalid'; canonical?: string; minor?: string | null; error?: string; suggestions?: string[] } | null
}

export const CORPUS_AMOUNT_CASES: readonly CorpusAmountCase[] = [
${rows.join('\n')}
]
`)
````

مكان هذا السكربت `knowledge/compile/` حين يضيفه قائد الدمج هناك؛ فذلك المجلد خارج مسارات هذه الوحدة. وإلى أن
يُنقل يبقى السكربت في هذا الملف وحده، وهذا مسجَّل مسألةً مفتوحة.

## الاختبارات

`pnpm exec vitest run packages/arabic/src/number` — 53 اختبارًا في ملفين:

- `number.test.ts`، المعرّفات `NUM-01` … `NUM-41`. خصائص ببذرة ثابتة (mulberry32 داخل الملف، والبذرة في عنوان
  كل اختبار): نصوص عشوائية لا ترمي خطأً (`NUM-19`، 1000 حالة)، والتقريب مقابل `Intl.NumberFormat` بالنص العشري
  الدقيق (`NUM-24`، 600)، والحساب مقابل نموذج بالأعداد الصحيحة (`NUM-25`، 600)، وتطابق العرض ثم القراءة مع كل
  اختيار للأرقام والتجميع والتثبيت (`NUM-32`، 600 قيمة × 30 صورة)، وكاتب بسيط مقابل القارئ (`NUM-33`، 800)،
  وخاصية الفاصلة (`NUM-34`، 500)، وميزانية زمن (`NUM-35`).
- `number.adversarial.test.ts`، المعرّفات `NUM-42` … `NUM-53`، كتبها المراجع المستقل: الفاصلة مع أكثر من نقطة،
  والمحارف الشبيهة بجزء من الرقم (تشكيل، تطويل، عديمة العرض، أزواج بديلة، أنظمة أرقام أخرى)، والفارغ بكل صوره،
  وفواصل الآلاف عند الأطراف، وتناظر الكتابة من اليمين ومن اليسار (`NUM-47`، البذرة 20261301، 600 حالة)، وثبات
  التكرار (`NUM-48`، البذرة 20261302، 500 قيمة)، والأطوال القصوى، وأطراف العدد العائم، وأسماء الأرقام الموروثة
  من `Object.prototype`، وعزل الحدّ السالب في الرسائل.

وجرّب المراجع 32 تعديلًا يدويًا على فروع التنفيذ الأساسية في هذه الوحدة وفي `@hayzo/headless/numeric-input`
(كل تعديل وحده، ثم أُعيد الملف)، فأسقطت الاختبارات كل واحد منها؛ وواحد منها لم يسقط إلا بعد إضافة تأكيد كان
ناقصًا في `NI-45`.

</div>
