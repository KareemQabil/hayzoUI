# Menu — محرّك القوائم المنسدلة وقوائم السياق

```ts
import { createMenu } from '@hayzo/headless/menu'

const chosen: string[] = []
const menu = createMenu({
  items: ['نسخ', 'لصق', { key: 'more', textValue: 'المزيد', children: ['طباعة', 'تصدير'] }],
  onEffect: (effect) => {
    if (effect.type === 'select') chosen.push(effect.key)
  },
})
menu.send({ type: 'key', key: 'ArrowDown' }) // تفتح على «نسخ»
menu.send({ type: 'key', key: 'End' })       // «المزيد»
menu.send({ type: 'key', key: 'ArrowLeft' }) // RTL: السهم الأيسر يفتح القائمة الفرعية
menu.send({ type: 'key', key: 'Enter' })     // يختار «طباعة» ويغلق الكل

chosen    // ['طباعة']
menu.open // false
```

استيراد واحد واستدعاء واحد. الاتجاه الافتراضي `'rtl'`، فالسهم الأيسر هو الذي يفتح القائمة الفرعية دون أي
إعداد. الاختبار `MNU-01` يشغّل هذا المقطع كما هو.

> **مستوى الدليل: متحقَّق منه بالاختبارات الوحدوية فقط (unit-verified only).** لم يُختبر أي شيء هنا في متصفح،
> ولا مع قارئ شاشة، ولا بفأرة أو لمس حقيقيين.

## الغرض

آلة الحالة التي سيُربط بها `DropdownMenu` و`ContextMenu`. دالة اختزال نقيّة:

```ts
menuReducer(state, event, ctx) → { state, effects, handled }
```

- **القوائم الفرعية مسار** (`state.path`): مفاتيح العناصر التي قوائمها الفرعية مفتوحة، من الخارج إلى الداخل.
- **الأسهم منطقية**: سهم نهاية السطر يفتح القائمة الفرعية وسهم بدايته يغلقها. في RTL: `ArrowLeft` يفتح
  و`ArrowRight` يغلق. التحويل يأتي من محرّك `keyboard` (`listKeyAction`)، لا من شرط محلي.
- **مؤقّتات نيّة التحويم** تأثيرات: `startTimer` / `cancelTimer`، يجيب عنها الرابط بحدث `timer`. الدالة نفسها
  لا تلمس أي مؤقّت. `createMenu` ينفّذها بمجدول **محقون**.
- **الكتابة للانتقال** من محرّك `typeahead`، والعناصر في `Collection`.
- **موضع قائمة السياق** يُخزَّن ويُعاد كما هو؛ المحرّك لا يحسب هندسة.

## الواجهة العامة

| التصدير | الوصف |
| --- | --- |
| `createMenu(options)` | الصيغة السهلة: `send(event)`، `state`، `open`، `levels`، `update(patch)`، `dispose()`. ينفّذ المؤقّتات. |
| `menuReducer(state, event, ctx)` | الدالة النقيّة. |
| `createMenuState(ctx, init?)` | حالة مغلقة؛ العناصر المؤشَّرة ابتداءً من `checked` على العناصر أو من `checkedKeys`. |
| `menuLevels(state, ctx)` | القوائم المفتوحة من الجذر إلى الأعمق، وصفوف كلٍّ منها: `kind`، `disabled`، `hasSubmenu`، `expanded`، `checked`، `active`. |
| `toMenuCollection(items)` | تحويل العناصر إلى `Collection<MenuItemData>`. |
| `submenuKeys(dir)` | أيّ مفتاح يفتح وأيّهما يغلق لاتجاه معيّن (للتوثيق والتلميحات). |
| `MenuScheduler` | `{ setTimeout(cb, ms), clearTimeout(handle) }` — بنيوي: `window` ومؤقّتات Node تطابقه. |
| `EngineInputError` | خطأ له `code` و`message` و`messageAr`، وكلاهما يذكر الحل. |

