<div dir="rtl" lang="ar">

# @hayzo/styles

كتالوج التجربة: طبقات الرموز (الأوليات، والدلاليات، ورموز المكوّنات)، والعلامات، والأنظمة البصرية، وسياقات
المنتج، والمظهران الفاتح والداكن، والدالة التي تركّب واحدًا من كلٍّ منها في متغيرات CSS التي تقرؤها الوصفات.

```ts
import { resolveExperienceStyle } from '@hayzo/styles'

const result = resolveExperienceStyle() // quiet · SaaS sizes · Arabic (ar-EG) · light · the default brand
if (result.ok) result.style.variables['--hz-component-button-primary-background'] // '#2457A6'
```

بلا أي إعداد تحصل على تجربة عربية كاملة وصحيحة: من اليمين إلى اليسار، بأرقام عربية مشرقية، وتقويم ميلادي،
والجنيه المصري، وأسبوع يبدأ السبت، وتوقيت القاهرة. وفي React سطر واحد: `<ExperienceScope>…</ExperienceScope>`
(من `@hayzo/react`). وكل ما عدا ذلك خيار تضيفه:

```tsx
<ExperienceScope selection={{ appearance: 'dark' }}>…</ExperienceScope>
<ExperienceScope selection={{ visual: 'soft', context: 'pos', locale: 'ar-SA', numerals: 'latn' }}>…</ExperienceScope>
```

الاختبار `XP-01` يشغّل الاستدعاء الأول كما هو مكتوب، والاختبار `XS-01` يشغّل أسطر JSX الثلاثة.

**مستوى الدليل: اختبارات وحدات فقط** (Vitest على Node و jsdom). كل ادعاء في هذه الوثيقة وراءه اختبار مسمّى. ولم
يُفحص شيء هنا في متصفح: لا القيم الداكنة على شاشة حقيقية، ولا `color-scheme`، ولا وضع الألوان المفروضة
(forced colors)، ولا قارئ شاشة. ولم يُعَد توليد الصور المرجعية للتركيبات الثماني عشرة الأولى (انظر «الحدود المعروفة»).

## من يغيّر ماذا

قاعدة واحدة لكل طبقة، ومحرك الرموز يفرضها: الطبقة التي تتجاوز رمزًا لا تملكه تُرفض بالرمز `UNAUTHORIZED_OVERRIDE`
(الاختباران `AT-ST-06` و`XP-07`).

| من | نوع الطبقة في المحرك | يغيّر | لا يغيّر | الملف |
|---|---|---|---|---|
| **المظهر** (فاتح / داكن) | `theme` | **قيم** الألوان: النص، والأسطح، والحدود، والحالات، والستارة، ولون الظل | المقاسات، والشكل، والخطوط، وهندسة الظل، والأوليات، ورموز المكوّنات | `appearance.ts` |
| **العلامة** | `theme` | ألوان الهوية: اللون المميز، ولون التحويم، واللون الذي فوقه، وصبغته الخفيفة، وحلقة التركيز؛ واختياريًا لون الخطر وصبغة للمحايدات | ما سبق نفسه | `brand.ts`، `tokens.ts` |
| **التباين** (`more`، `forced`) | `theme` | قيم الألوان أيضًا، وتُطبَّق أخيرًا | ما سبق نفسه | `appearance.ts` |
| **النظام البصري** | `visual-system` | الشكل، والحدود، ومعالجة الحقول، وطابع الخط، و**هندسة** الارتفاع (الظل)؛ ونسخته عالية التباين | المقاسات. ولا يحمل ألوانًا حرفية: مراجع و`transparent` فقط، ليتبع السمة | `tokens.ts` |
| **السياق** (ERP / POS / SaaS) | `context` | المقاسات: ارتفاع عنصر التحكم، والحشو، وحجم الخط، والفجوات، وأدنى مساحة لمس | الألوان، والشكل، والسلوك | `tokens.ts` |
| **رموز المكوّنات** | `component` | لا شيء: هي أسماء بديلة خالصة (`{ $ref }` و`overridableBy: []`) لرموز دلالية | — | `tokens*.ts`، `component-layers.ts` |

الترتيب داخل رتبة `theme` ثابت: المظهر ثم العلامة ثم التباين. وليس للمظهر الفاتح طبقة: القيم الدلالية الافتراضية
هي القيم الفاتحة. والأنظمة البصرية أعلى رتبة من السمات، ولهذا لا يصح أن يحمل نظام بصري لونًا حرفيًا.

والظلال مقسومة ليؤدي كل مالك دوره: النظام البصري يملك `elevation.*` (طبقات مهيكلة: الإزاحة والتمويه)، والسمة تملك
`color.shadow.*`. فالمظهر الداكن يُبقي هندسة النظام البصري ويغيّر اللون وحده (`XP-06`).

## الاختيار

