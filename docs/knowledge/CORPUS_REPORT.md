<div dir="rtl" lang="ar">

# تقرير قاعدة المعرفة المستوردة

ملف مولَّد، لا يُعدَّل باليد. يكتبه <span dir="ltr">`knowledge/tools/validate.mjs`</span> من الملفات المستوردة عند إيداع قاعدة المعرفة `b833d48`.

الأمر:

</div>

```bash
node knowledge/tools/validate.mjs --report
```

<div dir="rtl" lang="ar">

## النتيجة

| | |
|---|---:|
| ملفات مفحوصة | 582 |
| أخطاء (تُفشل الأداة) | 0 |
| ملاحظات (عيوب حقيقية في قاعدة المعرفة عند هذا الإيداع، لا تُصلَح هنا) | 191 |

«بلا أخطاء» تعني أن الملفات سليمة البنية ومتسقة فيما بينها. لا تعني أن المعلومات صحيحة.

## درجات الثقة على مستوى الملف

المجموعة هي المجلد، منسوبًا إلى <span dir="ltr">`knowledge/`</span>. ثقة الملف هي أدنى ثقة فيه، فهي تخفي ما تحتها: انظر الجدول التالي.

| المجموعة | ملفات | verified | needs-review | unverified |
|---|---:|---:|---:|---:|
| <span dir="ltr">`data/calendar`</span> | 7 | 7 | 0 | 0 |
| <span dir="ltr">`data/calendar/tables`</span> | 1 | 1 | 0 | 0 |
| <span dir="ltr">`data/catalog/universe`</span> | 149 | 0 | 149 | 0 |
| <span dir="ltr">`data/currencies`</span> | 25 | 2 | 23 | 0 |
| <span dir="ltr">`data/field-reports`</span> | 23 | 4 | 19 | 0 |
| <span dir="ltr">`data/finance/iban`</span> | 21 | 15 | 6 | 0 |
| <span dir="ltr">`data/fixtures`</span> | 17 | 8 | 9 | 0 |
| <span dir="ltr">`data/fonts`</span> | 63 | 63 | 0 | 0 |
| <span dir="ltr">`data/icons`</span> | 2 | 0 | 2 | 0 |
| <span dir="ltr">`data/language/ar`</span> | 26 | 26 | 0 | 0 |
| <span dir="ltr">`data/patterns`</span> | 54 | 0 | 54 | 0 |
| <span dir="ltr">`data/phone`</span> | 22 | 22 | 0 | 0 |
| <span dir="ltr">`data/regions`</span> | 22 | 0 | 22 | 0 |
| <span dir="ltr">`data/rules`</span> | 91 | 0 | 91 | 0 |
| <span dir="ltr">`data/tokens/reference`</span> | 14 | 13 | 1 | 0 |
| <span dir="ltr">`reference/finance/commercial-register`</span> | 2 | 2 | 0 | 0 |
| <span dir="ltr">`reference/finance/e-invoicing`</span> | 6 | 2 | 4 | 0 |
| <span dir="ltr">`reference/finance/national-id`</span> | 10 | 0 | 10 | 0 |
| <span dir="ltr">`reference/finance/tax-id`</span> | 11 | 6 | 5 | 0 |
| <span dir="ltr">`reference/finance/vat`</span> | 16 | 0 | 16 | 0 |
| **المجموع** | **582** | **171** | **411** | **0** |

## درجات الثقة داخل السجلات

ثلاث طبقات لا تراها الثقة على مستوى الملف: `fieldProvenance` (مصدر كل حقل في البلدان والعملات)، و`claims` (الادعاءات المؤرخة في `finance`)، و`reports` (كل بلاغ في بلاغات الخلل). من يولّد جدولًا من قاعدة المعرفة يقرأ هذه الطبقة، لا شارة الملف.

| المجموعة | الطبقة | مدخلات | verified | needs-review | unverified |
|---|---|---:|---:|---:|---:|
| <span dir="ltr">`data/currencies`</span> | `fieldProvenance` | 49 | 2 | 47 | 0 |
| <span dir="ltr">`data/field-reports`</span> | `reports` | 327 | 243 | 84 | 0 |
| <span dir="ltr">`data/finance/iban`</span> | `claims` | 27 | 21 | 6 | 0 |
| <span dir="ltr">`data/regions`</span> | `fieldProvenance` | 22 | 0 | 22 | 0 |
| <span dir="ltr">`reference/finance/commercial-register`</span> | `claims` | 2 | 2 | 0 | 0 |
| <span dir="ltr">`reference/finance/e-invoicing`</span> | `claims` | 37 | 30 | 7 | 0 |
| <span dir="ltr">`reference/finance/national-id`</span> | `claims` | 16 | 3 | 13 | 0 |
| <span dir="ltr">`reference/finance/tax-id`</span> | `claims` | 15 | 10 | 5 | 0 |
| <span dir="ltr">`reference/finance/vat`</span> | `claims` | 83 | 25 | 58 | 0 |