**العناصر**: نصّ (مفتاح وتسمية) أو
`{ key?, textValue?, kind?, disabled?, checked?, radioGroup?, closeOnSelect?, children? }`.
`kind`: `'item'` (الافتراضي) `| 'checkbox' | 'radio' | 'separator' | 'label'`. العنصر الذي له `children`
مُشغِّل قائمة فرعية. الفواصل تأخذ مفتاحًا مولَّدًا. أزرار الراديو في القائمة نفسها بالاسم نفسه (`radioGroup`)
مجموعة واحدة.

**الحالة** (`MenuState`):

| الحقل | المعنى |
| --- | --- |
| `open` | هل القائمة الجذر مفتوحة |
| `path` | مسار القوائم الفرعية المفتوحة. `[]` = الجذر وحده |
| `activeKey` | العنصر المركَّز عليه، في أي قائمة مفتوحة. `null` = التركيز على سطح القائمة. لا يكون معطّلًا |
| `checked` | عناصر الاختيار والراديو المؤشَّرة. تبقى بعد الإغلاق |
| `typeahead` | مخزن الكتابة للانتقال |
| `timer`، `timerSeq` | مؤقّت التحويم الوحيد الجاري `{ purpose, key, token }`؛ وآخر رمز صدر |
| `anchor` | مُدخل التموضع: `{ kind: 'trigger' }` أو `{ kind: 'point', x, y, pointerType? }`؛ `null` والقائمة مغلقة |

**السياق** — المطلوب `collection` و`dir` و`now`:

| الخيار | الافتراضي | المعنى |
| --- | --- | --- |
| `wrap` | `true` | التفاف الأسهم داخل القائمة (APG) |
| `pageSize` | `10` | PageUp/PageDown |
| `submenuOpenDelayMs` | `100` | مهلة التحويم قبل فتح القائمة الفرعية. صفر = فورًا |
| `submenuCloseDelayMs` | `300` | مهلة إغلاق القائمة الفرعية بعد انتقال المؤشّر إلى عنصر مجاور |
| `escape` | `'one'` | Escape تغلق القائمة المركَّزة فقط (APG) أو الكل (`'all'`) |
| `closeOnSelect` | `true` | التفعيل يغلق الكل؛ و`closeOnSelect` على العنصر يغلب |
| `triggerKeys` | `true` | والقائمة مغلقة: `ArrowDown`/`Enter`/`Space`/`ArrowUp` تفتحها (زر القائمة) |
| `disabledKeys`، `typeaheadTimeoutMs` | — | — |

`createMenu` يضيف: `items`، `dir` (الافتراضي `'rtl'`)، `now` و`scheduler` (اختياريان، انظر «الحدود»)،
`checkedKeys`، `onEffect`.

**الأحداث**: `key`، `text`، `open { focus?, anchor? }`، `contextMenu { x, y, pointerType? }`،
`close { reason? }`، `toggle`، `pointerEnter { key, safe? }`، `pointerLeave`، `press { key }`،
`timer { token }`، `outsidePress`، `blur`، `setChecked { keys }` (مزامنة صامتة)، `sync`.

**التأثيرات**:

| التأثير | متى |
| --- | --- |
| `open { anchor, focus }` | فُتح الجذر |
| `close { scope: 'all', reason, restoreFocus }` | **إغلاق الكل**. الأسباب: `escape` `select` `tab` `outside` `blur` `trigger` `reopen` `programmatic` |
| `close { scope: 'one', key, reason }` | **إغلاق واحدة**: قائمة `key` الفرعية وحدها. الأسباب: `escape` `inline-start` `navigate` `pointer` `programmatic` |
| `openSubmenu { key, via }` | فُتحت قائمة فرعية بـ`'keyboard'` أو `'pointer'` |
| `focus { key, level }` | انقل تركيز DOM إلى العنصر، أو إلى سطح القائمة في `level` إن كان `key` فارغًا |
| `scrollIntoView { key }` | حركة بلوحة المفاتيح |
| `select { key }` | اختير عنصر عادي (يسبق `close` دائمًا) |
| `checkedChange { key, checked }`، `radioChange { group, key }` | — |
| `startTimer { token, ms, purpose }`، `cancelTimer { token }` | مؤقّتات نيّة التحويم |

