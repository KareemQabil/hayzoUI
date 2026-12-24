<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="design/brand/readme-banner-dark.svg">
  <img src="design/brand/readme-banner-light.svg" alt="حيّز · hayzoUI" width="820">
</picture>

**نظام واجهات يبدأ من العربية** · **An interface system that starts from Arabic**

[![CI](https://github.com/KareemQabil/hayzoUI/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KareemQabil/hayzoUI/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0C1322)](LICENSE)
[![Status: alpha](https://img.shields.io/badge/status-alpha-C75643)](docs/STATUS.md)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-FBC54C)](CONTRIBUTING.md)

[الموقع · Website](https://hayzoui.vercel.app) · [جرّب نقطة البيع · Try the point of sale](https://hayzoui.vercel.app/#/site/pos) · [العربية](#العربية) · [English](#english) · [النقاشات · Discussions](https://github.com/KareemQabil/hayzoUI/discussions)

</div>

---

<div dir="rtl" lang="ar">

## العربية

تكتب <span dir="ltr">`dir="rtl"`</span> فتنقلب الصفحة. ثم يلصق أحدهم <span dir="ltr">`١٬٢٥٠٫٥٠`</span> فيصير <span dir="ltr">`NaN`</span>، ويبحث عن «فاطمه» فلا يجد «فاطمة»، ويظهر رقم الهاتف معكوس المجموعات. hayzoUI يعالج ما يبقى بعد قلب الاتجاه: الأرقام والمبالغ، والنص المختلط، والبحث، والجمع، والتقويم الهجري، والخطوط.

خذ منه حزمة واحدة وأبقِ مكتبتك الحالية (shadcn/ui أو MUI أو Ant Design)، أو ابنِ على مكوّناته كاملة.

> **المشروع في مرحلة alpha.** لم يُنشر على npm بعد، ولا ننصح به في الإنتاج. ما عمل وما لم يُجرَّب مكتوب في [صفحة الحالة](docs/STATUS.md).

### نظرة سريعة

</div>

```ts
import { matchText } from '@hayzo/arabic'
import { parseNumber } from '@hayzo/arabic/number'
import { amountInWords, money } from '@hayzo/arabic/money'
import { counted } from '@hayzo/arabic/plural'
import { formatDate } from '@hayzo/arabic/date'

parseNumber('١٬٢٥٠٫٥٠').canonical        // '1250.50'
parseNumber('1,250').suggestions         // 1.250 or 1250: it asks, it does not guess

matchText('فاطمة أحمد', 'فاطمه احمد').match  // true, and the stored name is untouched

const order = { one: 'طلب واحد', two: 'طلبان', few: 'طلبات', many: 'طلبًا', other: 'طلب' }
counted(3, order)                        // 3 طلبات
counted(11, order)                       // 11 طلبًا

formatDate('2026-12-24', { calendar: 'islamic-umalqura' })  // 15 رجب 1448 هـ
amountInWords(money(125050, 'EGP'))      // ألف ومائتان وخمسون جنيهًا مصريًا وخمسون قرشًا
```

```tsx
import { CurrencyField, ExperienceScope } from '@hayzo/react'

<ExperienceScope>
  <CurrencyField label="المبلغ المدفوع" currency="EGP" />
</ExperienceScope>
```

<div dir="rtl" lang="ar">

بلا إعداد تحصل على خانة عربية من اليمين إلى اليسار، تقبل الأرقام العربية واللاتينية واللصق من المحادثات، وتعيد قيمة واحدة مضبوطة.

### ما الذي يبقى بعد «دعم RTL»؟

| المشكلة | ما نفعله |
|---|---|
| <span dir="ltr">`1,250`</span> قد تعني 1.25 أو 1250 | نعيد الاحتمالين ونسأل. أما <span dir="ltr">`1,250.50`</span> فلا تحتمل غير معنى واحد، فتُقرأ |
| رقم هاتف بأرقام عربية تنعكس مجموعاته على الشاشة | نعزل المجموعات، فيُرسم كما كُتب |
| «من ١٠-٢٠ طلبًا»: أين تقع العشرة؟ | على اليمين، في كل المكوّنات ([القرار](docs/adr/0013-a-range-starts-from-the-right.md)) |
| اسم منتج لاتيني داخل جملة عربية | يبقى وحدة واحدة مرتبة |
| «فاطمه» و«احمد» و«عبدالرحمن» في البحث | يجدون «فاطمة» و«أحمد» و«عبد الرحمن» |
| ست صيغ للجمع، لا صيغتان | طلب واحد، طلبان، ٣ طلبات، ١١ طلبًا، ١٠٠ طلب |
| التاريخ الهجري | طريقة عرض. المخزَّن تاريخ ISO واحد |
| تشكيل مقصوص وحروف مفصولة | ارتفاع سطر محسوب من الخط نفسه، وبلا مباعدة بين الحروف |

القائمة الكاملة: [88 مشكلة و355 حالة](docs/arabic/BLIND_SPOTS.md) تصلح لاختبار أي مكتبة، لا مكتبتنا وحدها.

### ابدأ

تحتاج إلى Node 22 وpnpm 10.

</div>

```bash
git clone https://github.com/KareemQabil/hayzoUI.git
cd hayzoUI
pnpm install
pnpm dev
```

<div dir="rtl" lang="ar">

**افحص موقعك أنت،** مهما كانت مكتبته. الأول يقرأ الكود، والثاني يستخدم الموقع كما يستخدمه من يكتب العربية:

</div>

```bash
node packages/audit/bin/hayzo-audit.mjs path/to/project --lang ar
pnpm exec playwright-core install chromium
node packages/probe/bin/hayzo-probe.mjs http://localhost:3000 --html report.html
```

<div dir="rtl" lang="ar">

**جرّب الحزم في مشروعك** قبل نشرها: ابنِها واحزمها، ثم ثبّت ملفات <span dir="ltr">`.tgz`</span> من المجلد الذي تحدده.

</div>

```bash
node scripts/release/build.mjs
node scripts/release/pack.mjs --out ../hayzo-packages
```

<div dir="rtl" lang="ar">

### الحزم

| الحزمة | ما هي |
|---|---|
| <span dir="ltr">[`@hayzo/arabic`](packages/arabic/README.md)</span> | اللغة والبيانات، بلا DOM ولا اعتماديات |
| <span dir="ltr">[`@hayzo/headless`](packages/headless/README.md)</span> | سلوك المكوّنات، بلا إطار عمل |
| <span dir="ltr">[`@hayzo/tokens`](packages/tokens/README.md)</span> | محرّك رموز التصميم |
| <span dir="ltr">[`@hayzo/styles`](packages/styles/README.md)</span> | الأنماط والسياقات والخطوط ووصفات CSS |
| <span dir="ltr">[`@hayzo/experience`](packages/experience/README.md)</span> | وصف المهمة وتركيبها وفحصها |
| <span dir="ltr">[`@hayzo/react`](packages/react/README.md)</span> | المكوّنات والخطّافات |
| <span dir="ltr">[`@hayzo/audit`](packages/audit/README.md)</span> | يقرأ كود مشروعك ويشير إلى عيوب العربية |
| <span dir="ltr">[`@hayzo/probe`](packages/probe/README.md)</span> | يستخدم موقعك في متصفح ويثبت العيب بصورة |

الاعتماد في اتجاه واحد: لا تعرف حزمة اللغة شيئًا عن React، ولا يعرف السلوك شيئًا عن الشكل. الشرح في [المعمارية](ARCHITECTURE.md).

### الحالة

| | |
|---|---|
| **جُرّب** | اختبارات وحدة لكل حزمة. الموقع، ومشروعان نظيفان بـVite وNext، على Chromium وFirefox وWebKit. فحص آلي لإمكانية الوصول |
| **لم يُجرَّب** | قارئ شاشة مع إنسان، وهاتف حقيقي، وطابعة إيصالات حقيقية |
| **البلدان** | مصر والسعودية. ما عداهما يُعلَن غير مدعوم، ولا يُخمَّن |
| **يحتاج إلى مراجعة** | الصياغة العربية للرسائل، والبنود التي تنتظر رأي لغوي |

الأرقام والأحجام والمتصفحات في [صفحة الحالة](docs/STATUS.md)، وهي مولَّدة من نتائج مسجّلة. والخطوات التالية في [خارطة الطريق](ROADMAP.md).

### شارك

لا يلزم أن تكون مطوّرًا. نحتاج إلى من يجرّب قارئ شاشة بالعربية، ومن يتحقق من معلومة عن بلده، ومن يصف ما يحدث فعلًا عند الكاشير.

- **أول مساهمة:** [دليل المساهمة](CONTRIBUTING.md)، ثم مسألة عليها [`good first issue`](https://github.com/KareemQabil/hayzoUI/labels/good%20first%20issue).
- **وجدت خللًا؟** [افتح مسألة](https://github.com/KareemQabil/hayzoUI/issues/new/choose) بأصغر مدخل يُظهره.
- **سؤال أو فكرة؟** [النقاشات](https://github.com/KareemQabil/hayzoUI/discussions).
- **ثغرة؟** [أبلغ عنها على نحو خاص](SECURITY.md).

المزيد: [الرؤية](VISION.md) · [المعمارية](ARCHITECTURE.md) · [القرارات](docs/adr/README.md) · [الحوكمة](GOVERNANCE.md) · [سياسة الذكاء الاصطناعي](AI_POLICY.md) · [مسرد المصطلحات](docs/GLOSSARY.md) · [سجل التغييرات](CHANGELOG.md)

هذا الملف بلغتين، وبقية الوثائق بالعربية، والكود بالإنجليزية ([السبب](docs/adr/0010-arabic-is-the-language-of-the-repository.md)).

### الرخصة

الكود برخصة [MIT](LICENSE)، وخط Hayzo Display برخصته في [مجلده](design/typeface/README.md)، و[تحميله من هنا](public/downloads/hayzo-display.zip). وللاسم والشعار [سياسة مستقلة](TRADEMARKS.md).

### كل ما في المستودع

<details>
<summary><b><span dir="ltr"><code>@hayzo/arabic</code></span> — اللغة والبيانات</b></summary>

| الوحدة | ما تفعله | أهم الصادرات |
|---|---|---|
| <span dir="ltr">[`number`](packages/arabic/src/number/README.md)</span> | يقرأ الأعداد الصحيحة والعشرية والنسب بأي أرقام، ويعرضها، ويحسبها بلا أعداد عائمة | `parseNumber`، `formatNumber`، `decimal`، `roundDecimal` |
| <span dir="ltr">[`money`](packages/arabic/src/money/README.md)</span> | المبالغ على وحدات صغرى صحيحة: قراءة وعرض وضريبة وتوزيع وتفقيط | `parseMoney`، `formatMoney`، `splitTax`، `allocate`، `amountInWords` |
| <span dir="ltr">[`quantity`](packages/arabic/src/quantity/README.md)</span> | الكمية كما تُقال: «خمسة ونص كيلو»، «نص دستة» | `parseQuantity`، `findQuantities`، `toSpeech` |
| <span dir="ltr">[`phone`](packages/arabic/src/phone/README.md)</span> | هواتف مصر والسعودية بحسب خطط الترقيم، مع تنسيق أثناء الكتابة | `parsePhone`، `formatPhone`، `formatPhonePartial` |
| <span dir="ltr">[`iban`](packages/arabic/src/iban/README.md)</span> | بنية IBAN وأرقام التحقق، لا وجود الحساب | `validateIban`، `formatIban` |
| <span dir="ltr">[`date`](packages/arabic/src/date/README.md)</span> | تواريخ ISO بالتقويمين الميلادي وأم القرى: قراءة وعرض وحساب وبداية أسبوع | `formatDate`، `parseDateText`، `toHijri`، `fromHijri` |
| <span dir="ltr">[`plural`](packages/arabic/src/plural/README.md)</span> | صيغ الجمع الست والعدد مع معدوده | `counted`، `selectPlural`، `pluralCategory` |
| <span dir="ltr">[`list`](packages/arabic/src/list/README.md)</span> | يصل العناصر بالواو أو «أو»، ويعزل كل عنصر | `formatList`، `listParts` |
| <span dir="ltr">[`messages`](packages/arabic/src/messages/README.md)</span> | رموز الأخطاء جملًا بالعربية والإنجليزية، ورسائل تعرّفها أنت | `defineMessages`، `formatMessage` |
| <span dir="ltr">[`names`](packages/arabic/src/names/README.md)</span> | الأسماء: تقسيمها ومطابقتها واختصارها، من دون تعديل المخزَّن | `splitName`، `normalizeNameForMatch`، `initials` |
| <span dir="ltr">[`identity`](packages/arabic/src/identity/README.md)</span> | هل هذا العميل مسجَّل من قبل؟ حكم مع أسبابه، واقتراح لا دمج | `compareIdentity`، `findDuplicates`، `suggestMerge` |
| <span dir="ltr">[`extract`](packages/arabic/src/extract/README.md)</span> | رسالة ملصوقة تصير خانات، ومع كل قيمة الكلمات التي أثبتتها | `extractFields` |
| <span dir="ltr">[`text`](packages/arabic/src/text/README.md)</span> | اتجاه النص من محتواه، حتى أثناء وصوله تدريجيًا، وقصّ لا يكسر الحروف | `detectDirection`، `createStreamDirection`، `truncate` |
| <span dir="ltr">[`bidi`](packages/arabic/src/bidi/README.md)</span> | خوارزمية UAX #9: المستويات والترتيب المرئي والعزل وكشف الأرقام المعكوسة | `resolveLevels`، `visualOrder`، `isolate`، `detectReorderedDigitGroups` |
| <span dir="ltr">[`security`](packages/arabic/src/security/README.md)</span> | ما يخفيه النص: محارف الاتجاه والمحارف الخفية والأرقام المخلوطة | `scanText`، `sanitizeForDisplay` |
| <span dir="ltr">[`shaping`](packages/arabic/src/shaping/README.md)</span> | أشكال الحروف للأجهزة التي لا تعرف العربية. ليست لنص الشاشة | `prepareForDumbDisplay`، `shapeArabic` |
| <span dir="ltr">[`escpos`](packages/arabic/src/escpos/README.md)</span> | إيصال حراري: مجاميع مضبوطة وأسطر بعرض ثابت وبايتات للطابعة | `receiptTotals`، `renderReceiptText`، `encodeEscPos` |

ومن جذر الحزمة: البحث (`matchText`، `createSearchIndex`، `compareArabic`)، وتقسيم النص المختلط (`scriptRuns`)، والأرقام (`normalizeDigits`، `toDisplayDigits`).

</details>

<details>
<summary><b><span dir="ltr"><code>@hayzo/headless</code></span> — السلوك</b></summary>

| الوحدة | ما تفعله | أهم الصادرات |
|---|---|---|
| <span dir="ltr">[`numeric-input`](packages/headless/src/numeric-input/README.md)</span> | محرّك كل خانة رقمية: يحفظ ما كُتب، ويتابع القيمة والمؤشر | `createNumericInput`، `sanitizeNumericPaste` |
| <span dir="ltr">[`otp`](packages/headless/src/otp/README.md)</span> | خانات رمز التحقق بأي أرقام، مع اللصق | `createOtp`، `otpReducer` |
| <span dir="ltr">[`form`](packages/headless/src/form/README.md)</span> | حالة النموذج والتحقق من حقوله | `createFormStore` |
| <span dir="ltr">[`collection`](packages/headless/src/collection/README.md)</span> | سجل مرتب للعناصر وشجرتها | `createCollection` |
| <span dir="ltr">[`selection`](packages/headless/src/selection/README.md)</span> | تحديد مفرد ومتعدد ونطاقي | `selectionReducer`، `isSelected` |
| <span dir="ltr">[`keyboard`](packages/headless/src/keyboard/README.md)</span> | المفاتيح حركات منطقية بحسب الاتجاه | `listKeyAction`، `gridKeyAction` |
| <span dir="ltr">[`typeahead`](packages/headless/src/typeahead/README.md)</span> | الوصول إلى عنصر بكتابة أوله، بتسامح عربي | `createTypeahead` |
| <span dir="ltr">[`listbox`](packages/headless/src/listbox/README.md)</span> | آلة حالة القوائم وحقل الاختيار | `listboxReducer`، `createListbox` |
| <span dir="ltr">[`combobox`](packages/headless/src/combobox/README.md)</span> | آلة حالة الحقل القابل للبحث | `comboboxReducer`، `createCombobox` |
| <span dir="ltr">[`menu`](packages/headless/src/menu/README.md)</span> | القوائم المنسدلة والفرعية وقوائم السياق | `menuReducer`، `createMenu` |
| <span dir="ltr">[`tree`](packages/headless/src/tree/README.md)</span> | العرض الشجري | `treeReducer`، `createTree` |
| <span dir="ltr">[`disclosure`](packages/headless/src/disclosure/README.md)</span> | الأكورديون والألسنة | `disclosureReducer`، `tabsReducer` |
| <span dir="ltr">[`calendar`](packages/headless/src/calendar/README.md)</span> | شبكة الشهر ومنتقي التاريخ والمدى | `monthGrid`، `calendarReducer` |
| <span dir="ltr">[`range`](packages/headless/src/range/README.md)</span> | حساب المنزلق بمقبض أو أكثر | `createRange` |
| <span dir="ltr">[`table`](packages/headless/src/table/README.md)</span> | ترتيب وتصفية وتجميع ومجاميع وتثبيت أعمدة | `createTableModel`، `serializeTableState` |
| <span dir="ltr">[`virtual`](packages/headless/src/virtual/README.md)</span> | النافذة المرئية من قائمة طويلة | `computeWindow`، `scrollToIndex` |
| <span dir="ltr">[`pagination`](packages/headless/src/pagination/README.md)</span> | نموذج ترقيم الصفحات | `paginate` |
| <span dir="ltr">[`stepper`](packages/headless/src/stepper/README.md)</span> | خطوات المعالج وما يمنع التقدم | `createStepper`، `stepperReducer` |
| <span dir="ltr">[`toast`](packages/headless/src/toast/README.md)</span> | طابور التنبيهات وأولوياتها ومددها | `createToaster`، `toastReducer` |
| <span dir="ltr">[`trace`](packages/headless/src/trace/README.md)</span> | رقم يشرح نفسه: من أين جاء، ومن غيّره، وبكم | `createTrace`، `step`، `diff` |
| <span dir="ltr">[`fit`](packages/headless/src/fit/README.md)</span> | عبارة أقصر كاملة بدل عبارة مقصوصة | `fitText`، `fitGroup` |

</details>

<details>
<summary><b><span dir="ltr"><code>@hayzo/react</code></span> — المكوّنات</b></summary>

| العائلة | المكوّنات |
|---|---|
| الإجراءات | `Button`، `IconButton`، `Link`، `SegmentedControl` |
| خانات النص والأرقام | `TextField`، `TextArea`، `SearchField`، `NumberField`، `CurrencyField`، `PercentField`، `QuantityField`، `PhoneField`، `IbanField`، `OtpField` |
| الاختيار | `Checkbox`، `RadioGroup`، `Switch`، `Select`، `Listbox`، `Combobox`، `Slider`، `RangeSlider` |
| التاريخ | `Calendar`، `RangeCalendar`، `DateField`، `DatePicker`، `DateRangePicker` |
| النماذج | `Form`، `FormField`، `FormSummary`، `FormSubmit` |
| القوائم والطبقات | `DropdownMenu`، `ContextMenu`، `Popover`، `Tooltip`، `Dialog`، `Drawer` |
| التنقل والبنية | `Tabs`، `Accordion`، `TreeView`، `Breadcrumb`، `Pagination`، `Stepper`، `Separator` |
| البيانات | `Table`، `DataGrid` |
| الحالة والتنبيه | `Alert`، `InlineMessage`، `ToastProvider`، `Badge`، `Progress`، `Spinner`، `Skeleton`، `EmptyState` |
| النص | `Text`، `Heading`، `AutoText`، `Num`، `AmountText`، `DateText`، `Counted`، `Highlight`، `LtrIsland`، `Kbd`، `Icon` |
| نقطة البيع | `OrderLine`، `OrderSummary`، `TaxSummary`، `NumericKeypad`، `AmountInWords`، `Receipt` |
| المحادثة | `ChatThread`، `ChatMessage`، `StreamingText`، `MarkdownMessage`، `PromptInput` |

كلها داخل `ExperienceScope`، وهو الذي يحمل اللغة والاتجاه والأرقام والتقويم والكثافة والنمط. ولأغلب المكوّنات خطّاف مقابل (`useCurrencyField` مثلًا) لمن يريد السلوك مع شكله هو. وأمثلة حية لكل مكوّن في [الموقع](https://hayzoui.vercel.app/#/site/components).

</details>

<details>
<summary><b><span dir="ltr"><code>@hayzo/tokens</code></span> — رموز التصميم</b></summary>

| الوحدة | ما تفعله | أهم الصادرات |
|---|---|---|
| <span dir="ltr">[`engine`](packages/tokens/src/engine/README.md)</span> | طبقات الرموز بترتيب ثابت، وصلاحية لكل طبقة، ومصدر كل قيمة، ومتغيرات CSS | `resolveTokens`، `createTokenTrace`، `generateCssVariables` |
| <span dir="ltr">[`color`](packages/tokens/src/color/README.md)</span> | تباين WCAG وضبط اللون عليه | `contrastRatio`، `adjustToContrast` |
| <span dir="ltr">[`foundations`](packages/tokens/src/foundations/)</span> | عقود السياق والأنماط والعلامات، وخطة تجمعها | `resolveContextLayers`، `resolveExperiencePlan` |
| <span dir="ltr">[`integration`](packages/tokens/src/integration/README.md)</span> | يصل الخطة بالمحرّك | `resolveExperienceTokens` |

</details>

<details>
<summary><b><span dir="ltr"><code>@hayzo/styles</code></span> — الأنماط والخطوط</b></summary>

| الوحدة | ما تفعله | أهم الصادرات |
|---|---|---|
| <span dir="ltr">[`styles`](packages/styles/README.md)</span> | ثلاثة أنماط بصرية (quiet وeditorial وsoft)، وثلاثة سياقات (POS وERP وSaaS)، والفاتح والداكن والتباين العالي، وعلامتك من لون واحد | `resolveExperienceStyle`، `defineBrand` |
| <span dir="ltr">[`typography`](packages/styles/src/typography/README.md)</span> | ارتفاع سطر محسوب من قياسات الخط نفسه، فلا يُقص التشكيل | `safeLineHeight` |

</details>

<details>
<summary><b><span dir="ltr"><code>@hayzo/experience</code></span> — وصف التجربة</b></summary>

| الوحدة | ما تفعله | أهم الصادرات |
|---|---|---|
| <span dir="ltr">[`task`](packages/experience/src/task/README.md)</span> | وصف المهمة: ما المعلومات، وما الإجراءات، وما خطورتها | `defineTask`، `validateTask` |
| <span dir="ltr">[`grammar`](packages/experience/src/grammar/README.md)</span> | ثلاث طرق لتركيب المهمة نفسها على الشاشة | `compose`، `operatorDense`، `touchGuided`، `balancedResponsive` |
| <span dir="ltr">[`check`](packages/experience/src/check/README.md)</span> | هل خالف التخطيط قاعدة؟ وهل التجربتان متكافئتان؟ | `checkExperience`، `checkEquivalence` |
| <span dir="ltr">[`explain`](packages/experience/src/explain/README.md)</span> | لماذا هذا العنصر هنا؟ | `explain` |
| <span dir="ltr">[`hierarchy`](packages/experience/src/hierarchy/README.md)</span> | درجة إبراز كل عنصر أدوارًا مجردة | `treatmentOf` |
| <span dir="ltr">[`rules`](packages/experience/src/rules/README.md)</span> | فهرس القواعد | `rulesOfGrammar` |
| <span dir="ltr">[`tasks`](packages/experience/src/tasks/README.md)</span> | مهام جاهزة: إتمام البيع، وإقفال الوردية، وكشف العميل | `posCheckout`، `posShiftClose`، `erpCustomerLedger` |

</details>

<details>
<summary><b><span dir="ltr"><code>@hayzo/audit</code></span> و<span dir="ltr"><code>@hayzo/probe</code></span> — الفحص</b></summary>

| الأداة | كيف تعمل | ما تخرجه |
|---|---|---|
| <span dir="ltr">[`audit`](packages/audit/README.md)</span> | تقرأ الكود وحده، بأي تقنية، بلا شبكة. 51 قاعدة في CSS وTailwind والأرقام والتواريخ والجمع والاتجاه والأيقونات | نص أو JSON أو SARIF، وإصلاح آلي للتحويلات المؤكدة في CSS |
| <span dir="ltr">[`probe`](packages/probe/README.md)</span> | تفتح الموقع في Chromium، وتكتب وتلصق وتبحث وتقيس. لا ترسل نماذج، ولا تضغط حفظًا ولا دفعًا ولا حذفًا | تقرير بصورة لكل عيب، وملخص إصلاح يفهمه مطوّر أو وكيل برمجة |

</details>

<details>
<summary><b>ما عدا الحزم</b></summary>

| المسار | ما فيه |
|---|---|
| <span dir="ltr">[`src/site/`](src/site/)</span> | موقع العرض |
| <span dir="ltr">[`src/pages/`](src/pages/)</span> | مختبرات المكوّنات وبيئة العمل |
| <span dir="ltr">[`src/system/`](src/system/)</span> | المكوّنات المرجعية القديمة، تبقى حتى يثبت بديل كل منها |
| <span dir="ltr">[`e2e/`](e2e/)</span> | اختبارات Chromium وFirefox وWebKit، ومشاريع Node وVite وNext نظيفة |
| <span dir="ltr">[`bench/`](bench/)</span> | تجربة قارنت كودًا مولَّدًا آليًا بالمكتبة، ونتيجتها كما خرجت |
| <span dir="ltr">[`knowledge/`](knowledge/)</span> | البيانات المستوردة ومصادرها ومولّد الجداول |
| <span dir="ltr">[`design/typeface/`](design/typeface/)</span> | خط Hayzo Display: المصدر والملفات والفحوص |
| <span dir="ltr">[`design/brand/`](design/brand/)</span> | الشعار وقواعد استعماله |
| <span dir="ltr">[`docs/arabic/`](docs/arabic/)</span> | 88 مشكلة عربية و355 حالة، قابلة للاستعمال في أي مكتبة |
| <span dir="ltr">[`docs/adr/`](docs/adr/)</span> | سجلات القرارات |
| <span dir="ltr">[`docs/api/`](docs/api/)</span> | الواجهة العامة لكل حزمة، مولَّدة |
| <span dir="ltr">[`scripts/`](scripts/)</span> | الفحوص والبناء والإصدار |

</details>

</div>

---

## English

You write `dir="rtl"` and the page flips. Then someone pastes `١٬٢٥٠٫٥٠` and it becomes `NaN`, searches for «فاطمه» and does not find «فاطمة», and a phone number shows its groups in reverse. hayzoUI deals with what is left after mirroring: numbers and money, mixed-direction text, search, plurals, the Hijri calendar and typography.

Take one package and keep your current library (shadcn/ui, MUI, Ant Design), or build on the full component set.

> **The project is in alpha.** It is not on npm yet and we do not recommend it for production. What works and what has not been tried is on the [status page](docs/STATUS.md) (in Arabic).

The [quick look](#نظرة-سريعة) above shows real output; a test runs it as written.

### What is left after "RTL support"

| Problem | What we do |
|---|---|
| `1,250` may mean 1.25 or 1250 | Return both readings and ask. `1,250.50` has only one meaning, so it is read |
| A phone number in Arabic digits shows its groups reversed | Isolate the groups, so it is drawn as written |
| «من ١٠-٢٠ طلبًا»: which side is the ten on? | The right, in every component ([decision](docs/adr/0013-a-range-starts-from-the-right.md)) |
| A Latin product name inside an Arabic sentence | Stays one ordered unit |
| Searching «فاطمه», «احمد», «عبدالرحمن» | Finds «فاطمة», «أحمد», «عبد الرحمن» |
| Six plural forms, not two | طلب واحد، طلبان، ٣ طلبات، ١١ طلبًا، ١٠٠ طلب |
| Hijri dates | A way of showing a date. One ISO date is stored |
| Clipped vowel marks, broken joins | Line height worked out from the font itself, no letter-spacing |

The full list, [88 problems and 355 cases](docs/arabic/BLIND_SPOTS.md), can test any library, not only ours.

### Get started

You need Node 22 and pnpm 10.

```bash
git clone https://github.com/KareemQabil/hayzoUI.git
cd hayzoUI
pnpm install
pnpm dev
```

**Check your own site,** whatever it is built with. The first tool reads the code; the second uses the site the way someone who writes Arabic would:

```bash
node packages/audit/bin/hayzo-audit.mjs path/to/project
pnpm exec playwright-core install chromium
node packages/probe/bin/hayzo-probe.mjs http://localhost:3000 --lang en --html report.html
```

**Try the packages in your project** before they are published: build and pack them, then install the `.tgz` files from the folder you name.

```bash
node scripts/release/build.mjs
node scripts/release/pack.mjs --out ../hayzo-packages
```

### Packages

| Package | What it is |
|---|---|
| [`@hayzo/arabic`](packages/arabic/README.md) | Language and data. No DOM, no dependencies |
| [`@hayzo/headless`](packages/headless/README.md) | Component behaviour, framework-free |
| [`@hayzo/tokens`](packages/tokens/README.md) | The design-token engine |
| [`@hayzo/styles`](packages/styles/README.md) | Visual systems, contexts, typography, CSS recipes |
| [`@hayzo/experience`](packages/experience/README.md) | Describe a task, lay it out, check it |
| [`@hayzo/react`](packages/react/README.md) | Components and hooks |
| [`@hayzo/audit`](packages/audit/README.md) | Reads your code and points at Arabic defects |
| [`@hayzo/probe`](packages/probe/README.md) | Uses your site in a browser and proves the defect with a picture |

Dependencies go one way: the language package knows nothing about React, and behaviour knows nothing about looks. See [Architecture](ARCHITECTURE.md).

### Status

| | |
|---|---|
| **Tried** | Unit tests for every package. The site and clean Vite and Next projects on Chromium, Firefox and WebKit. Automated accessibility checks |
| **Not tried** | A screen reader with a person, a real phone, a real receipt printer |
| **Countries** | Egypt and Saudi Arabia. Anything else is reported as unsupported, not guessed |
| **Needs review** | The Arabic wording of messages, and the entries waiting for a linguist |

Numbers, sizes and browsers are on the [status page](docs/STATUS.md), generated from recorded runs. What comes next is on the [roadmap](ROADMAP.md).

### Contribute

You do not have to be a developer. We need people who can try a screen reader in Arabic, check a fact about their country, or describe what really happens at a till.

- **First contribution:** the [contributing guide](CONTRIBUTING.md), then an issue labelled [`good first issue`](https://github.com/KareemQabil/hayzoUI/labels/good%20first%20issue).
- **Found a defect?** [Open an issue](https://github.com/KareemQabil/hayzoUI/issues/new/choose) with the smallest input that shows it, in Arabic or English.
- **A question or an idea?** [Discussions](https://github.com/KareemQabil/hayzoUI/discussions).
- **A vulnerability?** [Report it privately](SECURITY.md).

More: [Vision](VISION.md) · [Architecture](ARCHITECTURE.md) · [Decisions](docs/adr/README.md) · [Governance](GOVERNANCE.md) · [AI policy](AI_POLICY.md) · [Glossary](docs/GLOSSARY.md) · [Changelog](CHANGELOG.md)

This file is bilingual, the other documents are in Arabic, and the code is in English ([why](docs/adr/0010-arabic-is-the-language-of-the-repository.md)).

### Licence

Code is [MIT](LICENSE); the Hayzo Display typeface has its licence in [its folder](design/typeface/README.md) and can be [downloaded here](public/downloads/hayzo-display.zip). The name and logo have a [separate policy](TRADEMARKS.md).

### Everything in the repository

<details>
<summary><b><code>@hayzo/arabic</code> — language and data</b></summary>

| Module | What it does | Main exports |
|---|---|---|
| [`number`](packages/arabic/src/number/README.md) | Reads integers, decimals and percentages in any digits, formats them, and calculates without floats | `parseNumber`, `formatNumber`, `decimal`, `roundDecimal` |
| [`money`](packages/arabic/src/money/README.md) | Money on integer minor units: reading, display, tax, allocation, amounts in words | `parseMoney`, `formatMoney`, `splitTax`, `allocate`, `amountInWords` |
| [`quantity`](packages/arabic/src/quantity/README.md) | Quantities as people say them: «خمسة ونص كيلو», «نص دستة» | `parseQuantity`, `findQuantities`, `toSpeech` |
| [`phone`](packages/arabic/src/phone/README.md) | Egyptian and Saudi phone numbers from their numbering plans, with as-you-type formatting | `parsePhone`, `formatPhone`, `formatPhonePartial` |
| [`iban`](packages/arabic/src/iban/README.md) | IBAN structure and check digits, not whether the account exists | `validateIban`, `formatIban` |
| [`date`](packages/arabic/src/date/README.md) | ISO dates in the Gregorian and Umm al-Qura calendars: reading, display, arithmetic, week start | `formatDate`, `parseDateText`, `toHijri`, `fromHijri` |
| [`plural`](packages/arabic/src/plural/README.md) | The six plural forms and the counted noun | `counted`, `selectPlural`, `pluralCategory` |
| [`list`](packages/arabic/src/list/README.md) | Joins items with "and" or "or", each isolated | `formatList`, `listParts` |
| [`messages`](packages/arabic/src/messages/README.md) | Error codes as Arabic and English sentences, and messages you define | `defineMessages`, `formatMessage` |
| [`names`](packages/arabic/src/names/README.md) | People's names: splitting, matching and initials, never changing what is stored | `splitName`, `normalizeNameForMatch`, `initials` |
| [`identity`](packages/arabic/src/identity/README.md) | Is this customer already on file? A verdict with its reasons; a suggestion, never a merge | `compareIdentity`, `findDuplicates`, `suggestMerge` |
| [`extract`](packages/arabic/src/extract/README.md) | A pasted message as fields, each with the words that prove it | `extractFields` |
| [`text`](packages/arabic/src/text/README.md) | Direction from content, also while it streams, and truncation that never splits a letter | `detectDirection`, `createStreamDirection`, `truncate` |
| [`bidi`](packages/arabic/src/bidi/README.md) | The UAX #9 algorithm: levels, visual order, isolation, reversed-number detection | `resolveLevels`, `visualOrder`, `isolate`, `detectReorderedDigitGroups` |
| [`security`](packages/arabic/src/security/README.md) | What a string hides: direction controls, invisible characters, mixed digits | `scanText`, `sanitizeForDisplay` |
| [`shaping`](packages/arabic/src/shaping/README.md) | Letter shapes for devices that do not know Arabic. Not for on-screen text | `prepareForDumbDisplay`, `shapeArabic` |
| [`escpos`](packages/arabic/src/escpos/README.md) | Thermal receipts: exact totals, fixed-width lines, printer bytes | `receiptTotals`, `renderReceiptText`, `encodeEscPos` |

From the package root: search (`matchText`, `createSearchIndex`, `compareArabic`), mixed-direction text (`scriptRuns`) and digits (`normalizeDigits`, `toDisplayDigits`).

</details>

<details>
<summary><b><code>@hayzo/headless</code> — behaviour</b></summary>

| Module | What it does | Main exports |
|---|---|---|
| [`numeric-input`](packages/headless/src/numeric-input/README.md) | Behind every numeric field: keeps what was typed, tracks the value and the caret | `createNumericInput`, `sanitizeNumericPaste` |
| [`otp`](packages/headless/src/otp/README.md) | One-time code cells in any digits, with paste | `createOtp`, `otpReducer` |
| [`form`](packages/headless/src/form/README.md) | Form state and validation | `createFormStore` |
| [`collection`](packages/headless/src/collection/README.md) | An ordered registry of items and their tree | `createCollection` |
| [`selection`](packages/headless/src/selection/README.md) | Single, multiple and range selection | `selectionReducer`, `isSelected` |
| [`keyboard`](packages/headless/src/keyboard/README.md) | Keys as logical moves, aware of direction | `listKeyAction`, `gridKeyAction` |
| [`typeahead`](packages/headless/src/typeahead/README.md) | Type to reach an item, tolerant of Arabic spelling | `createTypeahead` |
| [`listbox`](packages/headless/src/listbox/README.md) | The state machine of lists and selects | `listboxReducer`, `createListbox` |
| [`combobox`](packages/headless/src/combobox/README.md) | The state machine of searchable fields | `comboboxReducer`, `createCombobox` |
| [`menu`](packages/headless/src/menu/README.md) | Dropdown, nested and context menus | `menuReducer`, `createMenu` |
| [`tree`](packages/headless/src/tree/README.md) | Tree views | `treeReducer`, `createTree` |
| [`disclosure`](packages/headless/src/disclosure/README.md) | Accordions and tabs | `disclosureReducer`, `tabsReducer` |
| [`calendar`](packages/headless/src/calendar/README.md) | The month grid, date and range picking | `monthGrid`, `calendarReducer` |
| [`range`](packages/headless/src/range/README.md) | Slider maths for one or more thumbs | `createRange` |
| [`table`](packages/headless/src/table/README.md) | Sorting, filtering, grouping, totals, pinned columns | `createTableModel`, `serializeTableState` |
| [`virtual`](packages/headless/src/virtual/README.md) | The visible window of a long list | `computeWindow`, `scrollToIndex` |
| [`pagination`](packages/headless/src/pagination/README.md) | The pagination model | `paginate` |
| [`stepper`](packages/headless/src/stepper/README.md) | Wizard steps and what blocks progress | `createStepper`, `stepperReducer` |
| [`toast`](packages/headless/src/toast/README.md) | The toast queue, priorities and timing | `createToaster`, `toastReducer` |
| [`trace`](packages/headless/src/trace/README.md) | A number that explains itself: where it came from, who changed it, by how much | `createTrace`, `step`, `diff` |
| [`fit`](packages/headless/src/fit/README.md) | A shorter whole phrase in place of a cut one | `fitText`, `fitGroup` |

</details>

<details>
<summary><b><code>@hayzo/react</code> — components</b></summary>

| Family | Components |
|---|---|
| Actions | `Button`, `IconButton`, `Link`, `SegmentedControl` |
| Text and number fields | `TextField`, `TextArea`, `SearchField`, `NumberField`, `CurrencyField`, `PercentField`, `QuantityField`, `PhoneField`, `IbanField`, `OtpField` |
| Choice | `Checkbox`, `RadioGroup`, `Switch`, `Select`, `Listbox`, `Combobox`, `Slider`, `RangeSlider` |
| Dates | `Calendar`, `RangeCalendar`, `DateField`, `DatePicker`, `DateRangePicker` |
| Forms | `Form`, `FormField`, `FormSummary`, `FormSubmit` |
| Menus and overlays | `DropdownMenu`, `ContextMenu`, `Popover`, `Tooltip`, `Dialog`, `Drawer` |
| Navigation and structure | `Tabs`, `Accordion`, `TreeView`, `Breadcrumb`, `Pagination`, `Stepper`, `Separator` |
| Data | `Table`, `DataGrid` |
| Status and feedback | `Alert`, `InlineMessage`, `ToastProvider`, `Badge`, `Progress`, `Spinner`, `Skeleton`, `EmptyState` |
| Text | `Text`, `Heading`, `AutoText`, `Num`, `AmountText`, `DateText`, `Counted`, `Highlight`, `LtrIsland`, `Kbd`, `Icon` |
| Point of sale | `OrderLine`, `OrderSummary`, `TaxSummary`, `NumericKeypad`, `AmountInWords`, `Receipt` |
| Chat | `ChatThread`, `ChatMessage`, `StreamingText`, `MarkdownMessage`, `PromptInput` |

They all render inside `ExperienceScope`, which carries language, direction, numerals, calendar, density and style. Most have a matching hook (`useCurrencyField`, for example) if you want the behaviour with your own look. Live examples are on [the site](https://hayzoui.vercel.app/#/site/components).

</details>

<details>
<summary><b><code>@hayzo/tokens</code> — design tokens</b></summary>

| Module | What it does | Main exports |
|---|---|---|
| [`engine`](packages/tokens/src/engine/README.md) | Token layers in a fixed order, an authority per layer, the source of every value, CSS variables | `resolveTokens`, `createTokenTrace`, `generateCssVariables` |
| [`color`](packages/tokens/src/color/README.md) | WCAG contrast and adjusting a colour to meet it | `contrastRatio`, `adjustToContrast` |
| [`foundations`](packages/tokens/src/foundations/) | Contracts for contexts, visual systems and brands, and the plan that joins them | `resolveContextLayers`, `resolveExperiencePlan` |
| [`integration`](packages/tokens/src/integration/README.md) | Connects the plan to the engine | `resolveExperienceTokens` |

</details>

<details>
<summary><b><code>@hayzo/styles</code> — styles and typography</b></summary>

| Module | What it does | Main exports |
|---|---|---|
| [`styles`](packages/styles/README.md) | Three visual systems (quiet, editorial, soft), three contexts (POS, ERP, SaaS), light, dark and higher contrast, and your brand from one colour | `resolveExperienceStyle`, `defineBrand` |
| [`typography`](packages/styles/src/typography/README.md) | Line height worked out from the font's own metrics, so vowel marks are not clipped | `safeLineHeight` |

</details>

<details>
<summary><b><code>@hayzo/experience</code> — experience as data</b></summary>

| Module | What it does | Main exports |
|---|---|---|
| [`task`](packages/experience/src/task/README.md) | Describes a task: its information, its actions, their risk | `defineTask`, `validateTask` |
| [`grammar`](packages/experience/src/grammar/README.md) | Three ways to lay out the same task | `compose`, `operatorDense`, `touchGuided`, `balancedResponsive` |
| [`check`](packages/experience/src/check/README.md) | Does the layout break a rule? Are two experiences equivalent? | `checkExperience`, `checkEquivalence` |
| [`explain`](packages/experience/src/explain/README.md) | Why is this item here? | `explain` |
| [`hierarchy`](packages/experience/src/hierarchy/README.md) | Emphasis as abstract roles | `treatmentOf` |
| [`rules`](packages/experience/src/rules/README.md) | The rule catalogue | `rulesOfGrammar` |
| [`tasks`](packages/experience/src/tasks/README.md) | Ready tasks: checkout, shift close, customer ledger | `posCheckout`, `posShiftClose`, `erpCustomerLedger` |

</details>

<details>
<summary><b><code>@hayzo/audit</code> and <code>@hayzo/probe</code> — checking</b></summary>

| Tool | How it works | What it gives you |
|---|---|---|
| [`audit`](packages/audit/README.md) | Reads code only, any stack, no network. 51 rules over CSS, Tailwind, numbers, dates, plurals, direction and icons | Text, JSON or SARIF, and automatic fixes for the exact CSS rewrites |
| [`probe`](packages/probe/README.md) | Opens the site in Chromium, then types, pastes, searches and measures. It submits no forms and presses no save, pay or delete button | A report with a picture of each defect, and a fix brief a developer or a coding agent can follow |

</details>

<details>
<summary><b>Outside the packages</b></summary>

| Path | What it holds |
|---|---|
| [`src/site/`](src/site/) | The showcase site |
| [`src/pages/`](src/pages/) | Component labs and the workbench |
| [`src/system/`](src/system/) | Legacy reference components, kept until each has a proven replacement |
| [`e2e/`](e2e/) | Chromium, Firefox and WebKit tests, and clean Node, Vite and Next projects |
| [`bench/`](bench/) | An experiment comparing generated code with the library, results as they came out |
| [`knowledge/`](knowledge/) | Imported data, its sources, and the table compiler |
| [`design/typeface/`](design/typeface/) | The Hayzo Display typeface: sources, files, checks |
| [`design/brand/`](design/brand/) | The logo and how to use it |
| [`docs/arabic/`](docs/arabic/) | 88 Arabic problems with 355 cases, usable by any library |
| [`docs/adr/`](docs/adr/) | Decision records |
| [`docs/api/`](docs/api/) | The public API of every package, generated |
| [`scripts/`](scripts/) | Checks, build, release |

</details>
