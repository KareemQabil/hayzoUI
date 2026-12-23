<div dir="rtl" lang="ar">

# الإشعارات والرخص

ملف مولَّد، لا يُعدَّل باليد. يكتبه <span dir="ltr">`knowledge/tools/notice.mjs`</span> من مصادر كل سجل مستورد (على مستوى الملف، وداخل السجل) ومن الجدول اليدوي <span dir="ltr">`knowledge/tools/licences.json`</span>. إيداع قاعدة المعرفة: `b833d48`.

هذا جرد لمساعدة من يراجع، وليس رأيًا قانونيًا. الرخص مسجَّلة كما كتبها الباحث في قاعدة المعرفة، ولم يتحقق أحد هنا من أن كل رخصة مذكورة هي رخصة مصدرها فعلًا.

## رخصة قاعدة المعرفة نفسها

قاعدة المعرفة برخصة MIT (حقوق النشر 2026 لمساهمي Hayzo)، وفي ملف رخصتها هذه الفقرة عن بيانات الأطراف الأخرى:

</div>

> Data under data/ that was taken from third parties keeps its upstream license; each file names its sources and
> their licenses in `provenance`, and docs/SOURCES.md lists them all.

<div dir="rtl" lang="ar">

أي أن رخصة MIT تغطي ما كتبه المشروع (المخطط، والقواعد، والحالات المؤلَّفة، وإعادة الصياغة)، ولا تغيّر رخصة ما أُخذ من غيره. والجملة الأخيرة غير دقيقة: الوثيقة المذكورة لا تسرد المصادر الموجودة داخل السجلات وحدها. هي مسرودة هنا.

## يحتاج إلى قرار قبل شحن قيمة مشتقة منه

مصادر رخصتها ليست متساهلة بوضوح، أو شروطها غير مسجّلة، وقيم منها تصل أو قد تصل إلى جدول مولَّد داخل حزمة برخصة MIT. القرار للمشرف.

| الرخصة كما سُجّلت | نوعها | مصادر | ملفات | أين | ملاحظة |
|---|---|---:|---:|---|---|
| <span dir="ltr">`CC-BY-SA-4.0`</span> | مشاركة بالمثل | 2 | 23 | <span dir="ltr">`data/currencies`</span> | قائمتا ويكيبيديا للعملات المتداولة (الإنجليزية والعربية): اسم الوحدة الفرعية ونسبتها في 23 عملة، مذكورتان داخل السجلات فقط. كل قيمة منفردة معلومة، لكن مجموعة الأسماء العربية (قرش، هللة، فلس…) هي ما يُشحن في جدول العملات المولَّد. قبل الشحن: تحقَّق من كل اسم من مصدر بنك مركزي أو من CLDR، أو انسب الجدول وانظر في أثر المشاركة بالمثل. |
| <span dir="ltr">`CC-BY-SA-4.0, facts only`</span> | مشاركة بالمثل | 4 | 26 | <span dir="ltr">`data/finance/iban`</span>، <span dir="ltr">`reference/finance/national-id`</span> | مقالات ويكيبيديا عن IBAN وأرقام الهوية الوطنية. مصدر مقارنة لبنية IBAN (21 سجلًا)، ومصدر أساسي لأرقام الهوية (مرجعية فقط). |
| <span dir="ltr">`Facts from the cited documents`</span> | ليست رخصة | 1 | 1 | <span dir="ltr">`data/tokens/reference`</span> | وصف مرجع مقاسات المنصات لنفسه. ليست رخصة؛ انظر مصادر الملف. |
| <span dir="ltr">`GitHub Terms of Service (user content; only facts and our own summaries are kept)`</span> | شروط غير مسجّلة في قاعدة المعرفة | 23 | 23 | <span dir="ltr">`data/field-reports`</span> | مسائل GitHub لـ23 مستودعًا: محتوى مستخدمين. المحفوظ رقم المسألة ورابطها وعنوانها وملخص بصياغتنا. العناوين منقولة بنصها. |
| <span dir="ltr">`Guidance re-expressed; no text copied`</span> | مملوكة، أُخذت منها معلومات فقط | 2 | 1 | <span dir="ltr">`data/icons`</span> | إرشادات Material 1 وApple في قواعد عكس الأيقونات. صفحة Material لم تُقرأ يوم الاسترجاع (استُشهد بها من معرفة سابقة). |
| <span dir="ltr">`LGPL-3.0, facts only`</span> | حقوق متروكة (copyleft) | 1 | 19 | <span dir="ltr">`data/finance/iban`</span> | سجل php-iban: مصدر مقارنة ثالث لبنية IBAN في 19 سجلًا، ومصدر مثال اليمن. ملف بيانات برخصة copyleft؛ ما أُخذ منه معلومات، لكن جدول IBAN المولَّد يُشحن في حزمة MIT. |
| <span dir="ltr">`Official publication; facts only`</span> | شروط غير مسجّلة في قاعدة المعرفة | 3 | 3 | <span dir="ltr">`data/currencies`</span> | مصرف الإمارات المركزي والبنك المركزي السعودي والبنك المركزي العُماني: جملة واحدة عن رمز العملة في ثلاث عملات، داخل السجلات فقط. |
| <span dir="ltr">`Press report; facts only`</span> | شروط غير مسجّلة في قاعدة المعرفة | 1 | 1 | <span dir="ltr">`data/currencies`</span> | تاريخ إطلاق رمز الريال العُماني يستند إلى خبر صحفي لأن صفحة البنك المركزي لم تُفتح يوم الاسترجاع. |
| <span dir="ltr">`Proprietary (facts only)`</span> | مملوكة، أُخذت منها معلومات فقط | 1 | 1 | <span dir="ltr">`data/tokens/reference`</span> | إرشادات Apple للواجهات في مرجع مقاسات المنصات؛ الملف نفسه يقول إن أرقامه استُحضرت من الذاكرة ولم تُعَد قراءتها. |
| <span dir="ltr">`Proprietary (© Apple Inc.; cited and re-expressed, no text kept)`</span> | مملوكة، أُخذت منها معلومات فقط | 1 | 15 | <span dir="ltr">`data/rules`</span> | إرشادات Apple للاتجاه من اليمين إلى اليسار، مستشهد بها في 15 قاعدة. سلامتها تتوقف على أن النص أُعيدت صياغته فعلًا. |
| <span dir="ltr">`Published free of charge by the ISO 4217 Maintenance Agency; codes and minor units recorded as facts`</span> | ليست رخصة | 1 | 25 | <span dir="ltr">`data/currencies`</span> | رموز العملات وعدد الخانات الكسرية. معلومات، والقيم نفسها موجودة في CLDR برخصة Unicode-3.0؛ الأسلم أن يُنسب الجدول المولَّد إلى CLDR. |
| <span dir="ltr">`SWIFT publication, facts only; repository is MIT`</span> | شروط غير مسجّلة في قاعدة المعرفة | 1 | 17 | <span dir="ltr">`data/finance/iban`</span> | سجل IBAN من SWIFT، مقروءًا من نسخة طرف ثالث (الإصدار 96، فبراير 2024). شروط SWIFT نفسها غير مسجّلة، وأمثلة IBAN مأخوذة منه. جدول IBAN المولَّد يُشحن في حزمة. |
| <span dir="ltr">`W3C Document License`</span> | لا تجيز أعمالًا مشتقة من الوثيقة نفسها | 14 | 54 | <span dir="ltr">`data/fixtures`</span>، <span dir="ltr">`data/rules`</span>، <span dir="ltr">`data/tokens/reference`</span> | WCAG 2.2 وalreq ومواصفات CSS ومقالات التدويل. الرخصة لا تجيز أعمالًا مشتقة من الوثائق؛ آمنة ما دام المأخوذ معلومات أُعيدت صياغتها، ولا يُنسخ منها نص. |

## مرجعي فقط، لا يُشحن

مصادر تظهر في <span dir="ltr">`knowledge/reference/`</span> وحده (أبحاث الضرائب والفوترة والهوية). لا يقرؤها أي مولِّد جداول، وليست مشورة قانونية ولا ضريبية ولا ادعاء امتثال.

