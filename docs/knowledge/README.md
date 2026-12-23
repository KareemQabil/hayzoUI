<div dir="rtl" lang="ar">

# من بلاغ خلل إلى اختبار يعمل

هذا الدليل يشرح كيف تتحول مشكلة رآها الناس في مكتبة أخرى إلى قاعدة، ثم إلى عقد تقني، ثم إلى حالات اختبار، ثم إلى وحدة تدّعي التنفيذ ويُفحص ادعاؤها. ويشرح كيف تضيف قاعدة أو معلومة عن بلد. القرار في [ADR 0005](../adr/0005-the-research-corpus-becomes-executable-knowledge.md)، ووصف المجلد في [<span dir="ltr">`knowledge/README.md`</span>](../../knowledge/README.md).

## السلسلة

| الحلقة | أين تعيش | من يكتبها |
|---|---|---|
| ١. المشكلة | <span dir="ltr">`knowledge/data/field-reports/<library>.json`</span>: بلاغ حقيقي، وملخصه، والدرس المستفاد منه | الباحث، في الفرع `knowledge-base` |
| ٢. الدليل | مصادر القاعدة ومراجعها في سجلها، وروابطها ببلاغات الخلل في <span dir="ltr">`knowledge/graph/evidence.json`</span> | الباحث للمصادر؛ والروابط تُكتب هنا |
| ٣. القاعدة | <span dir="ltr">`knowledge/data/rules/R-<AREA>-NNN.json`</span> | الباحث، في الفرع |
| ٤. العقد التقني | <span dir="ltr">`knowledge/graph/claims.json`</span>: ما تضمنه دالة بعينها، في جملة يمكن اختبارها | صاحب الوحدة |
| ٥. حالات الاختبار | <span dir="ltr">`knowledge/data/fixtures/<set>.json`</span>، وموائمها في <span dir="ltr">`knowledge/conformance/adapters/<set>.ts`</span> | الباحث للحالات؛ صاحب الوحدة للموائم |
| ٦. التنفيذ | الوحدة نفسها في <span dir="ltr">`packages/`</span> | صاحب الوحدة |

ويجمع <span dir="ltr">`knowledge/graph/graph.json`</span> الحلقات الست في عقدة لكل قاعدة، ويعطيها حالة: `unclaimed` ثم `claimed` ثم `executable` ثم `passing`. الحالتان الأخيرتان يقررهما فحص المطابقة وحده.

## مثال كامل: حقل هاتف يرفض الأرقام العربية المشرقية

كل ما في هذا المثال منقول من الملفات كما هي عند إيداع قاعدة المعرفة `b833d48`. والاختبار `KN-39` يتحقق من أن حلقاته ما زالت موجودة.

### ١. المشكلة

سجل القاعدة `R-NUM-001` يصفها هكذا:

> لوحات المفاتيح العربية تكتب أرقامًا مشرقية (<span dir="ltr">«٠-٩»</span>) أو فارسية (<span dir="ltr">«۰-۹»</span>)، وكثير من الحقول ترفضها أو تحذفها دون إشعار.

ومن يكتب رقم هاتفه <span dir="ltr">`٠١٠١٢٣٤٥٦٧٨`</span> في حقل يرفضه لا يعرف لماذا: الرقم صحيح.

### ٢. الدليل

في <span dir="ltr">`knowledge/data/field-reports/base-ui.json`</span> بلاغ موسوم `verified`:

</div>

```json
{
  "url": "https://github.com/mui/base-ui/issues/4718",
  "number": 4718,
  "title": "[number field] Persian digit keyboard input is silently blocked",
  "category": "numerals",
  "summary": "Typing digits with a Persian keyboard layout into the number field did nothing: the key filter rejected Extended Arabic-Indic digits before parsing, although Arabic-Indic and full-width digits were accepted.",
  "lesson": "Input filtering and parsing share one digit table generated from Unicode data; fixture: typing ۱۲۳ (arabext), ١٢٣ (arab) and 123 all produce 123.",
  "confidence": "verified"
}
```

<div dir="rtl" lang="ar">

