<div dir="rtl" lang="ar">

# @hayzo/experience

```ts
import { checkExperience, compose, posCheckout } from '@hayzo/experience'

const tree = compose(posCheckout) // the checkout task as a layout tree: regions, slots, emphasis, reach

checkExperience(posCheckout, tree) // [] — no rule is broken
```

استيراد واحد واستدعاء واحد، بلا إعداد: تدخل مهمة موصوفة فتخرج شجرة تخطيط، ثم يُسأل الفاحص هل خالفت الشجرة قاعدة.
والقيم الافتراضية عربية أولًا: اتجاه الواجهة من اليمين إلى اليسار، ونمط التركيب المتوازن، ونافذة واسعة. الاختبار
`EXP-01` في `src/readme.test.ts` يشغّل هذا المقطع كما هو مكتوب.

**مستوى الدليل: اختبارات وحدات فقط** (117 اختبارًا على Vitest في Node). الحزمة تُنتج بيانات تصف التجربة ولا ترسم
شيئًا، فلم يُفحص شيء منها في متصفح ولا على جهاز ولا بقارئ شاشة ولا مع مستخدمين. والصياغة العربية للقواعد
والرسائل والتسميات لم يراجعها مدقق لغوي بعد.

## الفكرة

السمة (theme) تغيّر اللون والشكل، والسياق يغيّر المقاسات. لكن نقطة بيع في مصنع (كثيفة، بلوحة المفاتيح، والماسح
أولًا) ونقطة بيع في مطعم (بطاقات كبيرة تُلمس، ومساحات رحبة) تختلفان في شيء آخر: كثافة المعلومات، وطريقة
تجميعها، وطريقة الوصول إلى الإجراءات، ونمط التفاعل نفسه. والمهمة في الحالين واحدة.

هذه الحزمة تجعل ذلك الاختلاف شيئًا **يُوصف ويُركَّب ويُختبر**. وهي الطبقات العليا من هذا السلّم:

| الطبقة | السؤال الذي تجيب عنه | أين تعيش |
|---|---|---|
| القصد (Intent) | ماذا يريد الشخص أن ينجز، ومتى نقول إنه أنجزه؟ | `task` |
| بنية المعلومات (Information Architecture) | ما المعلومات، وما أهميتها، وما العلاقات بينها؟ | `task` |
| عقد التفاعل (Interaction) | ما الإجراءات، وكم تتكرر، وما خطورتها، وما الحالات؟ | `task` |
| التركيب (Composition) | أي منطقة لكل معلومة، وبأي ترتيب، وعلى أي بُعد؟ | `grammar` |
| التسلسل البصري (Visual Hierarchy) | كم يُبرَز كل عنصر، بأدوار مجردة؟ | `hierarchy` |
| اللغة البصرية (Visual Language) | كيف يبدو؟ | `@hayzo/styles`، وليست هنا |
| تعبير العلامة (Brand Expression) | بأي هوية؟ | `@hayzo/styles`، وليست هنا |

المهمة لا تعرف شيئًا عن المناطق ولا المقاسات ولا الألوان. ونمط التركيب دالة خالصة: `(المهمة، الظرف) ← شجرة`.
والظرف (situation) خمسة أشياء: الكثافة، ووسيلة الإدخال، وفئة النافذة، واتجاه الواجهة، وخبرة المشغِّل. والكثافة
تُحمل في الشجرة ولا تقرؤها قاعدة بعد (انظر «حدود معروفة»).

## مثال: إتمام البيع

وصف المهمة `pos.checkout` يقول ما يهم فقط. هذا جزء منه:

```ts
{ id: 'total', kind: 'summary', dataType: 'money', importance: 'critical', summarises: ['subtotal', 'discount', 'tax'], group: 'totals', … }
{ id: 'catalogue', kind: 'collection', importance: 'primary', dependsOn: ['product-search'], feeds: ['order-lines'], cardinality: { typical: 60 }, … }
{ id: 'pay', importance: 'primary', frequency: 'every-time', risk: 'reversible', shortcut: 'confirm' }
{ id: 'void-order', importance: 'secondary', frequency: 'rare', risk: 'destructive', confirmation: 'explicit' }
{ kind: 'always-visible', id: 'total-visible', item: 'total', while: ['building', 'error', 'offline'] }
```

