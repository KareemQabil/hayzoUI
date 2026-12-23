# hayzoUI

[العربية](#العربية) · [English](#english)

<div dir="rtl" lang="ar">

## العربية

**نظام واجهات يبدأ من العربية.** تتعامل أغلب المكتبات مع العربية على أنها إنجليزية معكوسة: يُضاف `dir="rtl"` وينتهي الأمر. هنا العربية لغة قائمة بذاتها، لها أرقامها ومبالغها وتقاويمها وبحثها ونصوصها المختلطة وخطوطها وصيغ جمعها وصياغتها.

المشروع **في مرحلة التأسيس**. لم يُنشر شيء على npm، ولا يصلح للاستخدام في الإنتاج بعد، وندعوك إلى المشاركة في بنائه.

### ما هو، وما ليس هو

hayzoUI شيئان معًا:

1. **بنية تحتية تأخذ منها ما تحتاج.** إن كنت تستخدم shadcn/ui أو MUI أو Ant Design، فالهدف أن تأخذ حزمة واحدة، كقراءة الأرقام والمبالغ أو البحث أو النص المختلط، من دون أن تغيّر مكتبتك.
2. **نظام مكونات كامل** فوق البنية نفسها، السلوك فيه طبقة، والشكل طبقة، وسياق المنتج طبقة، وتتركب الطبقات من دون نسخ المكوّن أو تفريعه.

وليس قالبًا معرّبًا، ولا غلافًا فوق مكتبة أخرى، ولا مرجعًا قانونيًا أو ضريبيًا.

### ما الذي يبقى بعد حل مشكلة RTL؟

| المشكلة | مثال |
|---|---|
| إدخال الأرقام والمبالغ | <span dir="ltr">`١,٢٣٤`</span> بالدينار الكويتي قد تعني 1.234 أو 1234.000، والفرق ألف ضعف. لا نخمّن: نعيد خطأً صريحًا ومعه الاحتمالان. |
| النص المختلط | «طلب أحمد iPhone 15 Pro اليوم»: يجب أن يبقى اسم المنتج وحدة واحدة مرتبة داخل الجملة. |
| ترتيب مجموعات الأرقام | المسافة العادية بين مجموعات الأرقام العربية قد تعكس ترتيبها على الشاشة، فيظهر رقم الهاتف مقلوبًا وقيمته المخزنة سليمة. |
| التقاويم | التاريخ يُخزَّن ميلاديًا بصيغة ISO، والهجري طريقة عرض لا قيمة أخرى. |
| البحث | «احمد» يجب أن تجد «أحمد»، من دون تعديل الاسم المخزن. |
| الخطوط | ارتفاع السطر يجب أن يتسع للتشكيل، والتباعد بين الحروف يكسر اتصالها. |
| الجمع | ست صيغ، لا صيغتان: «منتجان» و«٣ منتجات» و«١١ منتجًا». |
| الجداول والطباعة | محاذاة حسب نوع البيانات، وأعمدة مثبتة منطقيًا، وإيصالات ضيقة تجمع العربية واللاتينية. |

بعض هذا مبني ومختبر، وبعضه ما زال في خارطة الطريق. القسم التالي يفصل بينهما.

### الحالة اليوم

الأرقام الدقيقة في [جدول الحالة](#status) بالقسم الإنجليزي، والخلاصة:

- **يعمل ومختبر بوحدات اختبار:** قراءة الأرقام والمبالغ (الجنيه المصري والريال السعودي والدينار الكويتي)، والهاتف المصري المحمول، والبحث المتسامح، والنص المختلط، وسبعة محركات سلوك، ومجموعة أولى من مكونات React.
- **لم يُبنَ بعد:** صيغ الجمع والتقاويم في الحزمة الأساسية، وحقول المال والهاتف والتاريخ على البنية الجديدة، وأداة الفحص، والتوزيع.
- **لم يُختبر بعد:** قارئات الشاشة والأجهزة الحقيقية.
- **المناطق:** مصر والسعودية أولًا. ما لم نتحقق منه نقول إنه غير مدعوم، ولا نخمّن.

### التشغيل محليًا

تحتاج إلى Node 22 وpnpm 10.

</div>

```bash
git clone https://github.com/KareemQabil/hayzoUI.git
cd hayzoUI
pnpm install
pnpm dev        # workbench · بيئة العمل والمعامل
pnpm test
pnpm typecheck
pnpm build
```

<div dir="rtl" lang="ar">

### كيف تشارك؟

لا يلزم أن تكون مطورًا. نحتاج إلى من يراجع معلومة عن بلده بمصدر، ومن يقيس خطًا، ومن يجرّب قارئ شاشة، ومن يصف ما يحدث فعلًا عند الكاشير.

- ابدأ من [CONTRIBUTING.md](CONTRIBUTING.md)، ثم اختر مسألة عليها وسم [`good first issue`](https://github.com/KareemQabil/hayzoUI/labels/good%20first%20issue).
- وجدت خللًا في واجهة عربية؟ [افتح مسألة](https://github.com/KareemQabil/hayzoUI/issues/new/choose) بأصغر مدخل يُظهره. اكتب بالعربية أو الإنجليزية.
- للفهم الأعمق: [الرؤية](VISION.md) · [المعمارية](ARCHITECTURE.md) · [خارطة الطريق](ROADMAP.md) · [الحوكمة](GOVERNANCE.md).

### الرخصة

الكود برخصة [MIT](LICENSE). الاسم والشعار لهما [سياسة مستقلة](TRADEMARKS.md).

</div>

---

## English

**An interface system that starts from Arabic.** Most libraries treat Arabic as mirrored English: add `dir="rtl"` and call it done. hayzoUI treats it as a language in its own right, with its own numbers, money, calendars, search, mixed-direction text, typography, plurals and wording.

The project is **in its founding stage**. Nothing is published to npm, nothing is ready for production, and you are invited to help build it.

### What it is, and is not

hayzoUI is two things at once:

1. **Infrastructure you can adopt piece by piece.** If you use shadcn/ui, MUI or Ant Design, the aim is that you take one package (number and money parsing, search, bidi) and keep your component library.
2. **A full component system** on that same infrastructure, where behaviour, visual language and product context are separate layers that compose without forks.

It is not a translated theme, not a wrapper over another component library, and not legal, tax or compliance advice.

### What is left after "RTL support"

| Problem | Example |
|---|---|
| Entering numbers and money | <span dir="ltr">`١,٢٣٤`</span> in Kuwaiti dinars could mean 1.234 or 1234.000, a thousandfold difference. We do not guess: the parser returns an explicit error with both readings. |
| Mixed-direction text | In «طلب أحمد iPhone 15 Pro اليوم» the product name has to stay one ordered unit inside the sentence. |
| Digit groups | An ordinary space between groups of Arabic-Indic digits can reverse them on screen, so a phone number looks wrong while its stored value is right. |
| Calendars | A date is stored as Gregorian ISO. Hijri is a way of showing it, not a second value. |
| Search | «احمد» should find «أحمد» without changing the stored name. |
| Typography | Lines need room for vowel marks, and letter-spacing breaks joined letters. |
| Plurals | Six forms, not two. |
| Tables and printing | Alignment by data type, logically pinned columns, narrow receipts that mix scripts. |

Some of this is built and tested; some is still on the roadmap. The status table separates the two.

### Status

<!-- STATUS:BEGIN — regenerated by the lead maintainer; do not edit by hand -->

| Area | State on 2026-12-23 | Evidence |
|---|---|---|
| `main` (9b4eb32) | Private workbench app: a legacy reference component set and 11 atomic components | 540 unit tests pass |
| Foundations branch (1087e20) | Seven headless engines recovered or rebuilt; being reorganised into the packages below; not merged | 842 unit tests pass |
| Knowledge corpus (`knowledge-base` branch) | Rules, fixtures, regional facts, measured fonts; not merged; most regional facts are marked `needs-review` | Its validator passes |
| Maturity | Nothing is beyond alpha | No screen-reader or real-device verification |
| Distribution | Nothing published to npm; no registry yet | — |

<!-- STATUS:END -->

"Unit-verified" means exactly that. It does not mean checked in every browser, with a screen reader or on a real device.

### Package map

| Package | What it is | State |
|---|---|---|
| `@hayzo/arabic` | Pure language and data logic: digits, money, phone, search, bidi | alpha, partial |
| `@hayzo/headless` | Framework-free behaviour: collection, selection, keyboard, typeahead, virtual, table, form | alpha |
| `@hayzo/tokens` | Token engine: layers, resolution, validation, provenance, CSS variables | alpha |
| `@hayzo/styles` | Token layers, visual systems, contexts and plain-CSS recipes | alpha |
| `@hayzo/react` | React components and the experience scope they render in | alpha, partial |
| `@hayzo/experience` | Task and composition grammar | planned |
| `@hayzo/audit` | CLI that scans an existing project for Arabic/RTL defects | planned |

The names are workspace names; none is on npm. The repository root is a private workbench app for docs, labs and the legacy reference components.

First regions: Egypt and Saudi Arabia. Anything unverified should report *unsupported* rather than guess. First proving ground: point of sale, then ERP and SaaS, then ordinary websites.

### Run it locally

You need Node 22 and pnpm 10. The commands are in the [block above](#التشغيل-محليًا).

### Contribute

You do not have to be a developer. We need people who can check a fact about their country against a source, measure a typeface, try a screen reader, or describe what really happens at a till.

- Start with [CONTRIBUTING.md](CONTRIBUTING.md), then pick a [`good first issue`](https://github.com/KareemQabil/hayzoUI/labels/good%20first%20issue).
- Found a defect in an Arabic interface? [Open an issue](https://github.com/KareemQabil/hayzoUI/issues/new/choose) with the smallest input that shows it, in Arabic or English.
- Go deeper: [Vision](VISION.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP.md) · [Governance](GOVERNANCE.md) · [Security](SECURITY.md) · [AI policy](AI_POLICY.md).

### Licence

Code is [MIT](LICENSE). The name and logo have a [separate policy](TRADEMARKS.md).