المحاور الثلاثة الأولى هي `visual` و`context` و`language`. وكل حقل آخر اختياري ومستقل عن غيره (`XP-08`، `ENV-11`).

| الحقل | القيم | الافتراضي |
|---|---|---|
| `visual` | `quiet` · `editorial` · `soft` · أي معرّف تضيفه | `quiet` |
| `context` | `erp` · `pos` · `saas` · أي معرّف سياق تضيفه | `saas` |
| `language` | `ar` (أي `ar-EG`) · `en` (أي `en-US`) | `ar` |
| `locale` | `ar-EG` · `ar-SA` · `en-US` | من `language` |
| `region` | `EG` · `SA` | منطقة اللغة المحلية نفسها |
| `appearance` | `light` · `dark` | `light` |
| `brand` | `neutral-blue` · `nile-green` · `desert-amber` · أي علامة تضيفها | `neutral-blue` |
| `numerals` | `arab` · `latn` · `arabext` (للعرض فقط؛ الإدخال يقبل الأنظمة الثلاثة دائمًا) | افتراضي المنطقة للغتها المحلية، وإلا افتراضي اللغة |
| `calendar` | `gregory` · `islamic-umalqura` (عرض فقط؛ التواريخ المخزنة تبقى ISO ميلادية) | `gregory` |
| `currency` | رمز ISO 4217 | عملة المنطقة |
| `timeZone` | معرّف IANA | منطقة المنطقة الزمنية، إن كانت لها واحدة فقط |
| `firstDayOfWeek` | من 1 (الاثنين) إلى 7 (الأحد) | بداية أسبوع المنطقة |
| `hourCycle` | `h11` · `h12` · `h23` · `h24` | نظام ساعة المنطقة |
| `motion` | `full` · `reduced` | `full` |
| `contrast` | `normal` · `more` · `forced` | `normal` |
| `mixedScriptAlignment` | `ui` · `content` | `ui` |

`language` و`locale` محور واحد: اذكر أحدهما، أو كليهما إن اتفقا. والاتجاه يأتي من جدول اللغات المحلية، لا من تخمين.

كل ما لا يُدعم خطأ له مسألة مصنّفة — `{ code, path, message, fix, ar }` — لا قيمة افتراضية صامتة: علامة أو نظام بصري
أو سياق غير معروف؛ `locale: 'ar-AE'`؛ `region: 'AE'`؛ علامة بلا طبقة داكنة طُلبت في المظهر الداكن
(`unsupported-combination`)؛ حقل غير معروف (`XP-09`، ومن `ENV-06` إلى `ENV-08`). وهذا يشمل ما يُكتب خطأً في نطاق
متداخل: `selection={{ apearance: 'dark' }}` يظهر تنبيهًا بالرمز `unknown-field`، ولا يرسم الافتراضي في صمت
(`SFR-03`، `XSR-01`). والقيمة `null` قيمة مذكورة لا «غير مذكورة»، فتُرفض كغيرها، ومنها `brand: null` (`SFR-12`).

ولا تُصحَّح القيم: `locale: 'ar-eg'` و`currency: 'egp'` و`firstDayOfWeek: '٦'` كلها مسائل مصنّفة مع طريقة الإصلاح،
ولا تُحوَّل إلى أقرب قيمة صحيحة (`SFR-07`).

فحص `currency` و`timeZone` **فحص صيغة فقط**: ثلاثة حروف لاتينية كبيرة، ومعرّف على هيئة معرّفات IANA. لا جدول عملات
ولا قاعدة مناطق زمنية هنا، فالقيمة `XXQ` أو `Not_A_Zone` تمر، وقد يرفضها `Intl` لاحقًا.

### الافتراضيات الإقليمية ومصدرها

الملف `src/generated/region-defaults.ts` يولّده `knowledge/compile/styles-foundation.mjs` من قاعدة المعرفة
(`data/regions/EG.json` و`data/regions/SA.json`، عند الإيداع `b833d48`؛ والمصدر الأعلى Unicode CLDR 49.0.0 و IANA
tzdata 2026f). أعد توليده بالأمر `HAYZO_KB=<مجلد بيانات القاعدة> node knowledge/compile/styles-foundation.mjs`، وأضف
`--check` ليفشل الأمر إن كان الملف قديمًا. ولا يُعدَّل الملف باليد.

| المنطقة | اللغة المحلية | الأرقام | نظام الساعة | العملة | بداية الأسبوع | المنطقة الزمنية | ثقة الحقيقة | شارة الملف المصدر |
|---|---|---|---|---|---|---|---|---|
| EG | `ar-EG` | `arab` | `h12` | EGP | السبت (6) | Africa/Cairo | verified | **needs-review** |
| SA | `ar-SA` | `arab` | `h12` | SAR | الأحد (7) | Asia/Riyadh | verified | **needs-review** |