ومن هذا الوصف نفسه يخرج نمطا تركيب بتجربتين مختلفتين:

```ts
import { operatorDense, touchGuided, checkEquivalence, diffExperience, posCheckout } from '@hayzo/experience'

const till = operatorDense(posCheckout)   // keyboard and scanner
const board = touchGuided(posCheckout)    // touch tiles
```

```text
operator-dense (wide)                                 touch-guided (medium)
stack                                                 stack
  command-bar  product-search* · void-order ·           status  connection
               open-drawer · reprint-receipt ·          split 1:1
               apply-discount · set-customer ·            workspace  product-search
               hold · PAY                                            catalogue (grid of tiles)
  split 3:1                                               stack
    workspace  order-lines (table)                          summary  order-lines (list)
    stack                                                            subtotal, discount, tax → one step
      summary    subtotal, discount, tax, TOTAL                      TOTAL
      inspector  customer, customer-phone                   command-bar  set-customer · hold · PAY
  status  connection, pending-sync                                       void-order → one step
on demand: navigator.lookup  catalogue (table)                           3 tertiary actions → overflow
* initial focus                                       on demand: inspector  customer, customer-phone
```

في الأول يمسح المشغِّل الصنف أو يكتب اسمه، والطلب جدول في مساحة العمل، وكل الإجراءات ظاهرة ولكل منها اختصار.
وفي الثاني تملأ بطاقات الأصناف مساحة العمل، والطلب «تذكرة» بجانبها، والدفع آخر ما في أسفل عمود النهاية
المنطقية، وإلغاء الطلب على بُعد خطوة حتى لا يُلمس خطأً.

والعبارة «المعنى نفسه بتجربة مختلفة» تصير اختبارًا:

```ts
checkEquivalence(posCheckout, till, board).equivalent // true
diffExperience(till, board)
// { subject: { type: 'information', id: 'order-lines' }, aspect: 'region', a: 'workspace', b: 'summary' }
// { subject: { type: 'information', id: 'catalogue' }, aspect: 'arrangement', a: 'table', b: 'grid' }
// { subject: { type: 'action', id: 'void-order' }, aspect: 'reach', a: 'always', b: 'one-step' } …
```

التكافؤ معناه: المعلومات نفسها يمكن الوصول إليها، والإجراءات نفسها متاحة، والإجراء الأساسي واحد، وكل معلومة
حرجة ظاهرة في الشجرتين. وما عدا ذلك حر.

ولكل موضع سبب يمكن السؤال عنه:

```ts
import { explain, balancedResponsive } from '@hayzo/experience'

explain(balancedResponsive(posCheckout, { viewport: 'narrow' })).find((e) => e.subject.id === 'total')?.steps
// facet     C-FACET              outcome (summarises: subtotal)
// region    B-REGIONS            summary
// reach     B-DISCLOSURE         always
// region    G-CRITICAL-VISIBLE   summary.pinned     ← the summary collapsed on a phone; the critical total stays pinned
// emphasis  E-BASE               4
```

## الواجهة العامة

كل شيء يُستورد من `@hayzo/experience`، ولكل وحدة مسار فرعي ودليل خاص بها.

| الوحدة | ما تقدمه |
|---|---|
| [`task`](src/task/README.md) | `defineTask(input)`، `validateTask(input)`، `analyseTask(task)`، والمفردات المغلقة (`IMPORTANCES`، `DATA_TYPES`، `SHORTCUT_INTENTS`…) والأنواع `TaskInput` و`TaskSpec` |
| [`grammar`](src/grammar/README.md) | `compose(task, { grammar?, situation? })`، `operatorDense`، `touchGuided`، `balancedResponsive`، `composeWith(profile, task, situation?)`، `defineGrammar(profile)`، `GRAMMARS`، `RULES`، `ruleOf(id)`، ودوال القراءة `regionsOf` و`slotsOf` و`findSlot` و`isInView` و`physicalSide` |
| [`rules`](src/rules/README.md) | `STATIC_RULES`، `rulesOfGrammar(profile)`، والنوعان `Rule` و`RuleId` |
| [`hierarchy`](src/hierarchy/README.md) | `treatmentOf(kind, emphasis, options?)`، `INFORMATION_TREATMENTS`، `ACTION_TREATMENTS`، `HIERARCHY_CHANNELS` |
| [`check`](src/check/README.md) | `checkExperience(task, tree)`، `checkEquivalence(task, a, b)`، `diffExperience(a, b)`، `primaryActionOf(tree)` |
| [`explain`](src/explain/README.md) | `explain(tree)`، `layersOf(task, tree)` |
| [`tasks`](src/tasks/README.md) | `posCheckout`، `posShiftClose`، `erpCustomerLedger`، `TASKS`، `TASK_MESSAGES`، `labelOf(code, locale?)`، `posShiftCloseSample` |
| الأخطاء | `ExperienceError` (`code`، `message`، `fix`، `en`، `ar`، `issues`) |