ما يقوله البلاغ وما لا يقوله: الخلل كان في حقل أرقام لا في حقل هاتف، وفي الأرقام الفارسية لا المشرقية. قاعدة المعرفة ليس فيها بلاغ عن حقل هاتف بعينه. الذي يربط البلاغ بحقل الهاتف هو القاعدة: تنطبق على <span dir="ltr">`phone-input`</span>، وأحد فحوصها عن الهاتف نصًّا.

والربط بين البلاغ والقاعدة ليس في قاعدة المعرفة. هو سطر في <span dir="ltr">`knowledge/graph/evidence.json`</span>، كُتب هنا باجتهاد ووُسم `needs-review`:

</div>

```json
{
  "rule": "R-NUM-001",
  "basis": "fr-digits-typing-all-systems",
  "scenario": "Typing 123, ١٢٣ and ۱۲۳ into number and date fields yields 123; the display numbering system stays the configured one.",
  "reports": ["base-ui#4718", "react-spectrum#6623", "mui-x#14458"]
}
```

<div dir="rtl" lang="ar">

### ٣. القاعدة

من <span dir="ltr">`knowledge/data/rules/R-NUM-001.json`</span> (مختصرًا):

</div>

```json
{
  "kind": "rule",
  "id": "R-NUM-001",
  "provenance": { "method": "extracted", "confidence": "needs-review" },
  "data": {
    "title": { "ar": "اقبل كل أنظمة الأرقام في الإدخال", "en": "Accept every numeral system on input" },
    "statement": { "ar": "اقبل الأرقام اللاتينية والمشرقية والفارسية، وحوّلها صراحة إلى صيغة قياسية قبل التحقق. اعرض التحويل في واجهات الشرح لا في واجهة العميل." },
    "severity": "must",
    "appliesTo": ["numeric-input", "currency-input", "phone-input"],
    "checks": ["A phone field accepts \"٠١٠١٢٣٤٥٦٧٨\" and stores the same E.164 value as for \"01012345678\"."],
    "fixtures": ["amounts-harvested", "phones-harvested", "amounts", "phone-inputs"],
    "status": "proposed"
  }
}
```

<div dir="rtl" lang="ar">

الفحص (`checks`) جملة تُقرأ ولا تُنفَّذ. ما يُنفَّذ هو `fixtures`: أسماء مجموعات الحالات.

### ٤. العقد التقني

القاعدة تقول ما يجب. العقد يقول أي دالة تضمنه وبماذا. في <span dir="ltr">`knowledge/graph/claims.json`</span>:

</div>

```json
{
  "id": "phone-eg",
  "import": "@hayzo/arabic",
  "path": "packages/arabic/src/phone.ts",
  "status": "exists",
  "claims": [
    {
      "rule": "R-NUM-001",
      "exports": ["parsePhoneEG"],
      "contract": {
        "ar": "parsePhoneEG تقبل رقم المحمول المصري بالأرقام اللاتينية والعربية المشرقية والفارسية وتُرجع القيمة نفسها.",
        "en": "parsePhoneEG accepts an Egyptian mobile number in Latin, Arabic-Indic and Extended Arabic-Indic digits and returns the same value."
      }
    }
  ]
}
```

<div dir="rtl" lang="ar">

هذا ادعاء. يرفع القاعدة من `unclaimed` إلى `claimed` ولا يثبت شيئًا.

### ٥. حالات الاختبار

من <span dir="ltr">`phones-harvested`</span> (`verified`) و<span dir="ltr">`phone-inputs`</span> (`needs-review`):

| الحالة | المدخل | المتوقع |
|---|---|---|
| `PH-F02` | <span dir="ltr">`٠١٠١٢٣٤٥٦٧٨`</span> — أرقام عربية مشرقية | <span dir="ltr">`{ "status": "valid", "e164": "+201012345678" }`</span> |
| `PI-001` | <span dir="ltr">`۰۱۰۱۲۳۴۵۶۷۸`</span> — أرقام فارسية | <span dir="ltr">`{ "status": "valid", "e164": "+201012345678" }`</span> |
| `PI-007` | <span dir="ltr">`+٢٠ ١٠ ١٢٣٤ ٥٦٧٨`</span> — دولي بأرقام مشرقية ومسافات | <span dir="ltr">`{ "status": "valid", "e164": "+201012345678" }`</span> |
| `PI-019` | <span dir="ltr">`0101234567٨`</span> — نظامان في رقم واحد | <span dir="ltr">`{ "status": "valid", "e164": "+201012345678" }`</span> |
| `PH-F06` | <span dir="ltr">`010l2345678`</span> — حرف لاتيني يشبه الرقم ١ | <span dir="ltr">`{ "status": "invalid", "error": "invalid-character" }`</span> |