ملفا القاعدة كلاهما موسومان **needs-review** على مستوى الملف. والقاعدة تذكر السبب: حقل واحد من تأليف المشروع هو
`dialectGroup`، وهذه الحزمة لا تجمّعه ولا تستعمله؛ وكل حقيقة في الجدول أعلاه مستخرجة آليًا وموسومة verified.
والوسمان يسافران مع البيانات: `REGION_DEFAULTS[region].fileConfidence` و`.needsReview`، وفي وقت التشغيل يذكر
`style.regional` أي الافتراضيات طُبّق فعلًا، مع ثقة كلٍّ منها ومساره في الملف المصدر (`ENV-02`، `ENV-10`).

المناطق المدعومة EG و SA فقط. و`en-US` مدعومة لغةَ واجهة، لكن منطقتها بلا افتراضيات مجمّعة: `style.regional` يساوي
`{ status: 'unsupported', region: 'US', … }`، وتبقى العملة وبداية الأسبوع ونظام الساعة والمنطقة الزمنية بلا قيمة،
ولا تُستعار من منطقة أخرى (`ENV-04`، `XS-03`، `SFR-08`). والواجهة الإنجليزية لمصر تُكتب
`{ language: 'en', region: 'EG' }` (`ENV-05`). والقاعدة على CLDR 49، وقد يكون `Intl` في بيئة التشغيل على CLDR 48،
فقد يختلف المنسِّق عن هذا الجدول في الأطراف. وهذه افتراضيات تنسيق، لا استشارة قانونية ولا ضريبية ولا استشارة امتثال.

## المظهر الداكن

```ts
resolveExperienceStyle({ visual: 'soft', context: 'pos', language: 'ar', appearance: 'dark' })
```

- `appearanceDarkLayer` تحمل الأدوار المحايدة الداكنة، ولكل علامة طبقتها الداكنة. و`NEUTRAL_ROLES.light` و`.dark`
  هي الأدوار نفسها بيانات مجردة.
- `color.surface.canvas` هو الصفحة. في الفاتح يساوي `color.surface.raised` (والفصل بالحد والظل)، وفي الداكن الصفحة
  أدكن الأسطح والأسطح المرفوعة أفتح منها.
- ألوان الحالة أربعة: `color.status.info` و`success` و`warning` و`danger`. لكل منها سطح هادئ (`-soft`) ولون كتابة فوق التعبئة (`on-…`)، بقيم
  للفاتح والداكن والتباين المرتفع. واللون نفسه يُقرأ نصًّا على الصفحة وعلى سطحه الهادئ (`CG-09`). وفي الألوان المفروضة تتساوى كلها، فالحالة تقولها
  الأيقونة والكلمة.
- `color.action.on-primary` و`color.status.on-danger` و`color.surface.inverse` و`color.text.inverse` (للتلميحات)
  و`color.overlay.backdrop` لها كلها قيم داكنة.
- `ALL_APPEARANCE_SELECTIONS` هي التركيبات الثماني عشرة الأولى بالفاتح ثم بالداكن (36). و`ALL_SELECTIONS` لم تتغير.
- الداكن يغيّر متغيرات اللون ولون الظل فقط؛ وكل مقاس وشكل وخط وهندسة ظل مطابق للفاتح (`XP-03`).
- النطاق يحمل `data-appearance`، و`EXPERIENCE_BASE_CSS` يحوّله إلى `color-scheme` لتتبعه عناصر التحكم الأصلية وأشرطة
  التمرير، ويلوّن خلفية النطاق الداكن ولون نصه (`data-hz-paint`؛ والنطاق الفاتح لا يُلوَّن إلا بطلب، فتبقى الصفحات
  القائمة كما كانت). وهذه القواعد الثلاث خارج `@layer` عمدًا: `ExperienceScope` يرسمها في `<style>` مرفوع يسبق أوراق
  أنماط المضيف، ولا يصح أن يكون أول موضع يُذكر فيه اسم الطبقة `hayzo`. أوقف التلوين بـ `paint={false}` لا بصنف مساعد.

في التركيبات الثماني عشرة الفاتحة تغيّرت قيمة واحدة قائمة: نص العنصر النائب (placeholder) من `#8A93A3` (وتباينه
3.1:1 على الأبيض، و2.7:1 على تعبئة حقل Soft) إلى `#5F697D`، لأن بوابة التباين تطلب 4.5:1 للنص.

## بوابة التباين

`CONTRAST_PAIRS` (في `contrast-pairs.ts`) تسرد أي رمز لون من رموز المكوّنات يُرسم فوق أيٍّ، مقروءةً من الوصفات باليد،
وغرض كل زوج: `text` (4.5:1)، أو `ui` وهو حد أو مؤشر أو رمز أو حلقة تركيز لا يُعثر على عنصر التحكم أو يُقرأ بدونه
(3:1)، أو `decorative` (الخطوط الرفيعة الفاصلة). و`checkContrast(style.variables)` يقيّمها بدالة WCAG في
`@hayzo/tokens/color`.