## الإحالات المتبادلة

«بلا هدف» خطأ: معرّف لا يشير إلى شيء. «من اتجاه واحد» ملاحظة: الرابط موجود لكنه غير متماثل، أو لا يصح إلا عبر معرّف بديل.

| الفحص | ما يتحقق منه | روابط مفحوصة | بلا هدف | من اتجاه واحد |
|---|---|---:|---:|---:|
| <span dir="ltr">`rule → fixture`</span> | <span dir="ltr">rule.data.fixtures[] names an existing fixture set</span> | 103 | 0 | 44 |
| <span dir="ltr">`fixture → rule`</span> | <span dir="ltr">fixture.data.rules[] and case.rules[] name existing rules</span> | 133 | 0 | 11 |
| <span dir="ltr">`rule → rule`</span> | <span dir="ltr">rule.data.related[] names existing rules</span> | 136 | 0 | 0 |
| <span dir="ltr">`fixture text ↔ code points`</span> | <span dir="ltr">a string in a fixture case and the code points recorded beside it are the same characters</span> | 505 | 0 | 0 |
| <span dir="ltr">`region ↔ currency`</span> | <span dir="ltr">region.currency names existing currencies, and each currency lists the region back</span> | 46 | 0 | 0 |
| <span dir="ltr">`region ↔ calendar`</span> | <span dir="ltr">region.calendars[] names existing calendars; calendar.preferredIn[] names existing regions</span> | 180 | 0 | 22 |
| <span dir="ltr">`region ↔ phone`</span> | <span dir="ltr">every region has a numbering plan with the same calling code</span> | 22 | 0 | 0 |
| <span dir="ltr">`IBAN → region`</span> | <span dir="ltr">every IBAN record belongs to a known region</span> | 21 | 0 | 0 |
| <span dir="ltr">`pattern → component`</span> | <span dir="ltr">pattern.data.components[] names existing components</span> | 135 | 0 | 0 |
| <span dir="ltr">`component → component`</span> | <span dir="ltr">component.data.dependsOn[] names existing components</span> | 146 | 0 | 0 |
| <span dir="ltr">`icon concept → mirror rule`</span> | <span dir="ltr">every concept of the core set names an existing mirror rule</span> | 354 | 0 | 0 |

## مجموعات حالات الاختبار

| المجموعة | الطريقة | الثقة | حالات | بلا نتيجة متوقعة | قواعد مذكورة |
|---|---|---|---:|---:|---:|
| <span dir="ltr">`amounts-harvested`</span> | `extracted` | `verified` | 18 | 0 | 5 |
| <span dir="ltr">`amounts`</span> | `authored` | `needs-review` | 69 | 6 | 9 |
| <span dir="ltr">`dates`</span> | `derived` | `needs-review` | 95 | 4 | 6 |
| <span dir="ltr">`formatting-harvested`</span> | `extracted` | `verified` | 4 | 0 | 2 |
| <span dir="ltr">`mixed-direction`</span> | `derived` | `verified` | 86 | 0 | 10 |
| <span dir="ltr">`mixed-text-runs-harvested`</span> | `extracted` | `verified` | 15 | 0 | 1 |
| <span dir="ltr">`names`</span> | `authored` | `needs-review` | 102 | 0 | 7 |
| <span dir="ltr">`numerals-in-copy`</span> | `authored` | `needs-review` | 20 | 0 | 3 |
| <span dir="ltr">`phone-inputs`</span> | `authored` | `needs-review` | 34 | 4 | 5 |
| <span dir="ltr">`phones-harvested`</span> | `extracted` | `verified` | 6 | 0 | 1 |
| <span dir="ltr">`plural-agreement`</span> | `authored` | `needs-review` | 102 | 0 | 2 |
| <span dir="ltr">`properties-harvested`</span> | `researched` | `needs-review` | 11 | 0 | 0 |
| <span dir="ltr">`search-harvested`</span> | `extracted` | `verified` | 7 | 0 | 2 |
| <span dir="ltr">`search-pairs`</span> | `authored` | `needs-review` | 40 | 0 | 5 |
| <span dir="ltr">`table-harvested`</span> | `extracted` | `verified` | 16 | 0 | 2 |
| <span dir="ltr">`text-stress`</span> | `authored` | `needs-review` | 66 | 0 | 9 |
| <span dir="ltr">`unicode-bidi-conformance`</span> | `derived` | `verified` | 2 | 0 | 1 |
| **المجموع** | | | **693** | **14** | |