التدرّج من الأسهل إلى الأكثر تحكمًا: `compose(task)` ← `compose(task, { grammar, situation })` ←
`composeWith(defineGrammar({ ...BALANCED_RESPONSIVE, … }), task)`. كل مستوى يعمل وحده.

## أنماط التركيب الثلاثة

| | `operator-dense` | `touch-guided` | `balanced-responsive` |
|---|---|---|---|
| لمن | نقطة بيع صناعية، مكتب خلفي | مطاعم، أكشاك، أجهزة لوحية | برامج الأعمال عمومًا، وهو الافتراضي |
| المجموعات الكبيرة | جدول بكل حقوله (أكثر من 5 عناصر أو 3 حقول فأكثر) | شبكة بطاقات (أكثر من 8 عناصر) | جدول (أكثر من 10 عناصر)، وقائمة في النافذة الضيقة |
| المصدر الذي يُنتقى منه | يُستدعى بالبحث عند الطلب | يملأ مساحة العمل | يملأ مساحة العمل |
| الإجراءات الظاهرة | حتى 12، و4 في النافذة الضيقة | 4 ثم 3 ثم 2، والمُتلِف يبعد خطوة دائمًا | 6 ثم 4 ثم 2 |
| الاختصارات | لكل إجراء، وتُعرض | المعلنة فقط، ولا تُعرض | المعلنة فقط، وتُعرض للوحة المفاتيح وللخبير |
| الإفصاح | كل شيء ظاهر | تدريجي بحسب الخبرة | بحسب فئة النافذة |
| التركيز الأول | أول حقل تصفية أو إدخال | لا شيء | أول حقل، ما لم تكن النافذة ضيقة أو الإدخال باللمس |
| الإجراء الأساسي | نهاية شريط الأوامر | آخر ما في النهاية المنطقية والأسفل | نهاية شريط الأوامر |

كل رقم وجدول هنا **بيانات** في ملف النمط (`src/grammar/profiles.ts`)، لا مسارات في الكود. وفي الأنماط الثلاثة
الجاهزة تقرأ الجملة والسلوك الرقم نفسه (`EXP-19`). والنمط المشتق بـ`defineGrammar` يغيّر السلوك ببياناته
(`EXP-44`)، لكنه يرث الجمل نصوصًا كما هي، فعلى صاحبه أن يعيد كتابة ما تغيّر معناه في `statements` (`EXP-94`).
وكل وصف نمط يقبله `defineGrammar` يعطي شجرة لا تخالف قاعدة عامة (`EXP-91`، 600 وصف عشوائي).

## الثوابت

يتحقق `checkExperience` من هذه القواعد على أي شجرة، مهما كان مصدرها:

| القاعدة | نصها |
|---|---|
| `G-COMPLETE` | كل معلومة وكل إجراء يوضع مرة واحدة فقط، ولا يوضع شيء من خارج المهمة. |
| `G-CRITICAL-EMPHASIS` | المعلومة الحرجة لا تنزل درجة إبرازها عن 3. |
| `G-CRITICAL-VISIBLE` | المعلومة الحرجة ظاهرة دائمًا: لا على بُعد خطوة ولا في قائمة المزيد. |
| `G-PRIMARY-UNIQUE` | الإجراء الأساسي واحد وظاهر دائمًا. |
| `G-PRIMARY-HIGHEST` | للإجراء الأساسي أعلى درجة إبراز في منطقته، وحده. |
| `G-DESTRUCTIVE-APART` | الإجراء المُتلِف لا يجاور الإجراء الأساسي. |
| `G-REACH-MONOTONE` | بين الإجراءات غير المُتلِفة، لا يكون الأهم أبعد منالًا من الأقل أهمية. |
| `G-LOGICAL-ONLY` | الشجرة لا تعرف إلا البداية والنهاية المنطقيتين. |
| `G-STATES-PRESENTED` | كل حالة غير حالة الجاهزية تُعرض في منطقة دائمة. |
| `G-ACCELERATOR-UNIQUE` | لا يشترك إجراءان في اختصار واحد. |
| `G-WELL-FORMED` | الشجرة سليمة البناء. |

ومعها ما يدّعيه نمط التركيب عن نفسه (مثل «لا جداول في نمط اللمس»)، وقيود المهمة نفسها (`K-…`) مثل «الإجمالي
ظاهر دائمًا ما دام هناك طلب».

**العربية بالبناء.** اتجاه الواجهة لا يغيّر بنية الشجرة: شجرة RTL وشجرة LTR متطابقتان إلا في
`situation.direction` (`EXP-36` و`EXP-81`). واتجاه المحتوى مستقل عن اتجاه الواجهة: المعرِّفات وأرقام الهاتف
تُعزل باتجاه الكتابة اللاتينية، والنص الحر يتبع أول حرف قوي الاتجاه فيه، والأعداد تُحاذى إلى النهاية المنطقية
في أعمدة الجداول. والتسلسل البصري لا يستعمل الحروف الكبيرة ولا المائلة ولا تباعد الحروف، فلا شيء منها يصلح
للخط العربي. والتسميات رموز رسائل لا نصوص، فلا تدخل جملة إنجليزية إلى وصف المهمة. والمبالغ وحدات صغرى صحيحة.

## ما ليس هنا عمدًا

- **اللغة البصرية وتعبير العلامة.** لا ألوان ولا مقاسات ولا خطوط ولا ظلال. هذه في `@hayzo/styles` (الطبقات
  S0 إلى S7). ما هنا يتوقف عند أدوار مجردة مثل «خطوتان أكبر» و«نبرة قوية» و«سطح مستقل».
- **المكوّنات.** لا React ولا DOM ولا CSS. الشجرة بيانات، ورسمها عمل `@hayzo/react` لاحقًا.
- **أي «تخطيط آلي بالذكاء الاصطناعي».** لا نموذج لغوي ولا تخمين ولا بحث عن تخطيط أمثل. كل موضع ناتج عن قاعدة
  معلنة لها معرِّف وجملة، ويمكن تتبّعه. والمدخل نفسه يعطي المخرج نفسه دائمًا.
- **اختيار نمط التركيب تلقائيًّا.** صاحب المنتج يختار النمط؛ الحزمة لا تستنتجه من الظرف.
- **مفاتيح الاختصارات.** الشجرة تحمل غرض الاختصار (`confirm`) أو موضعًا مرقَّمًا، لا مفتاحًا بعينه.
- **الحقائق الإقليمية.** لا نسب ضريبة ولا فئات عملة ولا أي معلومة من قاعدة المعرفة. البند `tax` مبلغ فقط،
  وصفوف `posShiftCloseSample` أرقام توضيحية.
- **منطق المجال.** لا حساب ضريبة ولا مطابقة نقدية. الوصف يقول إن الفرق «يلخِّص» المتوقع والمعدود، ولا يحسبه.

## حدود معروفة

- لكل مهمة إجراء أساسي واحد بالضبط. شاشة للقراءة فقط بلا إجراء يُتمها لا توصف بهذا النموذج بعد.
- **حقول تُوصف ولا تقرؤها قاعدة بعد:** `situation.density` (المقاسات من شأن طبقة السياق في `@hayzo/styles`،
  و`EXP-113` يثبت أن الكثافات الثلاث تعطي الشجرة نفسها)، و`needs` في الإجراء، و`capture` في حقل الإدخال،
  و`staleInformation` و`transitions`. يُتحقق من صحتها في الوصف وتظهر في طبقة المعلومات، ولا أثر لها في
  التركيب ولا في الفحص. فلا قاعدة تضمن مثلًا أن ما «يحتاجه» الإجراء ظاهر حين يكون الإجراء ظاهرًا.