- `CG-02`: التركيبات الست والثلاثون في العلامات الثلاث المضمّنة تمر، ولا زوج دون حدّه الأدنى.
- `CG-01`: كل رمز لون في كل طبقات المكوّنات المسجَّلة داخل زوج، أو في `CONTRAST_EXEMPT` مع سببه (الستائر، وهيكل التحميل،
  ورمز لا تقرؤه أي وصفة).
- `CG-05`: البوابة تفشل حين يجب أن تفشل (رمادي العنصر النائب القديم، وحد ضعيف، ورمز ناقص).
- `BRD-05`: خمسمئة علامة عشوائية تمر من البوابة نفسها في الفاتح والداكن. و`SFR-06`: علامات الأطراف (أسود، أبيض،
  رمادي أوسط، ألوان أولية صافية مع محايدات وخطر متعارضة) تمر من البوابتين في الأنظمة البصرية الثلاثة.

العائلة الجديدة تضيف أزواجها إلى `CONTRAST_PAIRS`، ويفشل `CG-01` إن لم تفعل. ولا شيء يتحقق من طبقات يمرّرها التطبيق في الكتالوج. وقائمة الأزواج نفسها قراءة يدوية للوصفات، لا استخراج آلي منها.

### `contrast: 'more'`

رصّة طبقات حقيقية لا علامة منطقية: `contrast-more-light` و`-dark` ترفعان النص الثانوي والعنصر النائب إلى 7:1،
والحدود إلى 4.5:1، والفواصل إلى 3:1؛ وطبقة التباين الخاصة بالعلامة ترفع اللون المميز إلى 7:1 نصًّا؛ وللنظام البصري
أن يضيف نسخته (Soft يعيد حد الحقل). `CG-03` يُلزم الست والثلاثين في العلامات الثلاث بالحد المرتفع (7 / 4.5 / 3)،
و`CG-04` يبيّن أن كل دور من تلك الأدوار يزداد تباينه.

### `contrast: 'forced'` ووضع الألوان المفروضة

`contrastForcedLayer` تحوّل كل دور لوني إلى لون نظام في CSS (`CanvasText` و`Canvas` و`Field` و`FieldText` و`GrayText`
و`Highlight` و`HighlightText`) وتزيل الظلال (`XP-16`). وتصل إلى الصفحة بطريقين:

- `experienceCss(selection)` ينتهي بمقطع `@media (forced-colors: active)` يبدّل المتغيرات المختلفة فقط، مع `!important`،
  فيعمل تلقائيًا ويغلب المتغيرات المكتوبة على العنصر (`XP-17`). ومن يستعمل التسليم على العنصر (inline) يضيف هذا
  المقطع وحده: `experienceForcedColorsCss(selection)`.
- أو يمرّر المضيف `contrast: 'forced'` بنفسه (مثلًا من `matchMedia('(forced-colors: active)')`).

هذا يجعل **المتغيرات** آمنة، ولا يجعل **الوصفات** آمنة: في وضع الألوان المفروضة يستبدل المتصفح `background-color`
ويزيل `box-shadow`، فكل ما يُفهم من الخلفية وحدها يختفي. والوصفات يملكها غير هذه الحزمة ولم تُعدَّل؛ وما تحتاجه،
مقروءًا من CSS الحالي و**غير مفحوص في متصفح**:

| الوصفة | المشكلة في الألوان المفروضة | ما تحتاجه داخل `@media (forced-colors: active)` |
|---|---|---|
| `choice.css` — المفتاح (switch) | المسار والمقبض خلفيتان فقط: التشغيل والإيقاف والمقبض تصير كلها لونًا واحدًا | حد على المسار، و`forced-color-adjust: none` على المسار والمقبض ليحتفظا بالمتغيرات (وهي ألوان نظام) |
| `choice.css` — التبويبات | مؤشر التبويب المحدد خلفية على `::after` | `forced-color-adjust: none` على المؤشر، أو رسمه حدًّا |
| `table.css` — الصف المحدد | التحديد خلفية فقط | إطار أو حد داخلي على الصف المحدد، أو `forced-color-adjust: none` مع `Highlight` و`HighlightText` |
| `overlay.css` — التلميح | بلا حد، وتعبئته المعكوسة تصير بلون الصفحة | `border: 1px solid transparent` (الحدود الشفافة تُرسم في الألوان المفروضة) |
| `choice.css` — خانة الاختيار وزر الاختيار | تعبئة الحالة المحددة تُستبدل؛ ويُفترض أن يبقى الحد والرمز | يُتحقق في متصفح؛ والأرجح أنها سليمة |
| `field.css`، `button.css` | حدود Soft الشفافة (1px) وخط Editorial السفلي يرسمها المتصفح | لا شيء متوقع؛ يُتحقق |

