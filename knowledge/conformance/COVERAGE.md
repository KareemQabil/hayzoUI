<div dir="rtl" lang="ar">

# تغطية فحص المطابقة

ملف مولَّد، لا يُعدَّل باليد. يكتبه <span dir="ltr">`knowledge/conformance/conformance.test.ts`</span> في كل تشغيل كامل، من حالات قاعدة المعرفة عند الإيداع `b833d48`.

الأمر:

</div>

```bash
pnpm exec vitest run knowledge/conformance
```

<div dir="rtl" lang="ar">

## الحصيلة

| | |
|---|---:|
| حالات في قاعدة المعرفة | 693 |
| نُفِّذت | 200 |
| نجحت | 200 |
| فشلت | 0 |
| تُخطّيت مع ذكر السبب | 493 |

الحالة المتخطّاة ليست ناجحة ولا تُحسب كذلك. والنجاح يعني أن الدالة أعطت ما تتوقعه قاعدة المعرفة، لا أن ما تتوقعه قاعدة المعرفة صحيح: أغلب المجموعات موسوم `needs-review`. والدليل اختبارات وحدة في Node وحدها.

## المجموعات

| المجموعة | ثقتها | الموائم | الوحدة | الدوال | حالات | نُفِّذت | نجحت | فشلت | تُخطّيت |
|---|---|---|---|---|---:|---:|---:|---:|---:|
| <span dir="ltr">`amounts-harvested`</span> | `verified` | يعمل | <span dir="ltr">`amount`</span> | <span dir="ltr">`parseAmount`</span> | 18 | 18 | 18 | 0 | 0 |
| <span dir="ltr">`amounts`</span> | `needs-review` | يعمل | <span dir="ltr">`amount`</span> | <span dir="ltr">`parseAmount`</span> | 69 | 63 | 63 | 0 | 6 |
| <span dir="ltr">`dates`</span> | `needs-review` | هيكل | <span dir="ltr">`date`</span> | — | 95 | 0 | 0 | 0 | 95 |
| <span dir="ltr">`formatting-harvested`</span> | `verified` | يعمل | <span dir="ltr">`amount`</span> | <span dir="ltr">`formatAmount`</span>، <span dir="ltr">`formatPhoneEG`</span>، <span dir="ltr">`nationalPhoneEG`</span>، <span dir="ltr">`toDisplayDigits`</span> | 4 | 4 | 4 | 0 | 0 |
| <span dir="ltr">`mixed-direction`</span> | `verified` | هيكل | <span dir="ltr">`bidi`</span> | — | 86 | 0 | 0 | 0 | 86 |
| <span dir="ltr">`mixed-text-runs-harvested`</span> | `verified` | يعمل | <span dir="ltr">`bidi-runs`</span> | <span dir="ltr">`scriptRuns`</span> | 15 | 15 | 15 | 0 | 0 |
| <span dir="ltr">`names`</span> | `needs-review` | لا يوجد | — | — | 102 | 0 | 0 | 0 | 102 |
| <span dir="ltr">`numerals-in-copy`</span> | `needs-review` | يعمل | <span dir="ltr">`digits`</span> | <span dir="ltr">`localizeNumbers`</span> | 20 | 20 | 20 | 0 | 0 |
| <span dir="ltr">`phone-inputs`</span> | `needs-review` | يعمل | <span dir="ltr">`phone-eg`</span> | <span dir="ltr">`parsePhoneEG`</span> | 34 | 27 | 27 | 0 | 7 |
| <span dir="ltr">`phones-harvested`</span> | `verified` | يعمل | <span dir="ltr">`phone-eg`</span> | <span dir="ltr">`parsePhoneEG`</span> | 6 | 6 | 6 | 0 | 0 |
| <span dir="ltr">`plural-agreement`</span> | `needs-review` | هيكل | <span dir="ltr">`plural`</span> | — | 102 | 0 | 0 | 0 | 102 |
| <span dir="ltr">`properties-harvested`</span> | `needs-review` | لا يوجد | — | — | 11 | 0 | 0 | 0 | 11 |
| <span dir="ltr">`search-harvested`</span> | `verified` | يعمل | <span dir="ltr">`search`</span> | <span dir="ltr">`matchDigits`</span>، <span dir="ltr">`matchText`</span>، <span dir="ltr">`similarNames`</span> | 7 | 7 | 7 | 0 | 0 |
| <span dir="ltr">`search-pairs`</span> | `needs-review` | يعمل | <span dir="ltr">`search`</span> | <span dir="ltr">`matchText`</span> | 40 | 40 | 40 | 0 | 0 |
| <span dir="ltr">`table-harvested`</span> | `verified` | لا يوجد | — | — | 16 | 0 | 0 | 0 | 16 |
| <span dir="ltr">`text-stress`</span> | `needs-review` | لا يوجد | — | — | 66 | 0 | 0 | 0 | 66 |
| <span dir="ltr">`unicode-bidi-conformance`</span> | `verified` | هيكل | <span dir="ltr">`bidi`</span> | — | 2 | 0 | 0 | 0 | 2 |