ما نُفِّذ من هذه الحالات فعلًا وما تُخطّي وسببه في <span dir="ltr">`knowledge/conformance/COVERAGE.md`</span>.

## المصادر

235 زوجًا من (مصدر، رخصة)، منها 8 مذكورة داخل السجلات وحدها. تواريخ الاسترجاع: `2026-11-11` في 2085 استشهادًا. القائمة الكاملة بالرخص في <span dir="ltr">`knowledge/NOTICE.md`</span>.

## الأخطاء

لا أخطاء.

## الملاحظات

### `ENV-SCHEMA-POINTER` — 63

الحقل `$schema` مسار نسبي إلى موضع المخطط في الفرع الأصلي؛ المخططات هنا في `knowledge/schema/`. الملفات لم تُعدَّل.

</div>

- `data/fonts/alan-sans.json`: $schema is "../schema/font.schema.json"; schemas now live in knowledge/schema/
- `data/fonts/alexandria.json`: $schema is "../schema/font.schema.json"; schemas now live in knowledge/schema/
- `data/fonts/alkalami.json`: $schema is "../schema/font.schema.json"; schemas now live in knowledge/schema/
- `data/fonts/almarai.json`: $schema is "../schema/font.schema.json"; schemas now live in knowledge/schema/
- `data/fonts/alyamama.json`: $schema is "../schema/font.schema.json"; schemas now live in knowledge/schema/
- `data/fonts/amiri-quran.json`: $schema is "../schema/font.schema.json"; schemas now live in knowledge/schema/
- … and 57 more

<div dir="rtl" lang="ar">

### `FX-NO-EXPECTED` — 14

حالة اختبار بلا نتيجة متوقعة. لا تُنفَّذ ولا تُحسب ناجحة.

</div>

- `data/fixtures/amounts.json`: AM-080 has no expected value
- `data/fixtures/amounts.json`: AM-081 has no expected value
- `data/fixtures/amounts.json`: AM-082 has no expected value
- `data/fixtures/amounts.json`: AM-083 has no expected value
- `data/fixtures/amounts.json`: AM-084 has no expected value
- `data/fixtures/amounts.json`: AM-085 has no expected value
- … and 8 more

<div dir="rtl" lang="ar">

### `SRC-NESTED-ONLY` — 8

مصدر مذكور داخل السجلات وحدها، فلا يظهر في `knowledge/docs/SOURCES.md` المنقولة. كل هذه المصادر مسرودة في `knowledge/NOTICE.md`.

</div>

- `data/currencies/AED.json`: "Central Bank of the UAE: press release, new Dirham symbol" (Official publication; facts only) is cited only inside 1 record(s), never at file level
- `data/currencies/AED.json`: "Wikipedia (en): List of circulating currencies" (CC-BY-SA-4.0) is cited only inside 23 record(s), never at file level
- `data/currencies/AED.json`: "Wikipedia (ar): قائمة العملات المتداولة" (CC-BY-SA-4.0) is cited only inside 23 record(s), never at file level
- `data/currencies/OMR.json`: "Oman Observer: Symbol for Omani Rial launched" (Press report; facts only) is cited only inside 1 record(s), never at file level
- `data/currencies/OMR.json`: "Central Bank of Oman: news item 700 (not retrievable on the retrieval date)" (Official publication; facts only) is cited only inside 1 record(s), never at file level
- `data/currencies/SAR.json`: "Saudi Central Bank (SAMA): Saudi riyal symbol" (Official publication; facts only) is cited only inside 1 record(s), never at file level
- … and 2 more

<div dir="rtl" lang="ar">

### `XR-CALENDAR-CLDR-ID` — 22

سجلات البلدان تسمّي التقويم الميلادي `gregorian`، ومعرّف سجل التقويم `gregory` (و`gregorian` هو `cldrId` فيه). الربط بالمعرّف `id` يفشل لكل بلد؛ اربط عبر `cldrId`.