ولا لون نظام لمعنى «الخطر»: يصير `CanvasText` في الألوان المفروضة، فيجب أن تحمل الخطأَ رسالتُه وأيقونته (وهو كذلك:
لكل خطأ رسالة).

## أحضر علامتك

```ts
import { defineBrand, resolveExperienceStyle } from '@hayzo/styles'

const acme = defineBrand({ id: 'acme', accent: '#7A1FA2' })
resolveExperienceStyle({ visual: 'quiet', context: 'saas', language: 'ar', brand: 'acme' }, { brands: [acme] })
// React: <ExperienceScope catalogue={{ brands: [acme] }} brand="acme">…</ExperienceScope>
```

(`BRD-01`، `XS-08`.) لون مميز واحد يدخل، وأربع طبقات سمة مُتحقَّق منها تخرج: الفاتحة، والداكنة، ونسخة
`contrast: 'more'` من كلٍّ منهما.

| المدخل | معناه |
|---|---|
| `id` | حروف لاتينية صغيرة وأرقام وشرطات مفردة، 40 محرفًا على الأكثر. والمعرّفات `light` و`dark` و`contrast-normal` و`contrast-more` و`contrast-forced` محجوزة (انظر «مفتاح النمط») |
| `accent` | `'#RRGGBB'` أو `{ light, dark }` |
| `danger?` | لون الخطأ الخاص بالعلامة (بالصيغ نفسها) |
| `neutral?` | لون تُصبغ نحوه ألوان النص والأسطح والحدود |
| `name?`، `version?` | اسم العرض؛ وإصدار دقيق بصيغة `x.y.z` (الافتراضي `0.1.0`) |
| `strict?` | رفض اللون الذي يلزم تحريكه، بدل تحريكه |

ألوان العلامة ألوان ست عشرية معتمة فقط (`#RGB` أو `#RRGGBB`، أو `#RRGGBBAA` بشفافية `FF`). وأسماء الألوان (ومنها
`white` و`black`) و`rgb()` والشفافية والأرقام العربية المشرقية داخل اللون ومحارف الاتجاه كلها `invalid-color`
(`BRD-07`، `SFR-05`).

ما يُشتق لكل مظهر:

- `color.action.primary` — اللون المميز، محرَّكًا نحو الأسود (في الفاتح) أو الأبيض (في الداكن) بالقدر اللازم فقط ليبلغ
  4.5:1 **نصًّا** على كل سطح في ذلك المظهر (و7:1 في طبقات التباين المرتفع). فاللون المميز لون كتابة أيضًا (الأزرار
  المحدَّدة بإطار، وعلامات الفرز)، ولا يكفي تباينه تعبئةً. الأحمر `#E4002B` مثلًا 4.8:1 على الأبيض و4.2:1 على سطح
  غائر (رأس جدول)، فيصير `#D60028` في الفاتح.
- `color.action.on-primary` — الأبيض أو الحبر، أيهما يُقرأ على اللون المميز وعلى لون تحويمه. محسوب لا مفترض (`BRD-03`).
- `color.action.primary-hover` و`color.action.primary-soft` و`color.focus.ring`؛ والمجموعة نفسها للخطر
  (`color.status.danger` و`-hover` و`-soft` و`on-danger`). وبقية ألوان الحالة ليست من هوية العلامة.
- مع `neutral`: أدوار النص والأسطح والحدود مصبوغةً، وكل دور مُعاد فوق حدّه الأدنى.

`brand.report.light` و`.dark` يذكران لكل دور ما طُلب، وما أُنتج، وهل حُرّك، وأسوأ نسبة تباين (`BRD-04`). و`defineBrand`
يرمي `BrandError` (فيه `code`، و`issues` لكلٍّ منها `path` و`message` و`fix` و`ar`)، و`validateBrand` يرجع النتيجة بلا
رمي (`BRD-07`). ومع `strict: true` يصير اللون المحرَّك مسألة `accent-contrast`، و`fix` فيها يسمّي أقرب لون يمر (`BRD-08`).

العلامات المضمّنة: `neutral-blue` (الافتراضية، مضبوطة باليد، وطبقتها الفاتحة لم تتغير منذ البرهان الأول)، واثنتان
ينتجهما استدعاء `defineBrand` نفسه الذي يكتبه أي تطبيق: `nile-green` (`#0B6E4F`)، و`desert-amber` (`#D98E04` مع
محايدات مصبوغة؛ وفي الفاتح يُغمَّق الكهرماني إلى `#905E03` ليُقرأ نصًّا، وتقريرها يقول ذلك).

## الكتالوج

`resolveExperienceStyle(selection, catalogue?)` و`experienceCss(selection, { catalogue })` و`<ExperienceScope catalogue={…}>`
تأخذ **إضافات** إلى الكتالوج المضمّن:

```ts
const catalogue = {
  brands: [defineBrand({ id: 'acme', accent: '#7A1FA2' })],
  visualSystems: [defineVisualSystem({ id: 'brutal', name: 'Brutal', principles: ['Thick borders'], layer: visualBrutalLayer })],
  contexts: [defineContext({ id: 'kiosk-touch', name: 'Kiosk', productContext: 'kiosk', density: 'touch', requirements, layer: contextKioskLayer })],
  componentLayers: [badgeTokens], // type 'component', pure aliases of semantic tokens
}
resolveExperienceStyle({ visual: 'brutal', context: 'kiosk-touch', locale: 'ar-SA', brand: 'acme', appearance: 'dark' }, catalogue)
```

(`XP-10`.) معرّف طبقة النظام البصري `visual-<id>`، ومعرّف طبقة السياق `context-<id>`. والمعرّف الموجود مسبقًا مسألة
`duplicate-catalogue-id`: الإضافات لا تستبدل شيئًا، فمفتاح النمط الواحد يجب أن يعطي المتغيرات نفسها دائمًا (`XP-11`).
والمدخل الذي ليس على الهيئة المطلوبة مسألة كتالوج مصنّفة لا انهيار (`SFR-13`). استعمل `OpenExperienceSelection`
لتنميط الاختيارات التي فيها معرّفاتك.

كائن الكتالوج يُحفظ ناتجه بهويته، فعرّف مدخلاته (العلامات والأنظمة البصرية والسياقات) مرة واحدة خارج المكوّن. وفي
`ExperienceScope` يصح أن تكتب الكائن نفسه داخل JSX — `catalogue={{ brands: [acme] }}` — ما دامت المدخلات ثابتة: النطاق
يقارن المدخلات بهويتها ولا يعيد التركيب (`XSR-03`). أما `defineBrand(…)` داخل الرسم فينشئ علامة جديدة في كل مرة
ويعيد التركيب في كل مرة.

`COMPONENT_LAYERS` (في `component-layers.ts`) هي القائمة الوحيدة التي تُبنى منها الطبقات الأساسية:
`BASE_LAYERS = [primitiveLayer, semanticLayer, ...COMPONENT_LAYERS]`. إضافة عائلة مكوّنات مضمّنة تعني إضافة طبقتها إلى
تلك المصفوفة، ولا اختبار ولا محلِّل يسمّي الطبقات واحدة واحدة (`AT-ST-07`، `XP-18`). والملف استيرادات ومصفوفة واحدة
فقط ليكتبه مولِّد. و`registerComponentLayers(extra, registry?)` هي الصيغة الخالصة المستعملة لإضافات الكتالوج.

## التسليم الثابت (SSR والمضيفون بلا React)

```ts
import { experienceCss } from '@hayzo/styles'

const css = experienceCss({ visual: 'quiet', context: 'saas', language: 'ar', appearance: 'dark' })
```

النص فيه `EXPERIENCE_BASE_CSS` (قاعدتا `color-scheme` وقاعدة التلوين)، ثم الخصائص المخصصة نفسها التي يكتبها
`ExperienceScope` على العنصر، تحت `[data-hz-experience='<مفتاح النمط>']`، ثم مقطع الألوان المفروضة. الخيارات:
`selector` (مثل `:root`)، و`catalogue`، و`base: false`، و`forcedColors: false`. ويرمي `ExperienceError` (فيه `code`
و`stage` و`issues`) للاختيار الذي لا يُركَّب، وللمحدِّد الفارغ أو المكوّن من مسافات فقط (`invalid-selector`، `SFR-10`).
والمحدِّد غير الفارغ يُكتب كما هو بلا فحص لصحته: هو نص يكتبه المضيف.

في React، `<ExperienceScope delivery="stylesheet">` يكتب السمات ولا يكتب متغيرات على العنصر: المضيف حمّل CSS مسبقًا.
`XP-14` و`XS-05` يبيّنان أن التسليمين يعرّفان مجموعة المتغيرات نفسها في التركيبات الست والثلاثين. وبلا React ضع
`data-hz-experience="<key>"` و`data-appearance` و`dir` و`lang` على العنصر بنفسك (`experienceSelector(key)` يعطي المحدِّد،
و`style.key` يعطي المفتاح).

### مفتاح النمط

مفتاح النمط هو `visual · context-preset-id · locale`، ثم ` · dark`، ثم معرّف العلامة، ثم ` · contrast-more` أو
` · contrast-forced` حين لا تكون القيم الافتراضية — فمفاتيح البرهان الأول لم تتغير (`XP-04`). واللغة المحلية
والتفضيلات لا تغيّر أي متغير (`XP-19`، `SFR-09`).