`restoreFocus` صحيح مع `escape` و`select` و`trigger` و`programmatic`، وخاطئ مع `tab` و`outside` و`blur`
و`reopen` (التركيز ذاهب إلى مكان آخر).

## مخطط الحالة

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Closed
  Closed --> Open: trigger key, toggle, open, contextMenu / open(anchor)
  Open --> Closed: Escape at root, select, Tab, outsidePress, blur, toggle, close / close(all, reason)
  Open --> Open: contextMenu again / close(all, reopen) + open(new anchor)

  state Open {
    [*] --> Root
    Root --> Sub: inline-end arrow, Enter, Space, press on a trigger, open timer fired / openSubmenu
    Sub --> Sub: same, one level deeper (path grows)
    Sub --> Root: inline-start arrow, Escape, vertical move in the parent, close timer fired / close(one)
  }
```

نيّة التحويم (مؤقّت واحد على الأكثر):

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Idle
  Idle --> OpenPending: pointerEnter on a trigger whose submenu is closed / startTimer(open)
  OpenPending --> Idle: timer(token) / openSubmenu, and the sibling submenu closes
  OpenPending --> Idle: pointer moves elsewhere, any key, pointerLeave, close / cancelTimer
  Idle --> ClosePending: pointerEnter on a sibling while a submenu is open / startTimer(close)
  ClosePending --> Idle: timer(token) / close(one, pointer)
  ClosePending --> Idle: pointer enters the open submenu or its trigger, any key / cancelTimer
  OpenPending --> OpenPending: a timer event with a stale token is ignored
```

## لوحة المفاتيح

| المفتاح | RTL | LTR |
| --- | --- | --- |
| `ArrowDown` / `ArrowUp` | التالي / السابق في القائمة المركَّزة، بالتفاف | كذلك |
| `ArrowLeft` | **يفتح** القائمة الفرعية ويركّز أول عناصرها | **يغلق** القائمة الفرعية ويعود إلى مُشغِّلها |
| `ArrowRight` | **يغلق** القائمة الفرعية ويعود إلى مُشغِّلها | **يفتح** القائمة الفرعية |
| `Home` / `End` | الأول / الأخير | كذلك |
| `Enter` | تفعيل: اختيار وإغلاق؛ أو فتح قائمة فرعية؛ أو تبديل ثم إغلاق | كذلك |
| `Space` | مثل Enter، لكن مع عناصر الاختيار والراديو **تبقى القائمة مفتوحة**؛ ومع مخزن كتابة جارٍ تُضاف إليه | كذلك |
| `Escape` | تغلق القائمة المركَّزة وحدها؛ وفي الجذر تغلق الكل | كذلك |
| `Tab` | يغلق الكل ويمرّ (`handled: false`) | كذلك |
| حرف | الكتابة للانتقال داخل القائمة المركَّزة | كذلك |

السهمان الأفقيان حيث لا عمل لهما (بداية السطر في الجذر، نهايته على عنصر بلا قائمة فرعية) يعودان
`handled: false`: هذا هو الخطّاف الذي ينتقل به شريط قوائم (menubar) إلى القائمة المجاورة.

## الخطّافات المتروكة للرابط

- **المثلّث الآمن (safe triangle)**: الهندسة للرابط. حين يحكم أن المؤشّر متّجه إلى القائمة الفرعية المفتوحة
  يرسل `pointerEnter` مع `safe: true` فيُهمَل الحدث (لا تغيير تركيز ولا مؤقّت إغلاق)، أو لا يرسله أصلًا.
  `state.path` و`openSubmenu { via: 'pointer' }` يخبرانه أيّ قائمة يحميها.