| الرخصة كما سُجّلت | نوعها | مصادر | ملفات | أين | ملاحظة |
|---|---|---:|---:|---|---|
| <span dir="ltr">`Custom MIT-style licence, facts only`</span> | شروط غير مسجّلة في قاعدة المعرفة | 1 | 1 | <span dir="ltr">`reference/finance/national-id`</span> | MohamedAAbdallah/Egyptian-ID-Validator-Npm: نص رخصة غير قياسي. في المادة المرجعية وحدها، ولا تُشحن. |
| <span dir="ltr">`Government publication, facts only`</span> | شروط غير مسجّلة في قاعدة المعرفة | 22 | 18 | <span dir="ltr">`reference/finance/commercial-register`</span>، <span dir="ltr">`reference/finance/e-invoicing`</span>، <span dir="ltr">`reference/finance/national-id`</span>، <span dir="ltr">`reference/finance/tax-id`</span>، <span dir="ltr">`reference/finance/vat`</span> | منشورات حكومية (ZATCA وETA ووزارة المالية الإماراتية وغيرها) بلا رخصة مذكورة. في المادة المرجعية وحدها، ولا تُشحن. |
| <span dir="ltr">`LGPL-2.1-or-later, facts only`</span> | حقوق متروكة (copyleft) | 1 | 6 | <span dir="ltr">`reference/finance/tax-id`</span>، <span dir="ltr">`reference/finance/vat`</span> | python-stdnum: خوارزميات تحقق أرقام ضريبية أُعيدت صياغتها. في المادة المرجعية وحدها، ولا تُشحن. |
| <span dir="ltr">`OECD terms, facts only`</span> | شروط غير مسجّلة في قاعدة المعرفة | 6 | 12 | <span dir="ltr">`reference/finance/national-id`</span>، <span dir="ltr">`reference/finance/tax-id`</span>، <span dir="ltr">`reference/finance/vat`</span> | أوراق أرقام التعريف الضريبي في بوابة OECD. في المادة المرجعية وحدها، ولا تُشحن. |
| <span dir="ltr">`Proprietary, facts only`</span> | مملوكة، أُخذت منها معلومات فقط | 20 | 18 | <span dir="ltr">`reference/finance/e-invoicing`</span>، <span dir="ltr">`reference/finance/vat`</span> | صفحات PwC وKPMG وKintsugi وComarch. اثنتان قُرئتا عبر ملخص بحث لا الصفحة نفسها. في المادة المرجعية وحدها، ولا تُشحن. |

## متساهلة، بشرط الإشعار