ولأن المفتاح يكتب المظهر والعلامة ومستوى التباين كلمات متتابعة، حُجزت تلك الكلمات عن معرّفات العلامات: علامة اسمها
`dark` في المظهر الفاتح كانت ستأخذ مفتاح العلامة الافتراضية في المظهر الداكن، أي مفتاحًا واحدًا لمجموعتين من
المتغيرات ومحدِّدًا واحدًا لورقتَي أنماط. `defineBrand` يرفضها بـ `invalid-id`، والكتالوج يرفض العلامة المكتوبة باليد
بـ `invalid-catalogue-entry` (`SFR-01`، `SFR-02`). ويبقى على المضيف ألا يحمّل في صفحة واحدة ورقتين من كتالوجين
مختلفين يعطيان المعرّف نفسه ألوانًا مختلفة.

## النطاقات (`@hayzo/react`)

خصائص `ExperienceScope`: `selection?` (جزئي)، و`brand?`، و`catalogue?`، و`delivery?` (`'inline'` أو `'stylesheet'`)،
و`paint?`، وسمات العناصر المعتادة. النطاق المتداخل يرث اختيار أبيه وكتالوجه ويغيّر ما يذكره فقط؛ وذكر `language` أو
`locale` يستبدل الاثنين معًا (`XS-04`، `XP-13`). و`useExperience()` يرجع سياق التجربة (`locale` و`direction`
و`numberingSystem` و`calendar` و`density` و`motion` و`contrast` و`region` و`defaultCurrency` و`timeZone`
و`firstDayOfWeek` …) ومعه `appearance` و`brand` و`hourCycle` و`regional`.

أمران في الوراثة يحسن معرفتهما:

- **المنطقة تتبع اللغة المحلية ما لم تُذكر.** نطاق `{ language: 'en' }` داخل نطاق عربي لم يذكر `region` يصير `en-US`
  ومنطقته `US` غير المدعومة، فيفقد العملة وبداية الأسبوع والمنطقة الزمنية. اذكر `region` على النطاق الأب (أو على
  الابن) ليحتفظ النطاق الإنجليزي بحقائق مصر أو السعودية (`XSR-05`).
- **كتالوج النطاق الابن يستبدل كتالوج الأب ولا يُدمج معه.** إن ورث الابن علامة من كتالوج الأب ثم أعطيته كتالوجًا
  لا يحويها، فالنتيجة `unknown-brand`.

عنصر النطاق يحمل `dir` و`lang` و`data-numerals` (بالقيمة الحقيقية، ومنها `arabext`) و`data-calendar`
و`data-appearance` و`data-contrast` و`data-brand` و`data-density` و`data-motion` و`data-mixed-script`، وحين تُعرف
القيمة فقط: `data-region` و`data-currency` و`data-time-zone` و`data-week-start` و`data-hour-cycle`. والبوابات
(portals) تنسخها كلها (`XS-06`، `XSR-04`).

## الواجهة العامة

| الوحدة | ما تصدّره |
|---|---|
| `experience.ts` | `resolveExperienceStyle`، `experienceCss`، `experienceForcedColorsCss`، `experienceSelector`، `EXPERIENCE_BASE_CSS`، `mergeSelection`، `selectionKey`، `experienceProfile`، `DEFAULT_SELECTION`، `ALL_SELECTIONS`، `ALL_APPEARANCE_SELECTIONS`، `ExperienceError`؛ والأنواع `ExperienceSelection`، `OpenExperienceSelection`، `ExperienceStyle`، `ExperienceStyleResult`، `ExperienceIssue`، `ExperienceStage`، `ExperienceCssOptions` |
| `environment.ts` | `resolveEnvironment`، `LANGUAGES`، `LOCALES`، `NUMERALS`، `CALENDARS`، `HOUR_CYCLES`؛ والأنواع `ExperiencePreferences`، `Environment`، `RegionalDefaults`، `EnvironmentIssue`، `LanguageId`، `LocaleId`، `NumeralsId`، `CalendarId`، `HourCycle` |
| `appearance.ts` | `APPEARANCES`، `CONTRASTS`، `NEUTRAL_ROLES`، `CONTRAST_MORE_ROLES`، `FORCED_ROLES`، `appearanceDarkLayer`، `contrastMoreLightLayer`، `contrastMoreDarkLayer`، `CONTRAST_MORE_LAYERS`، `contrastForcedLayer`؛ والنوعان `Appearance`، `ContrastLevel` |
| `brand.ts` | `defineBrand`، `validateBrand`، `brandAsset`، `brandLayerId`، `BrandError`، `BRAND_VERSION`، `RESERVED_BRAND_IDS`؛ والأنواع `BrandInput`، `BrandDefinition`، `BrandColorReport`، `BrandIssue` |
| `catalogue.ts` | `VISUAL_SYSTEMS`، `CONTEXTS`، `BRANDS`، `BRAND`، `BASE_LAYERS`، `DEFAULT_BRAND_ID`، `defineVisualSystem`، `defineContext`، `resolveCatalogue`؛ والأنواع `ExperienceCatalogue`، `VisualSystemEntry`، `ContextEntry`، `VisualSystemId`، `ContextId`، `BrandId` |
| `component-layers.ts` | `COMPONENT_LAYERS`، `registerComponentLayers` |
| `contrast-pairs.ts` | `CONTRAST_PAIRS`، `CONTRAST_EXEMPT`، `PAGE`، `checkContrast`؛ والأنواع `ContrastPair`، `ContrastReport`، `ContrastFinding` |
| `generated/region-defaults.ts` | `REGION_DEFAULTS`، `REGION_DEFAULTS_SOURCE`، `SUPPORTED_REGIONS`؛ والأنواع `RegionDefaults`، `RegionFact`، `CorpusConfidence`، `SupportedRegion` |
| `tokens*.ts` | طبقات الرموز نفسها (`primitiveLayer`، `semanticLayer`، طبقات المكوّنات، وطبقات العلامة والأنظمة البصرية والسياقات، و`shadowLayer`) |

