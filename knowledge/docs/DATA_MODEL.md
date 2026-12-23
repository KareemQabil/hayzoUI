<div dir="rtl" lang="ar">

> نسخة من <span dir="ltr">`docs/DATA_MODEL.md`</span> في الفرع `knowledge-base` عند الإيداع `b833d48`، كتبها
> <span dir="ltr">`knowledge/tools/import.mjs`</span>. لم يتغير فيها غير المسارات، وبقي نصها بلغته الأصلية. المسارات التي تبدأ بـ<span dir="ltr">`tools/extract/`</span>
> أو <span dir="ltr">`docs/research/`</span> تشير إلى ملفات بقيت في ذلك الفرع. ما استُورد وما استُبعد مذكور في
> <span dir="ltr">`knowledge/MANIFEST.json`</span>. وأبحاث الضرائب والتنظيم والهوية (كل <span dir="ltr">`finance`</span> ما عدا <span dir="ltr">`iban`</span>) موضعها
> <span dir="ltr">`knowledge/reference/`</span> لا <span dir="ltr">`knowledge/data/`</span>.

</div>

# Data model

Every file under `knowledge/data/` (except `knowledge/schema/`) is one JSON document with the same envelope:

```json
{
  "kind": "region",
  "schemaVersion": 1,
  "id": "EG",
  "provenance": {
    "method": "extracted",
    "confidence": "verified",
    "sources": [{ "name": "Unicode CLDR", "url": "https://github.com/unicode-org/cldr-json", "version": "48.0.0", "license": "Unicode-3.0", "retrievedAt": "2026-11-11" }],
    "script": "tools/extract/regions/build.mjs"
  },
  "data": {}
}
```

`kind` selects the schema `knowledge/schema/<kind>.schema.json`; `node knowledge/tools/validate.mjs` checks every file.

## Kinds

| Kind | Path | One file is |
|---|---|---|
| `region` | `knowledge/data/regions/<ISO2>.json` | A country: locales, numerals, week, calendars, time zones, currency |
| `currency` | `knowledge/data/currencies/<ISO>.json` | A currency: names with Arabic plural forms, symbols, minor units, cash rounding |
| `language` | `knowledge/data/language/<lang>/<dataset>[.<scope>].json` | One dataset: plural rules, spell-out, months, characters … |
| `calendar` | `knowledge/data/calendar/<id>.json` | A calendar system |
| `phone` | `knowledge/data/phone/<ISO2>.json` | A numbering plan |
| `finance` | `knowledge/data/finance/<dataset>/<ISO2>.json` | VAT, e-invoicing, IBAN, national id, tax id … as sourced claims |
| `library-api` | `knowledge/data/catalog/libraries/<id>.json` | The component API of one existing library |
| `component` | `knowledge/data/catalog/universe/<id>.json` | One canonical component we intend to cover |
| `pattern` | `knowledge/data/patterns/<id>.json` | Keyboard, focus and ARIA contract of an interaction pattern |
| `icon` | `knowledge/data/icons/…` | A source catalog, the mirroring rules, or our core set |
| `font` | `knowledge/data/fonts/<id>.json` | An open Arabic typeface with metrics |
| `token-reference` | `knowledge/data/tokens/reference/<id>.json` | The scales another design system ships |
| `rule` | `knowledge/data/rules/<ID>.json` | An interface rule with its checks |
| `fixture` | `knowledge/data/fixtures/<id>.json` | A set of test inputs and expected results |
| `field-report` | `knowledge/data/field-reports/<library>.json` | Real Arabic/RTL defects elsewhere, with the lesson of each |

## Conventions

- **Provenance is not optional.** `method`: `extracted` (copied by a committed script, which `script` names) ·
  `derived` (computed from extracted data) · `researched` (read and re-expressed) · `authored` (original).
- **Confidence means something.** `verified`: mechanical extraction from an authoritative source, or checked
  against a primary source. `needs-review`: cited but secondary, or written from model knowledge. `unverified`:
  no source yet. A file takes the lowest confidence of anything in it; facts that change (tax rates) are `claims`
  with their own source, date and confidence.
- **Unknown stays unknown.** Omit an optional field rather than guess it, and list it under gaps in the layer report.
- **Arabic text** comes from an authoritative Arabic source (CLDR, an official publication) or the file is
  `needs-review`.
- **Identifiers:** regions ISO 3166-1 alpha-2, currencies ISO 4217, locales BCP 47, calendars and numbering
  systems Unicode identifiers, time zones IANA, component and pattern ids kebab-case.
- **Money is integer minor units** wherever an amount appears.
- **Formatting:** UTF-8, two-space indentation, a trailing newline, keys in schema order, arrays in a stable order.
  No bidi control characters in data unless the datum is about them.
- **Schemas** are owned with their layer. Changes are additive within `schemaVersion: 1`; the envelope and
  `common.schema.json` do not change without changing every layer.