- **التموضع**: `open.anchor` يعود كما دخل. النقطة إحداثيات فيزيائية: **x لا ينعكس في RTL**. جهة ظهور القائمة
  الفرعية (نهاية السطر منطقيًّا) قرار الرابط.
- **مفتاح قائمة السياق و Shift+F10 والضغط المطوّل**: الرابط يحوّلها إلى `contextMenu { x, y }`.
- **اللمس**: الرابط لا يرسل `pointerEnter` للمس؛ `press` يفتح القائمة الفرعية فورًا.

## النمط المتّبع وأين نخالفه عمدًا

النمط: **WAI-ARIA APG — Menu and Menubar** (جزء القائمة) و**Menu Button**. المخالفات المقصودة:

1. **العناصر المعطّلة تُتخطّى** في التنقّل والتحويم والكتابة. APG يوصي بإبقائها قابلة للتركيز.
2. **`PageUp`/`PageDown` يتحرّكان بصفحة.** APG لا يعرّفهما؛ تركهما يمرّر الصفحة خلف القائمة.
3. **المسافة تكمل الكتابة للانتقال** إن كان المخزن جاريًا («حفظ باسم»)، وإلا فهي تفعيل.
4. **الفتح بالمؤشّر لا ينقل التركيز إلى داخل القائمة الفرعية**؛ يبقى على المُشغِّل حتى يدخلها المؤشّر أو يُضغط
   سهم نهاية السطر.
5. **لا شريط قوائم** هنا؛ السهمان الأفقيان في الجذر متروكان له (انظر الخطّاف).
6. **`Tab` يغلق الكل** ولا يحبس التركيز.

## نقاط لغوية وتقنية يغفل عنها كثيرون

- **قاعدة المرآة مبرهَنة باختبار**: 500 تسلسل عشوائي تثبت أن RTL بعد تبديل `ArrowLeft` و`ArrowRight` يطابق LTR
  حالةً وتأثيرات (`MNU-45`). `Home`/`End` والسهمان العموديان لا ينعكسان.
- **الكتابة للانتقال بدل مفاتيح الوصول**: القوائم العربية لا تحمل عادةً حروفًا مسطَّرة (mnemonics) كالإنجليزية،
  فالكتابة للانتقال هي الطريق: «ا» تدور على «الأخيرة» و«التفاف النص» و«إظهار الشبكة» (`MNU-19`).
- **الأرقام والتشكيل**: «2024» تطابق «٢٠٢٤»، والحركة المنفردة تُهمَل (`MNU-22`).
- **مفاتيح IME**: `key` مع `composing: true` ليس لنا.
- **نقطة قائمة السياق لا تُعكَس**: الخطأ الشائع قلب x في RTL؛ الإحداثيات فيزيائية.

## الثوابت (Invariants)

- مغلقة ⇒ `path` فارغ، و`activeKey` و`timer` و`anchor` كلها `null`. مفتوحة ⇒ `anchor` ليس `null`.
- `path` سلسلة: كل مفتاح مُشغِّل قائمة فرعية مفعَّل، وأبوه هو المفتاح الذي قبله.
- `activeKey` إمّا `null` وإمّا عنصر مفعَّل، ليس فاصلًا ولا عنوانًا، وقائمته مفتوحة.
- كل مفتاح في `checked` له عنصر في المجموعة الحالية هو عنصر اختيار أو راديو، وراديو واحد على الأكثر لكل
  مجموعة — ويُصلَح ذلك بصمت إن استُبدلت العناصر تحت الحالة (`MNU-56`). المفتاح الذي اختفى عنصره يبقى محفوظًا
  (كما يحفظ `listbox` المختار الغائب) ويعود مؤشَّرًا إن عاد عنصره.
- مؤقّت واحد على الأكثر؛ الرموز تتزايد فقط؛ حدث `timer` برمز قديم لا يغيّر شيئًا.
- التأثيرات تصف التغيّر بالضبط: `open` و`close(all)` مرة عند الانتقال؛ `close(one)` لكل قائمة فرعية غادرت
  المسار؛ `openSubmenu` لكل ما دخله؛ `startTimer` يحمل رمز `state.timer`؛ `cancelTimer` يحمل رمز المؤقّت السابق.