## الثوابت

- الاختيارات الثمانية عشر الأولى ومفاتيحها والحقول القائمة في سياقاتها وسجلات طبقاتها وكل متغير فيها كما كانت، ما
  عدا لون العنصر النائب المذكور أعلاه والمتغيرات الجديدة (`color.surface.canvas` و`color.status.on-danger`
  و`color.shadow.*` و`color.palette.neutral.500`). وسياقات العربية تحمل فوق ذلك العملة المصرية وبداية الأسبوع
  والمنطقة الزمنية.
- الاختيار نفسه مع الكتالوج نفسه يعطي النمط نفسه. لا ساعة، ولا DOM، ولا `Intl` وقت التركيب.
- الاختيار الذي لا يُركَّب لا نمط له: لا بديل احتياطي.
- الحقائق الإقليمية موجودة لـ EG و SA فقط، ولا تُقرَّب.
- رموز المكوّنات أسماء بديلة خالصة؛ والسمة لا تصل إلى المقاسات ولا الشكل ولا الهندسة؛ والسياق لا يصل إلى اللون.
- مفتاح النمط الواحد لا يسمّي مجموعتين من المتغيرات داخل كتالوج واحد (`SFR-02`).

## الحدود المعروفة

- **لم يُفحص شيء في متصفح.** القيم الداكنة و`color-scheme` ومقطع الألوان المفروضة وقاعدة التلوين فُحصت نصًّا وأرقامًا
  فقط.
- **الصور المرجعية قديمة لسبب واحد**: تغيّر لون العنصر النائب. يجب أن يعيد شخص توليدها ومراجعتها؛ وهذه الحزمة لم
  تمسّها.
- **حقل Soft المعبّأ بلا حد 3:1 في التباين العادي** (تعبئته 1.15:1 مقابل الصفحة وحده شفاف). هذا إخفاق في معيار
  WCAG 1.4.11 لم يُصلَح: البوابة تسجّله `absent` ولا تُنجحه (`CG-02`)، و`contrast: 'more'` يعيد الحد. وإصلاحه في
  التباين العادي يعني تغيير معالجة Soft، وهذا قرار تصميم يغيّر شكل تركيبات قائمة.
- **الوصفات ليست آمنة في الألوان المفروضة بعد** — انظر الجدول أعلاه.
- بوابة التباين تغطي الأزواج المسرودة، وهي قراءة يدوية للوصفات. والنظام البصري الذي يحمل لونًا حرفيًا يتجاوز السمة.
- حالات التعطيل (`disabled`) خارج البوابة (يعفيها WCAG، وتُرسم بعتامة مخفّضة).
- لا يُستعمل تخفيف النص الكبير (3:1) أبدًا: كل زوج نصي مُلزم بـ 4.5:1.
- `defineBrand` يحرّك اللون على خط sRGB مستقيم نحو الأسود أو الأبيض، فاللون المحرَّك كثيرًا يفقد تشبّعه؛ مرّر
  `{ light, dark }` لتختار القيمتين بنفسك.
- `currency` و`timeZone` يُفحصان صيغةً فقط (انظر «الاختيار»).
- `en-US` بلا افتراضيات إقليمية، ولا توجد لغة محلية أو منطقة غير ما ذُكر. و`hourCycle` ليس من `ExperienceContext` في
  الأساسات؛ يُرجَع إلى جانبه.
- اتباع نظام التشغيل (`prefers-color-scheme` و`prefers-contrast` و`prefers-reduced-motion`) مهمة المضيف: التركيب
  خالص ولا يقرأ حالة المنصة. المقطع التلقائي الوحيد هو مقطع الألوان المفروضة، وحيث يُحمَّل ناتج `experienceCss` فقط.
- البوابة (portal) تنسخ سمات النطاق ومتغيراته المكتوبة على العنصر مرة واحدة عند الفتح، ولا تنسخ تلوين الخلفية.

</div>