يحمل كل جدول مولَّد منها في رأسه اسم المصدر وإصداره ومعرّف رخصته. نصوص الرخص: [Unicode-3.0](https://www.unicode.org/license.txt)، [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)، [OFL-1.1](https://openfontlicense.org/open-font-license-official-text/)، [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/legalcode)، [CC-BY-SA-4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode)، [W3C-20150513](https://www.w3.org/Consortium/Legal/2015/copyright-software-and-document).

| الرخصة كما سُجّلت | نوعها | مصادر | ملفات | أين | ملاحظة |
|---|---|---:|---:|---|---|
| <span dir="ltr">`Apache-2.0`</span> | رخصة متساهلة | 22 | 130 | <span dir="ltr">`data/calendar/tables`</span>، <span dir="ltr">`data/catalog/universe`</span>، <span dir="ltr">`data/icons`</span>، <span dir="ltr">`data/language/ar`</span>، <span dir="ltr">`data/patterns`</span>، <span dir="ltr">`data/phone`</span>، <span dir="ltr">`data/regions`</span>، <span dir="ltr">`data/tokens/reference`</span> | libphonenumber وICU4C وغيرهما. أي جدول مولَّد منها يحمل إشعار Apache-2.0 واسم المصدر وإصداره. |
| <span dir="ltr">`BSD-3-Clause, facts only`</span> | رخصة متساهلة | 1 | 5 | <span dir="ltr">`reference/finance/national-id`</span> | django-localflavor. مرجعية فقط. |
| <span dir="ltr">`CC-BY-4.0`</span> | تشترط نسبة المصدر | 5 | 26 | <span dir="ltr">`data/rules`</span>، <span dir="ltr">`data/tokens/reference`</span> | معيار HTML وMicrosoft Learn وMaterial 2. تُنسب الصفحة ورابطها حيث تظهر قيمة مأخوذة منها. |
| <span dir="ltr">`ISC`</span> | رخصة متساهلة | 1 | 1 | <span dir="ltr">`data/icons`</span> | أسماء أيقونات Lucide فقط، بلا رسوم. |
| <span dir="ltr">`MIT`</span> | رخصة متساهلة | 55 | 238 | <span dir="ltr">`data/catalog/universe`</span>، <span dir="ltr">`data/finance/iban`</span>، <span dir="ltr">`data/fixtures`</span>، <span dir="ltr">`data/icons`</span>، <span dir="ltr">`data/patterns`</span>، <span dir="ltr">`data/rules`</span>، <span dir="ltr">`data/tokens/reference`</span> | أسماء خصائص ومقاييس وقيم مستخرجة، لا كود. تُذكر الحزمة وإصدارها في رأس أي جدول مولَّد منها. |
| <span dir="ltr">`MIT OR MPL-2.0`</span> | رخصة متساهلة | 1 | 21 | <span dir="ltr">`data/finance/iban`</span> | ibantools، مصدر مقارنة لبنية IBAN. يُؤخذ بشروط MIT. |
| <span dir="ltr">`MIT, facts only`</span> | رخصة متساهلة | 2 | 3 | <span dir="ltr">`reference/finance/national-id`</span> | خوارزميات تحقق أُعيدت صياغتها كمعلومات. مرجعية فقط. |
| <span dir="ltr">`OFL-1.1`</span> | رخصة متساهلة | 32 | 63 | <span dir="ltr">`data/fonts`</span> | قياسات خطوط فقط؛ لا ملفات خطوط في المستودع. توزيع خط نفسه يستلزم نص OFL واسم الخط المحجوز. |
| <span dir="ltr">`Unicode-3.0`</span> | رخصة متساهلة | 8 | 115 | <span dir="ltr">`data/calendar`</span>، <span dir="ltr">`data/calendar/tables`</span>، <span dir="ltr">`data/currencies`</span>، <span dir="ltr">`data/fixtures`</span>، <span dir="ltr">`data/icons`</span>، <span dir="ltr">`data/language/ar`</span>، <span dir="ltr">`data/regions`</span>، <span dir="ltr">`data/rules`</span> | CLDR وUCD وICU. أي جدول مولَّد منها يحمل إشعار Unicode-3.0 وإصدار البيانات. |
| <span dir="ltr">`W3C-20150513`</span> | رخصة متساهلة | 2 | 54 | <span dir="ltr">`data/patterns`</span> | APG وWAI-ARIA 1.2 برخصة برمجيات ووثائق W3C المتساهلة. |
| <span dir="ltr">`Public domain`</span> | رخصة متساهلة | 1 | 22 | <span dir="ltr">`data/regions`</span> | قاعدة بيانات المناطق الزمنية IANA. |

## ما استُبعد من الاستيراد

| المسار في الفرع `knowledge-base` | السبب | ملفات | بايت |
|---|---|---:|---:|
| <span dir="ltr">`data/tokens/reference/polaris.json`</span> | `licence` | 1 | 51671 |
| <span dir="ltr">`data/fonts/vazir-code.json`</span> | `licence` | 1 | 8279 |
| <span dir="ltr">`data/catalog/libraries`</span> | `size` | 19 | 11034457 |
| <span dir="ltr">`data/icons/sources`</span> | `size` | 9 | 10796815 |
| <span dir="ltr">`data/icons/mirror-evidence.json`</span> | `scope` | 1 | 21882 |
| <span dir="ltr">`data/icons/gaps.json`</span> | `scope` | 1 | 29182 |
| <span dir="ltr">`tools/extract`</span> | `scope` | 149 | 2400160 |
| <span dir="ltr">`docs/research`</span> | `scope` | 12 | 355145 |
| <span dir="ltr">`docs/ARCHITECTURE.md`</span> | `scope` | 1 | 4003 |
| <span dir="ltr">`tools/validate.mjs`</span> | `rewritten` | 1 | 4870 |
| <span dir="ltr">`README.md`</span> | `scope` | 1 | 2792 |
| <span dir="ltr">`LICENSE`</span> | `scope` | 1 | 1255 |
| <span dir="ltr">`package.json`</span> | `scope` | 1 | 472 |
| <span dir="ltr">`pnpm-lock.yaml`</span> | `scope` | 1 | 1954 |

تفصيل كل سبب في حقل `reason` في <span dir="ltr">`knowledge/MANIFEST.json`</span>. المستبعدان بسبب الرخصة:

</div>

- `data/tokens/reference/polaris.json` — Sources are @shopify/polaris-tokens and @shopify/polaris, recorded as "LicenseRef-Polaris (MIT terms with a Shopify field-of-use restriction)". A field-of-use clause is not compatible with redistributing derived scales in an MIT repository. Do not derive hayzoUI scales from it.
- `data/fonts/vazir-code.json` — Source licence is recorded as "Bitstream-Vera AND LicenseRef-public-domain"; the upstream LICENSE and README disagree about the Latin source and the project is archived. The corpus itself marks the file needs-review and says not to ship it without a licence check.

<div dir="rtl" lang="ar">

## ملفات بلا مصدر مسجَّل

ملفات من الفرع ليست سجلات: لا غلاف لها ولا حقل `provenance`، فلا تدخل في الجرد أدناه ولا تفحصها أداة التحقق. استُوردت لأن مولِّد جداول يقرؤها.

- <span dir="ltr">`knowledge/reference/fonts/latin-reference.json`</span> (من <span dir="ltr">`tools/extract/fonts/generated/latin-reference.json`</span>): قياسات ستة خطوط لاتينية مرجعية (Inter وRoboto وIBM Plex Sans وNoto Sans وLexend وOpen Sans) من مستودع Google Fonts، بالمستخرِج نفسه الذي قاس الخطوط العربية. أرقام مَقيسة فقط، بلا ملفات خطوط. الملف يذكر مسار كل خط تحت <span dir="ltr">`ofl/`</span> ولا يذكر رخصته صراحةً.

## مصادر داخل السجلات وحدها

8 مصادر لا تظهر في مصادر أي ملف، فهي غائبة عن <span dir="ltr">`knowledge/docs/SOURCES.md`</span> المنقولة من الفرع:

</div>

| Source | Licence | Records | Used in |
|---|---|---:|---|
| [BidiCharacterTest.txt](https://www.unicode.org/Public/18.0.0/ucd/BidiCharacterTest.txt) | Unicode-3.0 | 1 | data/fixtures |
| [BidiTest.txt](https://www.unicode.org/Public/18.0.0/ucd/BidiTest.txt) | Unicode-3.0 | 1 | data/fixtures |
| [Central Bank of Oman: news item 700 (not retrievable on the retrieval date)](https://cbo.gov.om/news/700) | Official publication; facts only | 1 | data/currencies |
| [Central Bank of the UAE: press release, new Dirham symbol](https://centralbank.ae/media/ckkp3s3f/cbuae-unveils-new-dirham-symbol-en.pdf) | Official publication; facts only | 1 | data/currencies |
| [Oman Observer: Symbol for Omani Rial launched](https://www.omanobserver.om/article/1179940/business/economy/symbol-for-omani-rial-launched) | Press report; facts only | 1 | data/currencies |
| [Saudi Central Bank (SAMA): Saudi riyal symbol](https://sama.gov.sa/ar-sa/Currency/SRS/Pages/default.aspx) | Official publication; facts only | 1 | data/currencies |
| [Wikipedia (ar): قائمة العملات المتداولة](https://ar.wikipedia.org/w/index.php?oldid=75971711) | CC-BY-SA-4.0 | 23 | data/currencies |
| [Wikipedia (en): List of circulating currencies](https://en.wikipedia.org/w/index.php?title=List_of_circulating_currencies&oldid=1384536529) | CC-BY-SA-4.0 | 23 | data/currencies |

<div dir="rtl" lang="ar">

## كل المصادر

235 زوجًا من (مصدر، رخصة). «ملف» عدد السجلات التي تذكره في مصادرها، و«داخل» عدد السجلات التي تذكره داخلها فقط أو أيضًا، و«موصوف» أنه عمل يصفه السجل ولا يستشهد به.

</div>

| Source | Licence | Versions read | File | Inside | Described | Used in |
|---|---|---|---:|---:|---:|---|
| [@adobe/spectrum-tokens](https://www.npmjs.com/package/@adobe/spectrum-tokens/v/15.6.0) | Apache-2.0 | 15.6.0 | 1 | 0 | 0 | data/tokens/reference |
| [@angular/material](https://www.npmjs.com/package/@angular/material/v/22.2.6) | MIT | 22.2.6 | 1 | 0 | 0 | data/tokens/reference |
| [@ant-design/colors](https://www.npmjs.com/package/@ant-design/colors/v/8.0.1) | MIT | 8.0.1 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/colors](https://www.npmjs.com/package/@carbon/colors/v/11.62.0) | Apache-2.0 | 11.62.0 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/grid](https://www.npmjs.com/package/@carbon/grid/v/11.66.0) | Apache-2.0 | 11.66.0 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/layout](https://www.npmjs.com/package/@carbon/layout/v/11.63.0) | Apache-2.0 | 11.63.0 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/motion](https://www.npmjs.com/package/@carbon/motion/v/11.56.0) | Apache-2.0 | 11.56.0 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/styles](https://www.npmjs.com/package/@carbon/styles/v/1.119.0) | Apache-2.0 | 1.119.0 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/themes](https://www.npmjs.com/package/@carbon/themes/v/11.85.0) | Apache-2.0 | 11.85.0 | 1 | 0 | 0 | data/tokens/reference |
| [@carbon/type](https://www.npmjs.com/package/@carbon/type/v/11.71.0) | Apache-2.0 | 11.71.0 | 1 | 0 | 0 | data/tokens/reference |
| [@chakra-ui/react](https://www.npmjs.com/package/@chakra-ui/react/v/3.38.0) | MIT | 3.38.0 | 1 | 0 | 0 | data/tokens/reference |
| [@fluentui/react-button](https://www.npmjs.com/package/@fluentui/react-button/v/9.11.3) | MIT | 9.11.3 | 1 | 0 | 0 | data/tokens/reference |
| [@fluentui/react-input](https://www.npmjs.com/package/@fluentui/react-input/v/9.8.9) | MIT | 9.8.9 | 1 | 0 | 0 | data/tokens/reference |
| [@fluentui/theme](https://www.npmjs.com/package/@fluentui/theme/v/2.7.4) | MIT | 2.7.4 | 1 | 0 | 0 | data/tokens/reference |
| [@fluentui/tokens](https://www.npmjs.com/package/@fluentui/tokens/v/1.0.0-alpha.24) | MIT | 1.0.0-alpha.24 | 1 | 0 | 0 | data/tokens/reference |
| [@fontsource/alan-sans](https://www.npmjs.com/package/@fontsource/alan-sans) | OFL-1.1 | 5.3.1 | 1 | 0 | 0 | data/fonts |
| [@fontsource/alexandria](https://www.npmjs.com/package/@fontsource/alexandria) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/alyamama](https://www.npmjs.com/package/@fontsource/alyamama) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/baloo-bhaijaan-2](https://www.npmjs.com/package/@fontsource/baloo-bhaijaan-2) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/beiruti](https://www.npmjs.com/package/@fontsource/beiruti) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/cairo](https://www.npmjs.com/package/@fontsource/cairo) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/cairo-play](https://www.npmjs.com/package/@fontsource/cairo-play) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/cascadia-code](https://www.npmjs.com/package/@fontsource/cascadia-code) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/cascadia-mono](https://www.npmjs.com/package/@fontsource/cascadia-mono) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/changa](https://www.npmjs.com/package/@fontsource/changa) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/el-messiri](https://www.npmjs.com/package/@fontsource/el-messiri) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/estedad](https://www.npmjs.com/package/@fontsource/estedad) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/fustat](https://www.npmjs.com/package/@fontsource/fustat) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/handjet](https://www.npmjs.com/package/@fontsource/handjet) | OFL-1.1 | 5.3.1 | 1 | 0 | 0 | data/fonts |
| [@fontsource/kufam](https://www.npmjs.com/package/@fontsource/kufam) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/lemonada](https://www.npmjs.com/package/@fontsource/lemonada) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/mada](https://www.npmjs.com/package/@fontsource/mada) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/marhey](https://www.npmjs.com/package/@fontsource/marhey) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/markazi-text](https://www.npmjs.com/package/@fontsource/markazi-text) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/noto-kufi-arabic](https://www.npmjs.com/package/@fontsource/noto-kufi-arabic) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/noto-naskh-arabic](https://www.npmjs.com/package/@fontsource/noto-naskh-arabic) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/noto-nastaliq-urdu](https://www.npmjs.com/package/@fontsource/noto-nastaliq-urdu) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/noto-sans-arabic](https://www.npmjs.com/package/@fontsource/noto-sans-arabic) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/parastoo](https://www.npmjs.com/package/@fontsource/parastoo) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/playpen-sans-arabic](https://www.npmjs.com/package/@fontsource/playpen-sans-arabic) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/readex-pro](https://www.npmjs.com/package/@fontsource/readex-pro) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/reem-kufi](https://www.npmjs.com/package/@fontsource/reem-kufi) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/reem-kufi-fun](https://www.npmjs.com/package/@fontsource/reem-kufi-fun) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/rubik](https://www.npmjs.com/package/@fontsource/rubik) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@fontsource/vazirmatn](https://www.npmjs.com/package/@fontsource/vazirmatn) | OFL-1.1 | 5.3.0 | 1 | 0 | 0 | data/fonts |
| [@internationalized/date](https://www.npmjs.com/package/@internationalized/date) | Apache-2.0 | 3.12.4 | 1 | 0 | 0 | data/calendar/tables |
| [@mantine/core](https://www.npmjs.com/package/@mantine/core/v/9.8.0) | MIT | 9.8.0 | 1 | 0 | 0 | data/tokens/reference |
| [@material/button](https://www.npmjs.com/package/@material/button/v/14.0.0) | MIT | 14.0.0 | 1 | 0 | 0 | data/tokens/reference |
| [@material/density](https://www.npmjs.com/package/@material/density/v/14.0.0) | MIT | 14.0.0 | 1 | 0 | 0 | data/tokens/reference |
| [@material/material-color-utilities](https://www.npmjs.com/package/@material/material-color-utilities/v/0.4.0) | Apache-2.0 | 0.4.0 | 1 | 0 | 0 | data/tokens/reference |
| [@material/textfield](https://www.npmjs.com/package/@material/textfield/v/14.0.0) | MIT | 14.0.0 | 1 | 0 | 0 | data/tokens/reference |
| [@material/web](https://www.npmjs.com/package/@material/web/v/2.5.0) | Apache-2.0 | 2.5.0 | 1 | 0 | 0 | data/tokens/reference |
| [@mui/material](https://www.npmjs.com/package/@mui/material/v/9.5.0) | MIT | 9.5.0 | 1 | 0 | 0 | data/tokens/reference |
| [@mui/system](https://www.npmjs.com/package/@mui/system/v/9.5.0) | MIT | 9.5.0 | 1 | 0 | 0 | data/tokens/reference |
| [@primer/primitives](https://www.npmjs.com/package/@primer/primitives/v/11.10.0) | MIT | 11.10.0 | 1 | 0 | 0 | data/tokens/reference |
| [@radix-ui/colors](https://www.npmjs.com/package/@radix-ui/colors/v/3.0.0) | MIT | 3.0.0 | 1 | 0 | 0 | data/tokens/reference |
| [@radix-ui/themes](https://www.npmjs.com/package/@radix-ui/themes/v/3.3.0) | MIT | 3.3.0 | 1 | 0 | 0 | data/tokens/reference |
| [AG Grid Community](https://github.com/ag-grid/ag-grid) | MIT | ag-grid-community@36.3.0 | 2 | 0 | 0 | data/catalog/universe |
| [Adobe Spectrum (Spectrum 2 tokens)](https://spectrum.adobe.com) | Apache-2.0 | 15.6.0 | 0 | 0 | 1 | data/tokens/reference |
| [Ant Design](https://github.com/ant-design/ant-design) | MIT | antd@6.7.0; 6.7.0 | 89 | 0 | 1 | data/catalog/universe, data/tokens/reference |
| [Ant Design ProComponents](https://github.com/ant-design/pro-components) | MIT | @ant-design/pro-components@2.8.10 | 14 | 0 | 0 | data/catalog/universe |
| [Ant Design and its @rc-component packages](https://github.com/ant-design/ant-design) | MIT | antd 6.7.0 @ 0572a24a2ada6021a55d93fceca93a67b2dc6e2f; @rc-component slider 1.2.1, tabs 2.0.0, menu 1.6.2, tree 1.5.3, picker 1.17.0, rate 1.0.1, segmented 1.4.0, switch 1.0.3 | 20 | 0 | 0 | data/patterns |
| [Apache Lucene](https://github.com/apache/lucene/blob/releases/lucene/10.6.0/lucene/analysis/common/src/java/org/apache/lucene/analysis/ar/ArabicNormalizer.java) | Apache-2.0 | 10.6.0 | 1 | 0 | 0 | data/language/ar |
| [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/accessibility) | Proprietary (facts only) | — | 1 | 0 | 0 | data/tokens/reference |
| [Apple Human Interface Guidelines — Right to left](https://developer.apple.com/design/human-interface-guidelines/right-to-left) | Guidance re-expressed; no text copied | — | 1 | 0 | 0 | data/icons |
| [Apple Human Interface Guidelines: Right to left](https://developer.apple.com/design/human-interface-guidelines/right-to-left) | Proprietary (© Apple Inc.; cited and re-expressed, no text kept) | page read 2026-11-11 | 15 | 0 | 0 | data/rules |
| [Base UI](https://github.com/mui/base-ui) | MIT | @base-ui/react@1.9.0 | 38 | 0 | 0 | data/catalog/universe |
| [Base UI (mui/base-ui)](https://github.com/mui/base-ui) | MIT | 1.9.0 @ 5aacdbb7852487518b982ea397885c8322a3ebc6 | 20 | 0 | 0 | data/patterns |
| [BidiCharacterTest.txt](https://www.unicode.org/Public/18.0.0/ucd/BidiCharacterTest.txt) | Unicode-3.0 | 18.0.0 (2026-02-03) | 0 | 1 | 0 | data/fixtures |
| [BidiTest.txt](https://www.unicode.org/Public/18.0.0/ucd/BidiTest.txt) | Unicode-3.0 | 18.0.0 (2026-02-03) | 0 | 1 | 0 | data/fixtures |
| [Bootstrap Icons](https://github.com/twbs/icons) | MIT | 1.13.2 | 1 | 0 | 0 | data/icons |
| [CSS Fonts Module Level 4](https://www.w3.org/TR/css-fonts-4/) | W3C Document License | Working Draft 2026-11-04 | 3 | 0 | 0 | data/rules |
| [CSS Logical Properties and Values Level 1](https://www.w3.org/TR/css-logical-1/) | W3C Document License | Working Draft 2025-12-04 | 6 | 0 | 0 | data/rules |
| [CSS Overflow Module Level 3](https://www.w3.org/TR/css-overflow-3/) | W3C Document License | Working Draft 2025-10-07 | 2 | 0 | 0 | data/rules |
| [CSS Text Module Level 3](https://www.w3.org/TR/css-text-3/) | W3C Document License | Candidate Recommendation Draft 2026-08-14 | 6 | 0 | 0 | data/rules |
| [CSS Writing Modes Level 4](https://www.w3.org/TR/css-writing-modes-4/) | W3C Document License | Candidate Recommendation 2019-07-30 | 4 | 0 | 0 | data/rules |
| [Carbon Icons](https://github.com/carbon-design-system/carbon) | Apache-2.0 | 11.92.0 | 1 | 0 | 0 | data/icons |
| [Central Bank of Oman: news item 700 (not retrievable on the retrieval date)](https://cbo.gov.om/news/700) | Official publication; facts only | — | 0 | 1 | 0 | data/currencies |
| [Central Bank of the UAE: press release, new Dirham symbol](https://centralbank.ae/media/ckkp3s3f/cbuae-unveils-new-dirham-symbol-en.pdf) | Official publication; facts only | 2025-03-27 | 0 | 1 | 0 | data/currencies |
| [Chakra UI](https://github.com/chakra-ui/chakra-ui) | MIT | @chakra-ui/react@3.38.0 | 92 | 0 | 0 | data/catalog/universe |
| [Chakra UI v3 default theme](https://chakra-ui.com) | MIT | 3.38.0 | 0 | 0 | 1 | data/tokens/reference |
| [Comarch: Jordan advances with phase 2 of e-invoicing implementation](https://www.comarch.com/trade-and-services/data-management/legal-regulation-changes/jordan-advances-with-phase-2-of-e-invoicing-implementation/) | Proprietary, facts only | read through web search summary, page not fetched | 1 | 1 | 0 | reference/finance/e-invoicing |
| [Egyptian Tax Authority: eInvoicing & eReceipt SDK](https://sdk.invoicing.eta.gov.eg/start/) | Government publication, facts only | last update 2022-12-08 | 2 | 2 | 0 | reference/finance/e-invoicing, reference/finance/vat |
| [Egyptian Tax Authority: eInvoicing & eReceipt SDK, receipt v1.2 structure](https://sdk.invoicing.eta.gov.eg/documents/receipt-v1-2/) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/e-invoicing |
| [Egyptian Tax Authority: home page (Arabic)](https://www.eta.gov.eg/ar) | Government publication, facts only | — | 2 | 2 | 0 | reference/finance/e-invoicing, reference/finance/vat |
| [Fluent UI System Icons](https://github.com/microsoft/fluentui-system-icons) | MIT | 1.1.345; 4bf6b786b16f120595efcee8911c74392fa29c14 | 2 | 0 | 0 | data/icons |
| [GitHub Primer primitives](https://primer.style) | MIT | 11.10.0 | 0 | 0 | 1 | data/tokens/reference |
| [GitHub issues of Hacker0x01/react-datepicker](https://github.com/Hacker0x01/react-datepicker/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of TanStack/table](https://github.com/TanStack/table/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of adobe/react-spectrum](https://github.com/adobe/react-spectrum/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of ag-grid/ag-grid](https://github.com/ag-grid/ag-grid/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of ant-design/ant-design](https://github.com/ant-design/ant-design/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of chakra-ui/chakra-ui](https://github.com/chakra-ui/chakra-ui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of chartjs/Chart.js](https://github.com/chartjs/Chart.js/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of date-fns/date-fns](https://github.com/date-fns/date-fns/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of floating-ui/floating-ui](https://github.com/floating-ui/floating-ui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of gpbl/react-day-picker](https://github.com/gpbl/react-day-picker/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of iamkun/dayjs](https://github.com/iamkun/dayjs/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of mantinedev/mantine](https://github.com/mantinedev/mantine/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of microsoft/fluentui](https://github.com/microsoft/fluentui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of mui/base-ui](https://github.com/mui/base-ui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of mui/material-ui](https://github.com/mui/material-ui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of mui/mui-x](https://github.com/mui/mui-x/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of primefaces/primereact](https://github.com/primefaces/primereact/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of radix-ui/primitives](https://github.com/radix-ui/primitives/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of recharts/recharts](https://github.com/recharts/recharts/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of shadcn-ui/ui](https://github.com/shadcn-ui/ui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of tailwindlabs/headlessui](https://github.com/tailwindlabs/headlessui/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [GitHub issues of xsoh/moment-hijri](https://github.com/xsoh/moment-hijri/issues) | GitHub Terms of Service (user content; only facts and our own summaries are kept) | GitHub REST API 2022-11-28, state as of 2026-11-11 | 1 | 0 | 0 | data/field-reports |
| [Google Fonts repository](https://github.com/google/fonts) | OFL-1.1 | 5bb28733cec313b63fbd415b574b5ae35c8aa8b8 | 62 | 0 | 0 | data/fonts |
| [Google libphonenumber](https://github.com/google/libphonenumber) | Apache-2.0 | v9.0.43 (86ea33cee5c22ab7e23b3de368e7cc7fa439a2b7); v9.0.43 | 44 | 0 | 0 | data/phone, data/regions |
| [HTML Living Standard](https://html.spec.whatwg.org/multipage/) | CC-BY-4.0 | living standard, read 2026-11-11 | 10 | 0 | 0 | data/rules |
| [Headless UI](https://github.com/tailwindlabs/headlessui) | MIT | @headlessui/react@2.2.10 | 19 | 0 | 0 | data/catalog/universe |
| [Heroicons](https://github.com/tailwindlabs/heroicons) | MIT | 2.2.0 | 1 | 0 | 0 | data/icons |
| [IANA Time Zone Database](https://data.iana.org/time-zones/releases/tzdata2026f.tar.gz) | Public domain | 2026f | 22 | 0 | 0 | data/regions |
| [IBM Carbon Design System](https://carbondesignsystem.com) | Apache-2.0 | 1.119.0 | 0 | 0 | 1 | data/tokens/reference |
| [ICU (via Node.js Intl)](https://github.com/unicode-org/icu) | Unicode-3.0 | ICU 78.3, CLDR 48.0, tzdata 2026e, Node 22.23.4 | 4 | 0 | 0 | data/fixtures, data/rules |
| [ICU4C](https://github.com/unicode-org/icu/tree/release-78.3/icu4c/source/i18n) | Unicode-3.0 | release-78.3 | 8 | 0 | 0 | data/calendar, data/calendar/tables |
| [ISO 4217 list one (SIX, ISO 4217 Maintenance Agency)](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml) | Published free of charge by the ISO 4217 Maintenance Agency; codes and minor units recorded as facts | 2026-09-17 | 25 | 0 | 0 | data/currencies |
| [Iconoir](https://github.com/iconoir-icons/iconoir) | MIT | 7.12.2 | 1 | 0 | 0 | data/icons |
| [Iraq General Commission of Taxes: home page](https://tax.mof.gov.iq/) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/vat |
| [Jetpack Compose material-icons-core and material-icons-extended (Google Maven)](https://dl.google.com/android/maven2/androidx/compose/material/material-icons-extended-desktop/1.7.8/material-icons-extended-desktop-1.7.8.jar) | Apache-2.0 | 1.7.8 | 1 | 0 | 0 | data/icons |
| [Jordan Income and Sales Tax Department: home page](https://www.istd.gov.jo/) | Government publication, facts only | — | 2 | 2 | 0 | reference/finance/e-invoicing, reference/finance/vat |
| [KPMG TaxNewsFlash: Tunisia, expanded e-invoicing mandate for services and goods](https://kpmg.com/us/en/taxnewsflash/news/2026/01/tunisia-expanded-e-invoicing-mandate-services-goods.html) | Proprietary, facts only | 2026-01 (read through web search summary, page not fetched) | 1 | 1 | 0 | reference/finance/e-invoicing |
| [Kawkab Mono upstream repository](https://github.com/aiaf/kawkab-mono) | OFL-1.1 | v0.501 | 1 | 0 | 0 | data/fonts |
| [Kintsugi: Algeria VAT (TVA) guide](https://trykintsugi.com/sales-tax-guides/africa/algeria) | Proprietary, facts only | published 2026-09-22 | 1 | 1 | 0 | reference/finance/vat |
| [Kintsugi: Bahrain VAT guide](https://trykintsugi.com/sales-tax-guides/middle-east/bahrain) | Proprietary, facts only | published 2026-07-19 | 1 | 1 | 0 | reference/finance/vat |
| [Kintsugi: Kuwait VAT guide](https://trykintsugi.com/sales-tax-guides/middle-east/kuwait) | Proprietary, facts only | published 2026-07-19 | 1 | 1 | 0 | reference/finance/vat |
| [Lucide](https://github.com/lucide-icons/lucide) | ISC | 1.72.0 | 1 | 0 | 0 | data/icons |
| [MUI (Material UI) default theme](https://mui.com/material-ui/) | MIT | 9.5.0 | 0 | 0 | 1 | data/tokens/reference |
| [MUI X (community)](https://github.com/mui/mui-x) | MIT | @mui/x-data-grid@9.17.0, @mui/x-date-pickers@9.17.0, @mui/x-tree-view@9.17.0, @mui/x-charts@9.17.0 | 10 | 0 | 0 | data/catalog/universe |
| [MUI X (mui/mui-x)](https://github.com/mui/mui-x) | MIT | 9.17.0 @ bb99a92f284a804fcc70f508a10e21de6f02bb12 | 8 | 0 | 0 | data/patterns |
| [Mantine](https://github.com/mantinedev/mantine) | MIT | @mantine/core@9.8.0, @mantine/dates@9.8.0, @mantine/notifications@9.8.0, @mantine/dropzone@9.8.0, @mantine/spotlight@9.8.0, @mantine/carousel@9.8.0, @mantine/charts@9.8.0, @mantine/tiptap@9.8.0; 9.8.0 | 106 | 0 | 1 | data/catalog/universe, data/tokens/reference |
| [Material Design 2: Bidirectionality](https://m2.material.io/design/usability/bidirectionality.html) | CC-BY-4.0 | not machine-readable on 2026-11-11 (JavaScript-only page); cited from prior knowledge | 7 | 0 | 0 | data/rules |
| [Material Design 3](https://m3.material.io) | Apache-2.0 | 2.5.0 | 0 | 0 | 1 | data/tokens/reference |
| [Material Design 3 guidelines](https://m3.material.io/foundations/designing/structure) | CC-BY-4.0 | — | 1 | 0 | 0 | data/tokens/reference |
| [Material Design Icons repository (Material Symbols)](https://github.com/google/material-design-icons) | Apache-2.0 | 10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7 | 1 | 0 | 0 | data/icons |
| [Material Design guidelines — Bidirectionality (Material 1 archive)](https://m1.material.io/usability/bidirectionality.html) | Guidance re-expressed; no text copied | — | 1 | 0 | 0 | data/icons |
| [Material Symbols](https://github.com/google/material-design-icons) | Apache-2.0 | 10ecc14790612ca8fd164e3f4ffe9c16fc50d5b7 | 1 | 0 | 0 | data/icons |
| [Material UI](https://github.com/mui/material-ui) | MIT | @mui/material@9.5.0 | 59 | 0 | 0 | data/catalog/universe |
| [Material UI (mui/material-ui)](https://github.com/mui/material-ui) | MIT | 10.0.0-alpha.0 @ 0c82795c732a0ae809fd51f9537ee70747ef20a1 | 15 | 0 | 0 | data/patterns |
| [Microsoft Fluent 2 (Fluent UI React v9 tokens)](https://fluent2.microsoft.design) | MIT | 1.0.0-alpha.24 | 0 | 0 | 1 | data/tokens/reference |
| [Microsoft Learn, Globalization: Format numbers](https://learn.microsoft.com/en-us/globalization/locale/number-formatting) | CC-BY-4.0 | page read 2026-11-11 | 6 | 0 | 0 | data/rules |
| [Microsoft Learn, Globalization: Text directionality](https://learn.microsoft.com/en-us/globalization/fonts-layout/text-directionality) | CC-BY-4.0 | page read 2026-11-11 | 3 | 0 | 0 | data/rules |
| [MohamedAAbdallah/Egyptian-ID-Validator-Npm](https://github.com/MohamedAAbdallah/Egyptian-ID-Validator-Npm) | Custom MIT-style licence, facts only | bce3c51238006b3f54cfd78f7e6bf0cf9620890a | 1 | 1 | 0 | reference/finance/national-id |
| [Morocco Direction Générale des Impôts: portal (Arabic and French)](https://www.tax.gov.ma/wps/portal/DGI-Ar/Accueil) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/vat |
| [OECD AEOI portal: Tax Identification Numbers, Bahrain (sheet supplied by the jurisdiction)](https://www.oecd.org/content/dam/oecd/en/topics/policy-issue-focus/aeoi/bahrain-tin.pdf) | OECD terms, facts only | — | 2 | 2 | 0 | reference/finance/tax-id, reference/finance/vat |
| [OECD AEOI portal: Tax Identification Numbers, Kuwait (sheet supplied by the jurisdiction)](https://www.oecd.org/content/dam/oecd/en/topics/policy-issue-focus/aeoi/kuwait-tin.pdf) | OECD terms, facts only | — | 3 | 3 | 0 | reference/finance/national-id, reference/finance/tax-id, reference/finance/vat |
| [OECD AEOI portal: Tax Identification Numbers, Lebanon (sheet supplied by the jurisdiction)](https://www.oecd.org/content/dam/oecd/en/topics/policy-issue-focus/aeoi/lebanon-tin.pdf) | OECD terms, facts only | — | 2 | 2 | 0 | reference/finance/tax-id, reference/finance/vat |
| [OECD AEOI portal: Tax Identification Numbers, Oman (sheet supplied by the jurisdiction)](https://www.oecd.org/content/dam/oecd/en/topics/policy-issue-focus/aeoi/oman-tin.pdf) | OECD terms, facts only | — | 2 | 2 | 0 | reference/finance/tax-id, reference/finance/vat |
| [OECD AEOI portal: Tax Identification Numbers, Qatar (sheet supplied by the jurisdiction)](https://www.oecd.org/content/dam/oecd/en/topics/policy-issue-focus/aeoi/qatar-tin.pdf) | OECD terms, facts only | — | 2 | 2 | 0 | reference/finance/tax-id, reference/finance/vat |
| [OECD AEOI portal: Tax Identification Numbers, Saudi Arabia (sheet supplied by the jurisdiction)](https://www.oecd.org/content/dam/oecd/en/topics/policy-issue-focus/aeoi/saudi-arabia-tin.pdf) | OECD terms, facts only | last update 2018-05-02 | 1 | 1 | 0 | reference/finance/tax-id |
| [Oman Observer: Symbol for Omani Rial launched](https://www.omanobserver.om/article/1179940/business/economy/symbol-for-omani-rial-launched) | Press report; facts only | 2025-11-19 | 0 | 1 | 0 | data/currencies |
| [Oman Tax Authority: e-invoicing (Fawtara) page](https://tms.taxoman.gov.om/portal/web/taxportal/e-invoicing) | Government publication, facts only | page dated 2026-10-07 | 1 | 1 | 0 | reference/finance/e-invoicing |
| [Oman Tax Authority: tax portal (Arabic)](https://tms.taxoman.gov.om/portal/ar/web/taxportal/vat-tax) | Government publication, facts only | — | 2 | 2 | 0 | reference/finance/e-invoicing, reference/finance/vat |
| [Open Props](https://open-props.style) | MIT | 1.7.23 | 0 | 0 | 1 | data/tokens/reference |
| [Phosphor Icons](https://github.com/phosphor-icons/core) | MIT | 2.1.1 | 1 | 0 | 0 | data/icons |
| [Platform and accessibility guidance on target size](https://www.w3.org/TR/WCAG22/) | Facts from the cited documents | — | 0 | 0 | 1 | data/tokens/reference |
| [PwC Worldwide Tax Summaries: Bahrain, Corporate - Other taxes](https://taxsummaries.pwc.com/bahrain/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-07-26 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Egypt, Corporate - Other taxes](https://taxsummaries.pwc.com/egypt/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-08-17 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Iraq, Corporate - Other taxes](https://taxsummaries.pwc.com/iraq/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-06-24 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Jordan, Corporate - Other taxes](https://taxsummaries.pwc.com/jordan/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-07-05 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Kuwait, Corporate - Other taxes](https://taxsummaries.pwc.com/kuwait/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-07-22 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Lebanon, Corporate - Other taxes](https://taxsummaries.pwc.com/lebanon/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-07-01 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Libya, Corporate - Other taxes](https://taxsummaries.pwc.com/libya/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-05-31 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Mauritania, Corporate - Other taxes](https://taxsummaries.pwc.com/mauritania/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-08-07 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Morocco, Corporate - Other taxes](https://taxsummaries.pwc.com/morocco/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-04-30 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Oman, Corporate - Other taxes](https://taxsummaries.pwc.com/oman/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-07-07 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Palestinian territories, Corporate - Other taxes](https://taxsummaries.pwc.com/palestinian-territories/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-08-12 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Qatar, Corporate - Other taxes](https://taxsummaries.pwc.com/qatar/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-09-17 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Saudi Arabia, Corporate - Other taxes](https://taxsummaries.pwc.com/saudi-arabia/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-07-29 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: Tunisia, Corporate - Other taxes](https://taxsummaries.pwc.com/tunisia/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-06-29 | 1 | 1 | 0 | reference/finance/vat |
| [PwC Worldwide Tax Summaries: United Arab Emirates, Corporate - Other taxes](https://taxsummaries.pwc.com/united-arab-emirates/corporate/other-taxes) | Proprietary, facts only | last reviewed 2026-09-09 | 1 | 1 | 0 | reference/finance/vat |
| [Radix Primitives](https://github.com/radix-ui/primitives) | MIT | radix-ui@1.8.1 | 31 | 0 | 0 | data/catalog/universe |
| [Radix Primitives (radix-ui/primitives)](https://github.com/radix-ui/primitives) | MIT | eb3a2b7091293e27df8f9ba906632d8daa3d81a3 | 16 | 0 | 0 | data/patterns |
| [Radix Themes + Radix Colors](https://www.radix-ui.com/themes) | MIT | 3.3.0 | 0 | 0 | 1 | data/tokens/reference |
| [React Aria (adobe/react-spectrum)](https://github.com/adobe/react-spectrum) | Apache-2.0 | react-aria 3.53.1 @ d354aa2a642fa1d34bc0bdc27e8ae9bcf0c59b32 | 25 | 0 | 0 | data/patterns |
| [React Aria Components](https://github.com/adobe/react-spectrum) | Apache-2.0 | react-aria-components@1.22.1 | 54 | 0 | 0 | data/catalog/universe |
| [SWIFT IBAN Registry (copy in jschaedl/iban-validation)](https://github.com/jschaedl/iban-validation) | SWIFT publication, facts only; repository is MIT | release 96, February 2024 (repository commit af9987299645a8f85c703e36b6e7fed409a7fe84) | 17 | 0 | 0 | data/finance/iban |
| [Saudi Central Bank (SAMA): Saudi riyal symbol](https://sama.gov.sa/ar-sa/Currency/SRS/Pages/default.aspx) | Official publication; facts only | — | 0 | 1 | 0 | data/currencies |
| [Tabler Icons](https://github.com/tabler/tabler-icons) | MIT | 3.51.0 | 1 | 0 | 0 | data/icons |
| [Tailwind CSS](https://tailwindcss.com) | MIT | 4.3.5 | 0 | 0 | 1 | data/tokens/reference |
| [TanStack Table](https://github.com/TanStack/table) | MIT | @tanstack/table-core@9.3.1 | 2 | 0 | 0 | data/catalog/universe |
| [The Unicode Standard, Arabic code chart](https://www.unicode.org/charts/PDF/U0600.pdf) | Unicode-3.0 | — | 1 | 0 | 0 | data/icons |
| [UAE Federal Tax Authority: VAT page (Arabic)](https://tax.gov.ae/ar/taxes/Vat.aspx) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/vat |
| [UAE Federal Tax Authority: VAT registration page, TRN verification widget](https://tax.gov.ae/en/taxes/Vat/vat.topics/vat.registration.aspx) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/tax-id |
| [UAE Ministerial Decision No. 197 of 2026 amending Ministerial Decision No. 243 of 2025](https://mof.gov.ae/wp-content/uploads/2026/10/Ministerial-Decision-No.-197-of-2026-%E2%80%93-Amending-Certain-Provisions-of-Ministerial-Decision-No.-243-of-2025-on-the-Electronic-Invoicing-System_En.pdf) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/e-invoicing |
| [UAE Ministerial Decision No. 244 of 2025 on the Implementation of the Electronic Invoicing System](https://mof.gov.ae/wp-content/uploads/2025/09/Ministerial-Decision-No.-244-of-2025-on-the-Implementation-of-the-Electronic-Invoicing-System.pdf) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/e-invoicing |
| [UAE Ministerial Decision No. 66 of 2026 amending Ministerial Decision No. 244 of 2025](https://mof.gov.ae/wp-content/uploads/2026/05/Ministerial-Resolution-No.-66-of-2026-Amending-Certain-Provisions-of-Ministerial-Resolution-No.-244-of-2025-Regarding-the-Implementation-of-the-Electronic-Invoicing-System-En-20260514.pdf) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/e-invoicing |
| [UAE Ministry of Finance: UAE Electronic Invoice Mandatory Field Requirements](https://mof.gov.ae/wp-content/uploads/2026/10/UAE-Electronic-Invoice-Mandatory-Field-Requirements.pdf) | Government publication, facts only | published 2026-10 | 3 | 3 | 0 | reference/finance/commercial-register, reference/finance/e-invoicing, reference/finance/national-id |
| [UAE Ministry of Finance: UAE Electronic Invoicing Guidelines](https://mof.gov.ae/wp-content/uploads/2026/10/UAE-Electronic-Invoicing-Guidelines_En.pdf) | Government publication, facts only | published 2026-10 | 3 | 3 | 0 | reference/finance/e-invoicing, reference/finance/tax-id, reference/finance/vat |
| [UAE Ministry of Finance: Value Added Tax (VAT)](https://mof.gov.ae/en/public-finance/tax/vat/) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/vat |
| [UAE Ministry of Finance: eInvoicing portal](https://mof.gov.ae/en/about-us/initiatives/einvoicing/) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/e-invoicing |
| [Unicode CLDR](https://www.npmjs.com/package/cldr-cal-coptic-full) | Unicode-3.0 | 49.0.0; 48.0 (as shipped in ICU 78.3 with Node 22.23.4; plural rules compared with cldr-json main on 2026-11-11); release-49 | 94 | 0 | 0 | data/calendar, data/currencies, data/fixtures, data/language/ar, data/regions, data/rules |
| [Unicode Character Database](https://www.unicode.org/Public/18.0.0/ucd/) | Unicode-3.0 | 18.0.0; 17.0.0 | 15 | 0 | 0 | data/currencies, data/fixtures, data/language/ar, data/rules |
| [Unicode Standard Annex #9: Unicode Bidirectional Algorithm](https://www.unicode.org/reports/tr9/tr9-52.html) | Unicode-3.0 | Revision 52 (Unicode 18.0.0), 2026-09-01 | 18 | 0 | 0 | data/fixtures, data/rules |
| [W3C Arabic & Persian Layout Requirements](https://www.w3.org/TR/2025/DNOTE-alreq-20251002/) | W3C Document License | Group Draft Note 2025-10-02 | 22 | 0 | 0 | data/fixtures, data/rules |
| [W3C Internationalization: Declaring language in HTML](https://www.w3.org/International/questions/qa-html-language-declarations) | W3C Document License | — | 1 | 0 | 0 | data/rules |
| [W3C Internationalization: How to use Unicode controls for bidi text](https://www.w3.org/International/questions/qa-bidi-unicode-controls) | W3C Document License | — | 2 | 0 | 0 | data/rules |
| [W3C Internationalization: Inline markup and bidirectional text in HTML](https://www.w3.org/International/articles/inline-bidi-markup/) | W3C Document License | — | 7 | 0 | 0 | data/rules |
| [W3C Internationalization: Structural markup and right-to-left text in HTML](https://www.w3.org/International/questions/qa-html-dir) | W3C Document License | — | 6 | 0 | 0 | data/rules |
| [W3C Internationalization: Unicode Bidirectional Algorithm basics](https://www.w3.org/International/articles/inline-bidi-markup/uba-basics) | W3C Document License | — | 3 | 0 | 0 | data/rules |
| [W3C Web Content Accessibility Guidelines 2.2](https://www.w3.org/TR/WCAG22/) | W3C Document License | — | 1 | 0 | 0 | data/tokens/reference |
| [WAI-ARIA 1.2 (W3C Recommendation)](https://www.w3.org/TR/wai-aria-1.2/) | W3C-20150513 | REC-2023-06-06 | 54 | 0 | 0 | data/patterns |
| [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/) | W3C Document License | — | 4 | 0 | 0 | data/rules |
| [WAI-ARIA Authoring Practices Guide (APG)](https://github.com/w3c/aria-practices) | W3C-20150513 | 0f765e4dc33e966026114ac12a8380db1de3b787 | 45 | 0 | 0 | data/patterns |
| [Web Content Accessibility Guidelines (WCAG) 2.2](https://www.w3.org/TR/WCAG22/) | W3C Document License | W3C Recommendation 2024-12-12 | 15 | 0 | 0 | data/rules |
| [Wikipedia (ar): قائمة العملات المتداولة](https://ar.wikipedia.org/w/index.php?oldid=75971711) | CC-BY-SA-4.0 | revision 75971711 | 0 | 23 | 0 | data/currencies |
| [Wikipedia (en): List of circulating currencies](https://en.wikipedia.org/w/index.php?title=List_of_circulating_currencies&oldid=1384536529) | CC-BY-SA-4.0 | revision 1384536529 | 0 | 23 | 0 | data/currencies |
| [Wikipedia: Egyptian National Identity Card](https://en.wikipedia.org/wiki/Egyptian_National_Identity_Card) | CC-BY-SA-4.0, facts only | revision 1377865466 | 1 | 1 | 0 | reference/finance/national-id |
| [Wikipedia: International Bank Account Number](https://en.wikipedia.org/wiki/International_Bank_Account_Number) | CC-BY-SA-4.0, facts only | revision 1383718960 (2026-11-04) | 21 | 1 | 0 | data/finance/iban |
| [Wikipedia: Iraq National Card](https://en.wikipedia.org/wiki/Iraq_National_Card) | CC-BY-SA-4.0, facts only | revision 1368130530 | 1 | 1 | 0 | reference/finance/national-id |
| [Wikipedia: National identification number](https://en.wikipedia.org/wiki/National_identification_number) | CC-BY-SA-4.0, facts only | revision 1383726986 | 4 | 4 | 0 | reference/finance/national-id |
| [ZATCA: E-invoicing roll-out phases](https://zatca.gov.sa/en/E-Invoicing/Introduction/Pages/Roll-out-phases.aspx) | Government publication, facts only | page last updated 2026-09-01 | 2 | 2 | 0 | reference/finance/e-invoicing, reference/finance/vat |
| [ZATCA: Electronic Invoice XML Implementation Standard](https://zatca.gov.sa/ar/E-Invoicing/SystemsDevelopers/Documents/20230519_ZATCA_Electronic_Invoice_XML_Implementation_Standard_%20vF.pdf) | Government publication, facts only | 1.2 (2023-05-19) | 5 | 5 | 0 | reference/finance/commercial-register, reference/finance/e-invoicing, reference/finance/national-id, reference/finance/tax-id, reference/finance/vat |
| [ZATCA: Security Features Implementation Standards](https://zatca.gov.sa/ar/E-Invoicing/SystemsDevelopers/Documents/20230519_ZATCA_Electronic_Invoice_Security_Features_Implementation_Standards_vF.pdf) | Government publication, facts only | 1.2 (2023-05-19) | 2 | 2 | 0 | reference/finance/e-invoicing, reference/finance/vat |
| [ZATCA: VAT page (Arabic)](https://zatca.gov.sa/ar/RulesRegulations/VAT/Pages/default.aspx) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/vat |
| [ZATCA: What is e-invoicing (Fatoorah)](https://zatca.gov.sa/en/E-Invoicing/Introduction/Pages/What-is-e-invoicing.aspx) | Government publication, facts only | — | 1 | 1 | 0 | reference/finance/e-invoicing |
| [antd](https://www.npmjs.com/package/antd/v/6.7.0) | MIT | 6.7.0 | 1 | 0 | 0 | data/tokens/reference |
| [django-localflavor](https://github.com/django/django-localflavor) | BSD-3-Clause, facts only | 5.1 (commit dab72528e36b5f3883783c083cf729eb72e3a2f1) | 5 | 5 | 0 | reference/finance/national-id |
| [dralshehri/saudi-id-validator (luhncheck)](https://github.com/dralshehri/saudi-id-validator) | MIT, facts only | 26c4f875beb01d841ff5ebe072bf872ef3e1a9c2 | 1 | 1 | 0 | reference/finance/national-id |
| [hayzoUI (the owner's earlier prototype)](https://github.com/KareemQabil/hayzoui) | MIT | 9b4eb3271c64872768f0a5533796a8a36b67e6eb | 27 | 0 | 0 | data/fixtures, data/rules |
| [hayzoUI Ant Design parity matrix (project owner)](https://github.com/KareemQabil/hayzoui) | MIT | 9b4eb3271c64872768f0a5533796a8a36b67e6eb | 89 | 0 | 0 | data/catalog/universe |
| [hayzoUI master plan and contracts (project owner)](https://github.com/KareemQabil/hayzoui) | MIT | 9b4eb3271c64872768f0a5533796a8a36b67e6eb | 149 | 0 | 0 | data/catalog/universe |
| [iban.js](https://github.com/arhs/iban.js) | MIT | 0.0.14 | 13 | 1 | 0 | data/finance/iban |
| [ibantools](https://github.com/Simplify/ibantools) | MIT OR MPL-2.0 | 4.5.4 | 21 | 1 | 0 | data/finance/iban |
| [open-props](https://www.npmjs.com/package/open-props/v/1.7.23) | MIT | 1.7.23 | 1 | 0 | 0 | data/tokens/reference |
| [php-iban registry](https://github.com/globalcitizen/php-iban) | LGPL-3.0, facts only | 9dd1884d9b62235eceed0918e9538753ec5988cb | 19 | 3 | 0 | data/finance/iban |
| [python-stdnum](https://github.com/arthurdejong/python-stdnum) | LGPL-2.1-or-later, facts only | 006192e59be8ed6e08fd680256868a6c31eb2ba9 | 6 | 6 | 0 | reference/finance/tax-id, reference/finance/vat |
| [schwifty IBAN registry](https://github.com/mdomke/schwifty) | MIT | d407f23eae5eac2e0acd9a9db53d13ab8c78916f | 21 | 21 | 0 | data/finance/iban |
| [shadcn-ui/ui](https://github.com/shadcn-ui/ui) | MIT | dd41d19e2f80ff6891951f7ced74c2c9a650b065 | 1 | 0 | 0 | data/tokens/reference |
| [shadcn/ui](https://github.com/shadcn-ui/ui) | MIT | dd41d19e2f80ff6891951f7ced74c2c9a650b065 | 54 | 0 | 1 | data/catalog/universe, data/tokens/reference |
| [tailwindcss](https://www.npmjs.com/package/tailwindcss/v/4.3.5) | MIT | 4.3.5 | 2 | 0 | 0 | data/tokens/reference |
| [validator.js](https://github.com/validatorjs/validator.js) | MIT, facts only | 9ff342479591ca5a43cb30000195bcf55c1bbed9 | 2 | 2 | 0 | reference/finance/national-id |