- **قيود المهمة تُفحص ولا تُحَل.** المركِّب لا يغيّر موضعًا ليُرضي قيدًا؛ فإن لم يحققه النمط بلّغ عنه الفاحص
  بمعرِّف القيد (`EXP-114`)، وعلى صاحب المهمة أن يغيّر الوصف أو النمط.
- الحالات آلة حالات مسطحة. حالتان متزامنتان (انقطاع الاتصال أثناء إعداد طلب) تُكتبان حالةً واحدة.
- الشجرة ساكنة: تقول أين تُعرض كل حالة، وما يتعطل فيها مذكور في وصف المهمة، لكن لا شجرة لكل حالة.
- المناطق ست أدوار في مستوى واحد. المهام متعددة الخطوات (المعالجات) تُكتب عدة مهام.
- حقول المجموعة «ظاهرة» أو «في التفاصيل» فقط، بلا درجة إبراز لكل حقل.
- العتبات (5 و8 و10 عناصر، و12 إجراءً) اختيارات تصميم لم تُقَس على مستخدمين.
- قيد `together` يتحقق في الأنماط الثلاثة حين تكون العناصر في مجموعة واحدة وبأهمية واحدة، لأن التثبيت عند
  طيّ المنطقة يجري لكل معلومة حرجة على حدة.
- الفاحص يثق في شكل الشجرة كما تحدده الأنواع. كائن مشوَّه تمامًا قد يرمي خطأً بدل أن يُنتج قائمة مخالفات.
- خريطة الإبراز إلى أدوار المعالجة لم تُربط بعد برموز `@hayzo/styles`.

</div>

<div dir="ltr" lang="en">

# @hayzo/experience (English)

The first code block above is the smallest correct usage: one import, one call, no configuration. A described
task goes in, a layout tree comes out, and the checker says whether the tree breaks a rule. The defaults are
Arabic-first: right-to-left, the balanced grammar, a wide viewport. Test `EXP-01` runs that block as written.

**Evidence level: unit-verified only** (117 Vitest tests under Node). The package produces data that describes
an experience and renders nothing, so nothing here was checked in a browser, on a device, with a screen reader
or with users. The Arabic wording of rules, messages and labels has not been reviewed by a native editor.

## The idea

A theme changes colour and shape; a context changes sizes. An industrial point of sale (dense, keyboard,
barcode first) and a hospitality one (large touch tiles, roomy) differ in something else: information density,
grouping, how actions are reached and the interaction pattern itself. The task is the same.

This package turns that difference into something that can be **described, composed and tested**. It holds the
upper layers of the stack: Intent, Information Architecture and Interaction (`task`), Composition (`grammar`)
and Visual Hierarchy (`hierarchy`). Visual Language and Brand Expression already exist as the style plane in
`@hayzo/styles` and are not duplicated here.

A task knows nothing about regions, sizes or colours. A grammar is a pure function `(task, situation) → tree`,
where the situation is density, input modality, viewport class, interface direction and operator expertise.

## The checkout example

`pos.checkout` states only what matters: the total is a critical summary of subtotal, discount and tax; the
catalogue is a collection of about 60 entries that feeds the order lines and is filtered by the product search;
pay is the primary action, taken every time; void is rare and destructive; and the total must always be visible
while an order exists. From that one spec:

- `operatorDense(posCheckout)` gives a till: the search field has initial focus in the command bar, the order
  is a table in the workspace, the catalogue is a lookup one step away, all seven actions are in view and each
  has an accelerator.
- `touchGuided(posCheckout)` gives a tile board: the catalogue is a grid of tiles in the workspace with its
  search directly before it, the order is a ticket in the summary, pay is the last thing at the logical end and
  bottom, void is one step away so it cannot be tapped by mistake, and tertiary actions are in overflow.

`checkEquivalence(posCheckout, till, board).equivalent` is `true`: the same information is reachable, the same
actions are available, the primary action is the same and every critical item is in view in both.
`diffExperience(till, board)` lists what differs. `explain(tree)` gives, for every placed item, the chain of
rules that put it there, and `layersOf(task, tree)` returns the three views: information only, structure only,
and the embodied plan.