الحالة الأخيرة هي الوجه الآخر للقاعدة: قبول كل الأرقام لا يعني قبول ما ليس رقمًا.

### ٦. الموائم

الحالة بيانات، والدالة كود. الموائم يقول كيف تُشغَّل هذه على تلك. من <span dir="ltr">`knowledge/conformance/adapters/shared/phone-eg.ts`</span>:

</div>

```ts
run(c) {
  const expected = c.expected as PhoneExpected
  const result = parsePhoneEG((c.input as PhoneInput).text)
  const actual: Record<string, unknown> = { status: result.status }
  if ('e164' in expected) actual.e164 = result.e164
  if ('error' in expected) actual.error = result.error?.code
  return actual
},
expected: (c) => c.expected,
```

<div dir="rtl" lang="ar">

والموائم نفسه يقول ما لا يستطيع تشغيله: حالات السعودية والإمارات تُتخطّى بالسبب <span dir="ltr">`needs-module`</span>، لأن `parsePhoneEG` للمحمول المصري وحده.

### ٧. التشغيل

</div>

```bash
pnpm exec vitest run knowledge/conformance -t "PH-F02"
```

<div dir="rtl" lang="ar">

كل حالة اختبارٌ باسمها: <span dir="ltr">`PH-F02 phones-harvested: valid, EG`</span>. والتشغيل الكامل (من دون <span dir="ltr">`-t`</span>) يكتب <span dir="ltr">`results.json`</span> و<span dir="ltr">`COVERAGE.md`</span> ويعيد بناء المخطط.

### ٨. الحالة

عقدة `R-NUM-001` في <span dir="ltr">`knowledge/graph/graph.json`</span> اليوم: `executable`، لا `passing`. من 131 حالة مرتبطة بها، 121 لها نتيجة متوقعة، نُفِّذ منها 101 ونجحت كلها، وكلها على وحدتين تدّعيان القاعدة (`amount` و<span dir="ltr">`phone-eg`</span>). الباقي: ثلاث حالات هاتف سعودية وإماراتية تنتظر محلّل الهاتف المتعدد البلدان، و16 حالة جدول بلا موائم، وخاصية نثرية واحدة (`PROP-01`) لا تُنفَّذ من البيانات. القاعدة لا تصير `passing` إلا حين تُنفَّذ كل حالاتها ذات النتيجة المتوقعة على وحدة تدّعيها وتنجح.

هذه هي السلسلة: من يقرأ العقدة يعرف من أين جاءت القاعدة، ومن يدّعي تنفيذها، وبماذا فُحص الادعاء، وما الذي لم يُفحص بعد.

## كيف تضيف قاعدة

الملفات تحت <span dir="ltr">`knowledge/data/`</span> نسخة مثبَّتة من الفرع `knowledge-base`، يحرسها sha256 لكل ملف. **لا تعدّلها هنا**: التعديل يُفشل `KN-02`. القاعدة تُضاف في الفرع، ثم يُعاد الاستيراد.

**في الفرع `knowledge-base`**، واقرأ أولًا [بروتوكول البحث](../../knowledge/docs/RESEARCH_PROTOCOL.md) و[نموذج البيانات](../../knowledge/docs/DATA_MODEL.md):

1. أنشئ <span dir="ltr">`data/rules/R-<AREA>-NNN.json`</span> بالغلاف الكامل. لكل مصدر خمسة أشياء لا يُستغنى عن أحدها: اسمه، ورابطه، وإصداره أو إيداعه، ورخصته، وتاريخ استرجاعه.

</div>

