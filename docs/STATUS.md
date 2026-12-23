<div dir="rtl" lang="ar">

# الحالة الآن

ملف مولَّد من حقائق مسجّلة، لا يُعدَّل باليد: <span dir="ltr">`node scripts/release/status.mjs`</span>.

لم يُنشر شيء على npm. ولا شيء هنا تجاوز alpha: الاختبارات اختبارات وحدة، والمتصفحات المذكورة أدناه وحدها هي التي شُغّلت، ولم يُجرَّب قارئ شاشة ولا جهاز حقيقي.

## الحزم

| الحزمة | نقاط الدخول | الأسماء العامة | اختبارات الوحدة في آخر تسجيل | نقطة الدخول الرئيسية كاملة (gzip) |
|---|---|---:|---|---:|
| <span dir="ltr">`@hayzo/arabic`</span> | <span dir="ltr">14 alpha · 4 experimental</span> | 611 | 546 ناجح، 2 متجاوَز | <span dir="ltr">9.0 KB</span> |
| <span dir="ltr">`@hayzo/headless`</span> | <span dir="ltr">20 alpha · 2 experimental</span> | 493 | 640 ناجح | <span dir="ltr">11.3 KB</span> |
| <span dir="ltr">`@hayzo/tokens`</span> | <span dir="ltr">2 alpha · 2 experimental</span> | 167 | 263 ناجح | <span dir="ltr">8.5 KB</span> |
| <span dir="ltr">`@hayzo/styles`</span> | <span dir="ltr">1 alpha · 1 experimental</span> | 203 | 57 ناجح | <span dir="ltr">39.9 KB</span> |
| <span dir="ltr">`@hayzo/experience`</span> | <span dir="ltr">8 experimental</span> | 405 | غير مسجَّلة | <span dir="ltr">38.1 KB</span> |
| <span dir="ltr">`@hayzo/react`</span> | <span dir="ltr">2 experimental</span> | 626 | 168 ناجح | <span dir="ltr">319.2 KB</span> |
| <span dir="ltr">`@hayzo/audit`</span> | <span dir="ltr">1 alpha</span> | 45 | غير مسجَّلة | Node فقط |
| <span dir="ltr">`@hayzo/probe`</span> | <span dir="ltr">1 alpha</span> | 28 | غير مسجَّلة | Node فقط |

اختبارات الوحدة سُجّلت عند <span dir="ltr">`afb88cb`</span> وفي الشجرة تعديلات غير مودَعة يوم <span dir="ltr">2026-12-23</span>. وقائمة الأسماء العامة لكل حزمة في <span dir="ltr">[`docs/api/`](api/)</span>، ومع كل نقطة دخول درجة نضجها.

## كم يكلّف استيراد واحد

مصغَّرًا بعد إزالة غير المستخدم، بلا React.

| الاستيراد | JavaScript | CSS |
|---|---:|---:|
| <span dir="ltr">`import { parseNumber } from '@hayzo/arabic/number'`</span> | <span dir="ltr">2.9 KB</span> | — |
| <span dir="ltr">`import { formatNumber } from '@hayzo/arabic/number'`</span> | <span dir="ltr">2.4 KB</span> | — |
| <span dir="ltr">`import { parseMoney } from '@hayzo/arabic/money'`</span> | <span dir="ltr">6.5 KB</span> | — |
| <span dir="ltr">`import { formatDate } from '@hayzo/arabic/date'`</span> | <span dir="ltr">5.9 KB</span> | — |
| <span dir="ltr">`import { parsePhone } from '@hayzo/arabic/phone'`</span> | <span dir="ltr">5.2 KB</span> | — |
| <span dir="ltr">`import { matchText } from '@hayzo/arabic'`</span> | <span dir="ltr">1.8 KB</span> | — |
| <span dir="ltr">`import { counted } from '@hayzo/arabic/plural'`</span> | <span dir="ltr">2.8 KB</span> | — |
| <span dir="ltr">`import { createNumericInput } from '@hayzo/headless/numeric-input'`</span> | <span dir="ltr">8.4 KB</span> | — |
| <span dir="ltr">`import { ExperienceScope } from '@hayzo/react'`</span> | <span dir="ltr">36.2 KB</span> | — |
| <span dir="ltr">`import { Button } from '@hayzo/react'`</span> | <span dir="ltr">1.4 KB</span> | <span dir="ltr">1.1 KB</span> |
| <span dir="ltr">`import { Button, ExperienceScope } from '@hayzo/react'`</span> | <span dir="ltr">37.4 KB</span> | <span dir="ltr">1.1 KB</span> |
| <span dir="ltr">`import { TextField } from '@hayzo/react'`</span> | <span dir="ltr">1.5 KB</span> | <span dir="ltr">0.8 KB</span> |
| <span dir="ltr">`import { Table } from '@hayzo/react'`</span> | <span dir="ltr">12.5 KB</span> | <span dir="ltr">2.1 KB</span> |