## Public API

Everything is exported from `@hayzo/experience`; each module also has a subpath and its own README (in Arabic).

| Module | Exports |
|---|---|
| `task` | `defineTask`, `validateTask`, `analyseTask`, the closed vocabularies, `TaskInput`, `TaskSpec` |
| `grammar` | `compose`, `operatorDense`, `touchGuided`, `balancedResponsive`, `composeWith`, `defineGrammar`, `GRAMMARS`, `RULES`, `ruleOf`, `regionsOf`, `slotsOf`, `findSlot`, `isInView`, `physicalSide` |
| `rules` | `STATIC_RULES`, `rulesOfGrammar`, `Rule`, `RuleId` |
| `hierarchy` | `treatmentOf`, `INFORMATION_TREATMENTS`, `ACTION_TREATMENTS`, `HIERARCHY_CHANNELS` |
| `check` | `checkExperience`, `checkEquivalence`, `diffExperience`, `primaryActionOf` |
| `explain` | `explain`, `layersOf` |
| `tasks` | `posCheckout`, `posShiftClose`, `erpCustomerLedger`, `TASKS`, `TASK_MESSAGES`, `labelOf`, `posShiftCloseSample` |
| errors | `ExperienceError` with `code`, `message`, `fix`, `en`, `ar`, `issues` |

## Invariants

`checkExperience` verifies, on any tree: every item and action placed exactly once (`G-COMPLETE`); critical
information never below emphasis 3 (`G-CRITICAL-EMPHASIS`) and always in view (`G-CRITICAL-VISIBLE`); a unique
primary action, in view (`G-PRIMARY-UNIQUE`), alone at the highest emphasis in its region
(`G-PRIMARY-HIGHEST`); destructive actions never adjacent to it (`G-DESTRUCTIVE-APART`); reach monotone in
importance among non-destructive actions (`G-REACH-MONOTONE`); logical sides only (`G-LOGICAL-ONLY`); every
state presented (`G-STATES-PRESENTED`); unique accelerators (`G-ACCELERATOR-UNIQUE`); a well-formed tree
(`G-WELL-FORMED`). It also verifies what the tree's grammar claims about itself and the task's own constraints.

Interface direction never changes the structure of a tree: the RTL and LTR trees are identical except for
`situation.direction`. Content direction is separate: identifiers and phone numbers are isolated left-to-right,
free text follows its first strong character, and numbers align to the logical end of table columns.

## Deliberately not here

- Visual language and brand expression: no colours, sizes, fonts or shadows. Those live in `@hayzo/styles`.
- Components: no React, no DOM, no CSS. Rendering a tree is later work in `@hayzo/react`.
- Any automatic "AI layout": no language model, no guessing, no search for an optimal layout. Every placement
  comes from a declared rule with an id and a sentence, and the same input always gives the same output.
- Automatic choice of grammar, concrete shortcut keys, regional facts (tax rates, denominations) and domain
  logic (tax calculation, cash reconciliation).

## Known limits

Exactly one primary action per task; a flat state machine; a static tree (one tree, not one per state); six
region roles on one level, so multi-step flows are several tasks; collection fields are only shown or in
detail; the thresholds (5, 8 and 10 entries, 12 actions) are design choices not measured with users; the
`together` constraint holds across the three grammars when the items share a group and an importance; the
checker trusts the tree's typed shape; and the emphasis-to-treatment mapping is not yet realised by
`@hayzo/styles` tokens.

Described but not yet read by any rule: `situation.density` (sizes belong to the context layer of
`@hayzo/styles`; the three densities give the same tree), an action's `needs`, an input's `capture`,
`staleInformation` and `transitions`. They are validated and shown in the information layer, and nothing
guarantees, for example, that what an action needs is in view when the action is. Task constraints are checked,
not solved: the composer never moves anything to satisfy one, and the checker reports it with the constraint's
id. A grammar derived with `defineGrammar` changes behaviour through its data but inherits the sentences as
text, so its author rewrites the `statements` whose meaning changed.

</div>