```json
{
  "kind": "rule",
  "schemaVersion": 1,
  "id": "R-PHONE-004",
  "provenance": {
    "method": "researched",
    "confidence": "needs-review",
    "sources": [
      {
        "name": "اسم المصدر كما يُستشهد به",
        "url": "https://example.org/the-exact-page",
        "version": "الإصدار أو الإيداع أو «page read 2026-12-23»",
        "license": "معرّف SPDX إن وُجد، وإلا اسم الرخصة كما هو",
        "retrievedAt": "2026-12-23"
      }
    ],
    "notes": "ما الذي قُرئ، وما الذي أُعيدت صياغته، وما الذي يحتاج إلى مراجع."
  },
  "data": {
    "id": "R-PHONE-004",
    "title": { "ar": "…", "en": "…" },
    "statement": { "ar": "…", "en": "…" },
    "rationale": { "ar": "…", "en": "…" },
    "area": "phone",
    "severity": "must",
    "appliesTo": ["phone-input"],
    "checks": ["جملة واحدة يمكن لشخص أن يتحقق منها."],
    "origin": "new",
    "status": "proposed",
    "fixtures": ["phone-inputs"]
  }
}
```

<div dir="rtl" lang="ar">

2. الثقة `needs-review` ما لم تُراجَع القاعدة على مصدر أولي. والنص العربي الذي لم يأتِ من مصدر عربي موثوق يبقى `needs-review` إلى أن يراجعه محرر عربي.
3. المعلومات تُسجَّل، والنثر لا يُنسخ: أعد الصياغة ولا تلصق نص وثيقة. واستخدم فقط ما تسمح رخصته بإعادة توزيع ما تحتفظ به.
4. اذكر في `fixtures` مجموعة حالات تختبر القاعدة، وأضف معرّف القاعدة إلى `rules` في تلك المجموعة، وأضف حالات تخصها. قاعدة بلا مجموعة تبقى نثرًا لا يُنفَّذ.
5. شغّل أداة التحقق في الفرع وأودِع.

**في هذا المستودع:**

6. غيّر `CORPUS_COMMIT` في <span dir="ltr">`knowledge/tools/import.mjs`</span> إلى الإيداع الجديد، ثم:

</div>

```bash
node knowledge/tools/import.mjs --from <نسخة من الفرع عند ذلك الإيداع>
node knowledge/tools/validate.mjs --report
node knowledge/tools/notice.mjs
pnpm exec vitest run knowledge/conformance knowledge/tools knowledge/graph
```

<div dir="rtl" lang="ar">

7. راجع فرق <span dir="ltr">`knowledge/MANIFEST.json`</span>: يجب ألا يتغير فيه إلا ما قصدته. بعض الاختبارات يثبّت أعدادًا من الإيداع الحالي (عدد الملفات، وعدد القواعد)، فحدّثها مع الاستيراد.
8. إن ظهر نص رخصة جديد توقّف <span dir="ltr">`notice.mjs`</span> وطلب قرارًا. اكتبه في <span dir="ltr">`knowledge/tools/licences.json`</span>: نوع الرخصة، وهل تُشحن قيمة مشتقة من المصدر (`ok` أو `notice` أو `review` أو `never`)، ولماذا.
9. إن كان في قاعدة المعرفة بلاغ خلل يسند القاعدة، أضف الرابط إلى <span dir="ltr">`knowledge/graph/evidence.json`</span>. لا تضف رابطًا إلا إن كان البلاغ يُظهر الخلل الذي تمنعه القاعدة.
10. القاعدة الآن `unclaimed`. صاحب الوحدة التي تنفّذها يكتب الادعاء والعقد في <span dir="ltr">`knowledge/graph/claims.json`</span>، ويوصل الموائم إن لم يكن موصولًا. انظر [<span dir="ltr">`knowledge/graph/README.md`</span>](../../knowledge/graph/README.md) و[<span dir="ltr">`knowledge/conformance/README.md`</span>](../../knowledge/conformance/README.md).

## كيف تضيف معلومة عن بلد

الطريق نفسه: في الفرع، ثم إعادة استيراد. وما يخص المعلومة:

- **البلدان المدعومة في هذا الإصدار مصر والسعودية.** معلومة عن بلد آخر تُسجَّل في قاعدة المعرفة ولا تجعل البلد مدعومًا؛ الكود يجيب «غير مدعوم» إلى أن يُقرَّر غير ذلك ([ADR 0006](../adr/0006-egypt-and-saudi-arabia-first-everything-else-says-so.md)).
- **المجهول يبقى مجهولًا.** احذف الحقل الاختياري ولا تخمّن قيمته، واذكر الفجوة. قيمة افتراضية عالمية في CLDR ليست معلومة عن البلد.
- **إن كانت المعلومة تُسحب آليًّا** (CLDR، libphonenumber، قاعدة بيانات المناطق الزمنية)، فالذي يتغير سكربت الاستخراج في الفرع وإصدار المصدر المثبَّت، لا ملف البيانات باليد.
- **إن كانت مبحوثة أو مكتوبة باليد**، فسجّل مصدرها هي، لا مصدر الملف، في `fieldProvenance`:

</div>

```json
{
  "path": "subunit",
  "method": "researched",
  "confidence": "needs-review",
  "sources": [
    {
      "name": "البنك المركزي المصري: فئات العملة المتداولة",
      "url": "https://example.org/the-exact-page",
      "version": "page read 2026-12-23",
      "license": "Official publication; facts only",
      "retrievedAt": "2026-12-23"
    }
  ],
  "note": "ما الذي أُخذ من المصدر بالضبط، وما الذي لم يُؤخذ."
}
```

<div dir="rtl" lang="ar">

- `path` يشير إلى الحقل داخل `data`، وأداة التحقق ترفض مسارًا لا يشير إلى شيء. والحقل `verified` فقط إن أُخذ آليًّا من مصدر موثوق أو روجع على مصدر أولي؛ مصدر ثانوي أو معرفة من الذاكرة `needs-review`. وثقة الملف أدنى ثقة فيه.
- **المعلومات التي تتغير** (نسبة ضريبة، إلزام فوترة) تُكتب ادعاءً في `claims` له مصدره وتاريخه `asOf` وثقته. وهي مادة مرجعية تحت <span dir="ltr">`knowledge/reference/finance/`</span>: لا تُولَّد منها جداول، وليست مشورة.
- **بعد الاستيراد** أعد توليد الجدول الذي يقرأ الحقل وتحقق منه، والعلامة `needs-review` تنتقل معه إلى الجدول وإلى README الوحدة:

</div>

```bash
node knowledge/compile/currencies.mjs
node knowledge/compile/currencies.mjs --check
```

<div dir="rtl" lang="ar">

- **راجع الرخصة قبل الشحن.** <span dir="ltr">`knowledge/NOTICE.md`</span> يسرد ما يحتاج إلى قرار. مثال قائم: أسماء الوحدات الفرعية للعملات (قرش، هللة، فلس) مصدرها قائمتان في ويكيبيديا برخصة CC-BY-SA-4.0، وهي في جدول العملات المولَّد اليوم.

## ما لا تقوله هذه السلسلة

- حالة ناجحة تعني أن الدالة أعطت ما تتوقعه قاعدة المعرفة. لا تعني أن ما تتوقعه قاعدة المعرفة صحيح: القواعد الـ91 كلها `needs-review`، وأكثر من نصف مجموعات الحالات كذلك.
- قاعدة `passing` نجحت حالاتها المرتبطة بها على وحدة تدّعيها. فحوصها النثرية لم يفحصها شيء. وهي اليوم أربع قواعد من 91.
- الدليل كله اختبارات وحدة في Node. لا متصفح، ولا قارئ شاشة، ولا جهاز.
- 493 حالة من 693 لم تُنفَّذ بعد. قائمتها بأسبابها في [<span dir="ltr">`knowledge/conformance/COVERAGE.md`</span>](../../knowledge/conformance/COVERAGE.md).
- تقرير حالة قاعدة المعرفة المستوردة، بأعدادها وعيوبها المعروفة: [<span dir="ltr">`CORPUS_REPORT.md`</span>](CORPUS_REPORT.md).

</div>