</div>

- `data/regions/AE.json`: AE names calendar "gregorian"; the calendar record's id is "gregory" ("gregorian" is its cldrId)
- `data/regions/BH.json`: BH names calendar "gregorian"; the calendar record's id is "gregory" ("gregorian" is its cldrId)
- `data/regions/DJ.json`: DJ names calendar "gregorian"; the calendar record's id is "gregory" ("gregorian" is its cldrId)
- `data/regions/DZ.json`: DZ names calendar "gregorian"; the calendar record's id is "gregory" ("gregorian" is its cldrId)
- `data/regions/EG.json`: EG names calendar "gregorian"; the calendar record's id is "gregory" ("gregorian" is its cldrId)
- `data/regions/IQ.json`: IQ names calendar "gregorian"; the calendar record's id is "gregory" ("gregorian" is its cldrId)
- … and 16 more

<div dir="rtl" lang="ar">

### `XR-FIXTURE-NO-RULE` — 1

مجموعة حالات لا تذكر أي قاعدة على مستوى المجموعة.

</div>

- `data/fixtures/properties-harvested.json`: properties-harvested names no rule at set level

<div dir="rtl" lang="ar">

### `XR-REGION-NO-IBAN` — 1

بلد بلا سجل IBAN.

</div>

- `data/regions/SY.json`: SY has no IBAN record

<div dir="rtl" lang="ar">

### `XR-RULE-FIXTURE-ONE-WAY` — 55

رابط من اتجاه واحد بين قاعدة ومجموعة حالات: أحد الطرفين يذكر الآخر ولا يذكره الآخر. مخطط المعرفة يأخذ اتحاد الاتجاهين.

</div>

- `data/rules/R-A11Y-004.json`: R-A11Y-004 names fixture set "text-stress", which does not name R-A11Y-004 back
- `data/rules/R-A11Y-005.json`: R-A11Y-005 names fixture set "formatting-harvested", which does not name R-A11Y-005 back
- `data/rules/R-A11Y-005.json`: R-A11Y-005 names fixture set "mixed-direction", which does not name R-A11Y-005 back
- `data/rules/R-A11Y-006.json`: R-A11Y-006 names fixture set "text-stress", which does not name R-A11Y-006 back
- `data/rules/R-BIDI-005.json`: R-BIDI-005 names fixture set "mixed-text-runs-harvested", which does not name R-BIDI-005 back
- `data/rules/R-BIDI-010.json`: R-BIDI-010 names fixture set "mixed-text-runs-harvested", which does not name R-BIDI-010 back
- … and 49 more

<div dir="rtl" lang="ar">

### `XR-RULE-NO-FIXTURE` — 27

قاعدة لا تذكر أي مجموعة حالات. فحوصها نثر فقط، فلا يمكن تنفيذها.

</div>

- `data/rules/R-A11Y-001.json`: R-A11Y-001 names no fixture set; its checks are prose only
- `data/rules/R-A11Y-002.json`: R-A11Y-002 names no fixture set; its checks are prose only
- `data/rules/R-A11Y-003.json`: R-A11Y-003 names no fixture set; its checks are prose only
- `data/rules/R-A11Y-007.json`: R-A11Y-007 names no fixture set; its checks are prose only
- `data/rules/R-BIDI-002.json`: R-BIDI-002 names no fixture set; its checks are prose only
- `data/rules/R-BIDI-013.json`: R-BIDI-013 names no fixture set; its checks are prose only
- … and 21 more

<div dir="rtl" lang="ar">

## ما لا تفحصه الأداة

- صحة أي قيمة. نتيجة متوقعة في حالة اختبار قد تكون خطأ، والأداة لا تعرف.
- فحوص القواعد (`checks`): جمل نثرية، لا تُنفَّذ. الرابط الوحيد القابل للتنفيذ من قاعدة هو `fixtures`.
- قائمة معرّفات المحرّكات (`engines`) في فهرس المكوّنات: القائمة المغلقة في وثيقة بقيت في الفرع `knowledge-base`.
- أن الرخصة المذكورة لمصدر هي رخصته فعلًا، أو أن النص أُعيدت صياغته ولم يُنسخ.
- اتفاق القيم مع ICU أو CLDR في بيئة التشغيل. إصدار CLDR في قاعدة المعرفة (49) أحدث مما في Node 22 (48).

</div>