عمود «الوحدة» معرّف الوحدة في <span dir="ltr">`knowledge/graph/claims.json`</span>.

## الحالات الفاشلة

لا حالات فاشلة في هذا التشغيل.

## أسباب التخطّي

| السبب | معناه | حالات |
|---|---|---:|
| `no-expected` | لا نتيجة متوقعة للحالة في قاعدة المعرفة | 14 |
| `adapter-stub` | موائم المجموعة هيكل ينتظر وحدته | 281 |
| `no-adapter` | لا موائم للمجموعة بعد؛ السبب في ملف الموائم | 184 |
| `needs-module` | الموائم يعمل، لكن لا دالة بعد لهذه الحالة | 3 |
| `not-machine-checkable` | لا يمكن للآلة فحص النتيجة المتوقعة من البيانات وحدها | 11 |

## الموائمات التي تنتظر وحداتها

كل ملف منها في <span dir="ltr">`knowledge/conformance/adapters/`</span> يشرح طريقة وصله.

</div>

- `dates` → `@hayzo/arabic/date` (module `date`). Seven operations in one set. ICU-derived expectations are CLDR 48; the corpus facts are CLDR 49.
  - toHijri: ISO date → { year, month, day } per Islamic calendar variant
  - monthLengths: (calendar, year) → the twelve month lengths and Gregorian start days
  - validate: (calendar, text) → valid or not
  - parseTyped: typed text → every possible reading with its field order
  - localDateTime: (instant, time zone) → local date-time
  - format: (ISO date, locale tag with -u-ca- and -u-nu-) → long and short strings
  - weekInfo: region → first day and weekend as ISO weekday numbers
- `mixed-direction` → `@hayzo/arabic/bidi` (module `bidi`). The fixture was computed with Unicode 18.0.0 bidi classes; a resolver built on another UCD version can differ on newly assigned characters.
  - a UAX #9 resolver: (text, paragraph direction) → paragraph level and a level per code point
  - reordering: levels → visual order and visual runs
  - isolation of given code-point ranges before resolving
- `plural-agreement` → `@hayzo/arabic/plural` (module `plural`). Categories agree with Intl.PluralRules("ar") on all 102 cases (audit of the corpus); 96 cases also state the text.
  - a plural-category selector: number (or its written form) → zero | one | two | few | many | other
  - a counted-noun formatter: (count, six forms) → text
- `unicode-bidi-conformance` → `@hayzo/arabic/bidi` (module `bidi`). Not runnable offline from the corpus alone: the expectation is a count over two external files.
  - a UAX #9 resolver driven by bidi classes (BidiTest.txt) and by code points (BidiCharacterTest.txt)
  - BidiTest.txt and BidiCharacterTest.txt of UCD 18.0.0 on disk, verified by sha256

<div dir="rtl" lang="ar">

## كل حالة متخطّاة

مجمّعة حسب المجموعة ثم السبب. لا حالة خارج هذه القائمة وخارج الحالات المنفَّذة.

</div>

### `amounts` — 6