المكوّن لا يعمل وحده: يحتاج <span dir="ltr">`ExperienceScope`</span> حوله، فالرقم الصادق لصفحة فيها زر واحد هو سطر الاثنين معًا.

## المتصفحات التي شُغّلت فعلًا

| المتصفح | النتيجة | التشغيل |
|---|---|---|
| <span dir="ltr">chromium</span> | 33 ناجح، 0 فاشل | <span dir="ltr">2026-12-23</span>، Playwright <span dir="ltr">1.63.0</span>، عند <span dir="ltr">`3615bbd`</span> مع تعديلات غير مودَعة |
| <span dir="ltr">firefox</span> | **لم يُشغَّل** | معدّ في CI ولم تُسجَّل له نتيجة بعد |
| <span dir="ltr">webkit</span> | **لم يُشغَّل** | معدّ في CI ولم تُسجَّل له نتيجة بعد |

## في مشروع غيرنا

تثبيت الحزم المضغوطة في مشاريع نظيفة خارج المستودع (<span dir="ltr">2026-12-23</span>، Node <span dir="ltr">v22.24.0</span>). الأزمنة على جهاز واحد مشغول بغيرها، فهي للمقارنة لا وعد.

| المشروع | التثبيت | فحص الأنواع | البناء | أسطر أول شاشة |
|---|---:|---:|---:|---:|
| <span dir="ltr">Node</span> | <span dir="ltr">1 s</span> | — | — | 13 |
| <span dir="ltr">Vite + React</span> | <span dir="ltr">7 s</span> | <span dir="ltr">0.9 s</span> | <span dir="ltr">0.6 s</span> | 17 |
| <span dir="ltr">Next.js (App Router)</span> | <span dir="ltr">20.3 s</span> | <span dir="ltr">11.5 s</span> | <span dir="ltr">29.9 s</span> | 22 |

## ما يمنع أول نشر

- قرار رخصة في <span dir="ltr">`arabic/generated/currencies.ts`</span>: 7 مصادر، منها <span dir="ltr">`Official publication; facts only`</span>، <span dir="ltr">`Published free of charge by the ISO 4217 Maintenance Agency; codes and minor units recorded as facts`</span>، <span dir="ltr">`Press report; facts only`</span>، <span dir="ltr">`CC-BY-SA-4.0`</span>.
- قرار رخصة في <span dir="ltr">`arabic/generated/iban.ts`</span>: 3 مصادر، منها <span dir="ltr">`SWIFT publication, facts only; repository is MIT`</span>، <span dir="ltr">`CC-BY-SA-4.0, facts only`</span>، <span dir="ltr">`LGPL-3.0, facts only`</span>.
- <span dir="ltr">`packages/arabic`</span> بلا <span dir="ltr">`README.md`</span>.
- <span dir="ltr">`packages/headless`</span> بلا <span dir="ltr">`README.md`</span>.
- <span dir="ltr">`packages/tokens`</span> بلا <span dir="ltr">`README.md`</span>.
- 8 حزم ما زالت على <span dir="ltr">`0.0.0`</span>: لم يبدأ إصدار بعد.
- قرار المالك بالنشر، وحساب npm وبيئة الإصدار (انظر [`RELEASING.md`](RELEASING.md)).

</div>