- `select` لا يصدر إلا لعنصر عادي مفعَّل بلا قائمة فرعية.
- لا تعديل على المدخلات؛ والحدث الذي لا يغيّر شيئًا يعيد كائن الحالة نفسه. الساعة تُقرأ مرة على الأكثر في
  الحدث، وللكتابة للانتقال فقط.

## الحدود المعروفة

- **بلا `scheduler`** يطلق `createMenu` مؤقّتات التحويم **فورًا** (لا مهلة تحويم)، لأن الحزمة لا تستدعي
  `setTimeout`. مرّر `scheduler: window` (أو `{ setTimeout, clearTimeout }`) لتعمل المهلتان.
- **بلا `now`** تُستعمل ساعة منطقية: الضغطات النصية المتتالية تكمل المخزن وأي حدث آخر ينهيه؛ مهلة الـ500 مللي
  ثانية لا تعمل من دون ساعة حقيقية. ومفتاح المسافة في هذا الوضع **ينهي المخزن ويفعّل العنصر** (`MNU-47`)؛
  فإكمال «حفظ باسم» بالمسافة يحتاج ساعة حقيقية (`MNU-48`).
- **الكتابة للانتقال مطابقة بادئة فقط** و«ال» التعريف لا تُتخطّى (كما في `listbox`).
- **لوحات المفاتيح الافتراضية** ترسل `key: 'Unidentified'`؛ استعمل حدث `text` للنص المُثبَّت.
- **هندسة المثلّث الآمن والتموضع والتصادم مع حواف الشاشة** ليست هنا.
- **حالة التأشير داخل المحرّك**؛ للتحكّم الخارجي زامِن بـ`setChecked` بعد `checkedChange`/`radioChange`.
- **مؤقّت واحد**: لا إغلاق مؤجَّل لقائمة وفتح مؤجَّل لأخرى في آن واحد؛ الفتح المؤجَّل يستبدل المجاورة حين يُطلَق.
- لا مجموعات ذات عنوان كبنية (العنوان صف `label` مسطّح)، ولا شريط قوائم، ولا خصائص ARIA.
- العنصر الذي له `children` يُعامَل مُشغِّلًا مهما كان `kind` في `Collection` جاهز؛ `toMenuCollection` يرفضه بخطأ.
- النموذج المشتق مُخزَّن بهوية `Collection` وهوية `disabledKeys`.

## الاختبارات

`menu.test.ts` — 46 اختبارًا، `MNU-01` … `MNU-46`: لوحة المفاتيح في RTL و LTR، المسار المتداخل، أسباب إغلاق
الكل وإغلاق واحدة، عناصر الاختيار والراديو، التعطيل، الكتابة للانتقال بالعربية، نيّة التحويم بمجدول محقون،
خطّاف المثلّث الآمن، قائمة السياق، واختباران بالخصائص ببذور ثابتة (600 جلسة × 50 حدثًا للثوابت مقابل وصف ساذج
للعناصر، و500 تسلسل لقاعدة المرآة)، واختبار ميزانية.

`menu.review.test.ts` — 10 اختبارات، `MNU-47` … `MNU-56`، أضافتها المراجعة المستقلة: المسافة مع الساعة المنطقية،
المحارف غير المرئية والأزواج البديلة في الكتابة للانتقال، سبب إغلاق القائمة المجاورة (`navigate` بالمفاتيح و
`pointer` بالنقر)، إحداثيات قائمة السياق الحدّية، 150 مستوى متداخلًا، تكرار الأحداث، حالة التأشير عند استبدال
العناصر، واختبار بالخصائص ببذرة ثابتة عبر `createMenu` بمجدول محقون (500 جلسة × 50 خطوة: مؤقّتات تُطلَق
عشوائيًّا وعناصر تُستبدَل تحت الحالة).

```sh
pnpm exec vitest run packages/headless/src/menu
```