- `no-expected` — the corpus has no expected value for this case (6): `AM-080` `AM-081` `AM-082` `AM-083` `AM-084` `AM-085`

### `dates` — 95

- `adapter-stub` — adapter stub: waiting for @hayzo/arabic/date (91): `DT-conv-2000-01-01` `DT-conv-2024-02-28` `DT-conv-2024-02-29` `DT-conv-2024-03-01` `DT-conv-2025-02-28` `DT-conv-2025-03-01` `DT-conv-2025-12-31` `DT-conv-2026-01-01` `DT-conv-2026-02-17` `DT-conv-2026-02-18` `DT-conv-2026-02-19` `DT-conv-2026-03-18` `DT-conv-2026-03-19` `DT-conv-2026-03-20` `DT-conv-2026-03-21` `DT-conv-2026-06-15` `DT-conv-2026-06-16` `DT-conv-2026-06-17` `DT-conv-2026-06-18` `DT-conv-2026-11-11` `DT-conv-2026-12-31` `DT-conv-2027-01-01` `DT-conv-2027-06-05` `DT-conv-2027-06-06` `DT-conv-2027-06-07` `DT-months-1447` `DT-months-1448` `DT-valid-2024-02-29` `DT-valid-2025-02-29` `DT-valid-2026-02-30` `DT-valid-2026-04-31` `DT-valid-2026-13-01` `DT-valid-2026-00-10` `DT-valid-2026-11-00` `DT-valid-2100-02-29` `DT-valid-2000-02-29` `DT-typed-01` `DT-typed-02` `DT-typed-03` `DT-typed-04` `DT-typed-05` `DT-typed-06` `DT-zone-2026-01-01T000000Z` `DT-zone-2026-03-19T213000Z` `DT-zone-2026-04-23T213000Z` `DT-zone-2026-04-23T223000Z` `DT-zone-2026-10-29T203000Z` `DT-zone-2026-10-29T213000Z` `DT-format-ar-EG-u-ca-gregory-nu-latn` `DT-format-ar-EG-u-ca-gregory-nu-arab` `DT-format-ar-EG-u-ca-islamic-umalqura-nu-latn` `DT-format-ar-EG-u-ca-islamic-umalqura-nu-arab` `DT-format-ar-SA-u-ca-gregory-nu-latn` `DT-format-ar-SA-u-ca-gregory-nu-arab` `DT-format-ar-SA-u-ca-islamic-umalqura-nu-latn` `DT-format-ar-SA-u-ca-islamic-umalqura-nu-arab` `DT-format-ar-AE-u-ca-gregory-nu-latn` `DT-format-ar-AE-u-ca-gregory-nu-arab` `DT-format-ar-AE-u-ca-islamic-umalqura-nu-latn` `DT-format-ar-AE-u-ca-islamic-umalqura-nu-arab` `DT-format-ar-MA-u-ca-gregory-nu-latn` `DT-format-ar-MA-u-ca-gregory-nu-arab` `DT-format-ar-MA-u-ca-islamic-umalqura-nu-latn` `DT-format-ar-MA-u-ca-islamic-umalqura-nu-arab` `DT-format-ar-JO-u-ca-gregory-nu-latn` `DT-format-ar-JO-u-ca-gregory-nu-arab` `DT-format-ar-JO-u-ca-islamic-umalqura-nu-latn` `DT-format-ar-JO-u-ca-islamic-umalqura-nu-arab` `DT-format-ar-u-ca-gregory-nu-latn` `DT-format-ar-u-ca-gregory-nu-arab` `DT-format-ar-u-ca-islamic-umalqura-nu-latn` `DT-format-ar-u-ca-islamic-umalqura-nu-arab` `DT-week-EG` `DT-week-SA` `DT-week-AE` `DT-week-KW` `DT-week-QA` `DT-week-BH` `DT-week-OM` `DT-week-JO` `DT-week-LB` `DT-week-SY` `DT-week-IQ` `DT-week-PS` `DT-week-YE` `DT-week-LY` `DT-week-SD` `DT-week-TN` `DT-week-DZ` `DT-week-MA` `DT-week-MR`
- `no-expected` — the corpus has no expected value for this case (4): `DT-typed-07` `DT-typed-08` `DT-typed-09` `DT-typed-10`

### `mixed-direction` — 86

- `adapter-stub` — adapter stub: waiting for @hayzo/arabic/bidi (86): `MX-001` `MX-002` `MX-003` `MX-004` `MX-005` `MX-006` `MX-007` `MX-010` `MX-011` `MX-012` `MX-013` `MX-014` `MX-015` `MX-016` `MX-017` `MX-018` `MX-020` `MX-021` `MX-022` `MX-023` `MX-024` `MX-025` `MX-026` `MX-027` `MX-030` `MX-031` `MX-032` `MX-033` `MX-034` `MX-035` `MX-036` `MX-037` `MX-038` `MX-039` `MX-040` `MX-041` `MX-042` `MX-043` `MX-044` `MX-045` `MX-046` `MX-047` `MX-050` `MX-051` `MX-052` `MX-053` `MX-054` `MX-055` `MX-060` `MX-061` `MX-062` `MX-063` `MX-064` `MX-065` `MX-066` `MX-070` `MX-071` `MX-072` `MX-073` `MX-074` `MX-075` `MX-076` `MX-077` `MX-078` `MX-079` `MX-080` `MX-081` `MX-085` `MX-086` `MX-087` `MX-088` `MX-090` `MX-091` `MX-092` `MX-093` `MX-094` `MX-095` `MX-096` `MX-097` `MX-100` `MX-101` `MX-102` `MX-103` `MX-104` `MX-105` `MX-106`

### `names` — 102

- `no-adapter` — needs a names module (first-strong direction, search keys at three levels, grapheme counts); two expectations are inconsistent in the corpus (NM-120, NM-124) (102): `NM-001` `NM-002` `NM-003` `NM-004` `NM-005` `NM-006` `NM-007` `NM-008` `NM-009` `NM-010` `NM-011` `NM-012` `NM-013` `NM-014` `NM-015` `NM-016` `NM-017` `NM-020` `NM-021` `NM-022` `NM-023` `NM-024` `NM-025` `NM-026` `NM-027` `NM-028` `NM-029` `NM-030` `NM-031` `NM-035` `NM-036` `NM-037` `NM-038` `NM-040` `NM-041` `NM-042` `NM-043` `NM-044` `NM-045` `NM-046` `NM-047` `NM-050` `NM-051` `NM-052` `NM-053` `NM-054` `NM-055` `NM-056` `NM-057` `NM-058` `NM-059` `NM-060` `NM-061` `NM-062` `NM-063` `NM-064` `NM-065` `NM-066` `NM-067` `NM-068` `NM-069` `NM-070` `NM-071` `NM-072` `NM-073` `NM-074` `NM-075` `NM-076` `NM-077` `NM-078` `NM-079` `NM-080` `NM-081` `NM-082` `NM-083` `NM-090` `NM-091` `NM-092` `NM-093` `NM-094` `NM-095` `NM-096` `NM-097` `NM-098` `NM-100` `NM-101` `NM-102` `NM-103` `NM-110` `NM-111` `NM-112` `NM-113` `NM-114` `NM-115` `NM-116` `NM-117` `NM-118` `NM-120` `NM-121` `NM-122` `NM-123` `NM-124`

### `phone-inputs` — 7

- `needs-module` — region SA: parsePhoneEG parses Egyptian numbers only; needs parsePhone from @hayzo/arabic/phone (2): `PI-040` `PI-042`
- `needs-module` — region AE: parsePhoneEG parses Egyptian numbers only; needs parsePhone from @hayzo/arabic/phone (1): `PI-041`
- `no-expected` — the corpus has no expected value for this case (4): `PI-043` `PI-044` `PI-045` `PI-046`

### `plural-agreement` — 102

- `adapter-stub` — adapter stub: waiting for @hayzo/arabic/plural (102): `PL-file-0` `PL-file-1` `PL-file-2` `PL-file-3` `PL-file-4` `PL-file-10` `PL-file-11` `PL-file-12` `PL-file-19` `PL-file-20` `PL-file-21` `PL-file-50` `PL-file-99` `PL-file-100` `PL-file-101` `PL-file-102` `PL-file-103` `PL-file-110` `PL-file-111` `PL-file-199` `PL-file-200` `PL-file-201` `PL-file-202` `PL-file-203` `PL-file-300` `PL-file-1000` `PL-file-1001` `PL-file-1002` `PL-file-1003` `PL-file-1011` `PL-file-2000` `PL-file-1000000` `PL-message-0` `PL-message-1` `PL-message-2` `PL-message-3` `PL-message-4` `PL-message-10` `PL-message-11` `PL-message-12` `PL-message-19` `PL-message-20` `PL-message-21` `PL-message-50` `PL-message-99` `PL-message-100` `PL-message-101` `PL-message-102` `PL-message-103` `PL-message-110` `PL-message-111` `PL-message-199` `PL-message-200` `PL-message-201` `PL-message-202` `PL-message-203` `PL-message-300` `PL-message-1000` `PL-message-1001` `PL-message-1002` `PL-message-1003` `PL-message-1011` `PL-message-2000` `PL-message-1000000` `PL-day-0` `PL-day-1` `PL-day-2` `PL-day-3` `PL-day-4` `PL-day-10` `PL-day-11` `PL-day-12` `PL-day-19` `PL-day-20` `PL-day-21` `PL-day-50` `PL-day-99` `PL-day-100` `PL-day-101` `PL-day-102` `PL-day-103` `PL-day-110` `PL-day-111` `PL-day-199` `PL-day-200` `PL-day-201` `PL-day-202` `PL-day-203` `PL-day-300` `PL-day-1000` `PL-day-1001` `PL-day-1002` `PL-day-1003` `PL-day-1011` `PL-day-2000` `PL-day-1000000` `PL-decimal-0.5` `PL-decimal-1.0` `PL-decimal-1.5` `PL-decimal-2.0` `PL-decimal-2.5` `PL-decimal-10.5`

### `properties-harvested` — 11

- `not-machine-checkable` — the invariant is prose; the same properties run as code in packages/arabic/src/arabic.test.ts (11): `PROP-01` `PROP-02` `PROP-03` `PROP-04` `PROP-05` `PROP-06` `PROP-07` `CT-01` `BD-09` `BD-10` `TE-20`

### `table-harvested` — 16

- `no-adapter` — needs the table model of @hayzo/headless and column definitions, which the fixture gives only as prose (16): `TE-01a` `TE-01b` `TE-01c` `TE-02a` `TE-02b` `TE-03a` `TE-03b` `TE-03c` `TE-04a` `TE-04b` `TE-04c` `TE-04d` `TE-07a` `TE-07b` `TE-15a` `TE-15b`

### `text-stress` — 66

- `no-adapter` — needs a text module (bidi-control scanner and balance check, grapheme and normalisation facts) and the bidi resolver (66): `TS-001` `TS-002` `TS-003` `TS-004` `TS-005` `TS-010` `TS-011` `TS-012` `TS-020` `TS-021` `TS-022` `TS-023` `TS-024` `TS-025` `TS-026` `TS-027` `TS-028` `TS-029` `TS-030` `TS-031` `TS-040` `TS-041` `TS-042` `TS-043` `TS-044` `TS-050` `TS-051` `TS-052` `TS-053` `TS-054` `TS-055` `TS-056` `TS-057` `TS-060` `TS-061` `TS-062` `TS-063` `TS-064` `TS-065` `TS-066` `TS-067` `TS-070` `TS-071` `TS-072` `TS-073` `TS-074` `TS-075` `TS-076` `TS-077` `TS-078` `TS-079` `TS-080` `TS-081` `TS-082` `TS-083` `TS-084` `TS-085` `TS-086` `TS-087` `TS-088` `TS-089` `TS-090` `TS-091` `TS-092` `TS-093` `TS-094`

### `unicode-bidi-conformance` — 2

- `adapter-stub` — adapter stub: waiting for @hayzo/arabic/bidi (2): `BidiTest` `BidiCharacterTest`
