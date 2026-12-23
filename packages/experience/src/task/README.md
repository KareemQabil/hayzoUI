<div dir="rtl" lang="ar">

# @hayzo/experience/task

```ts
import { defineTask } from '@hayzo/experience/task'

const task = defineTask({
  id: 'notes.write',
  version: '1.0.0',
  intent: { goal: 'notes.goal', success: 'notes.saved', completedBy: 'save' },
  information: [{ id: 'note', kind: 'input', dataType: 'text', importance: 'primary', volatility: 'session', label: 'notes.note' }],
  actions: [{ id: 'save', label: 'notes.save', importance: 'primary', frequency: 'every-time', risk: 'safe' }],
  states: [{ id: 'writing', kind: 'ready', label: 'notes.writing' }],
  initial: 'writing',
})
```

هذه أصغر مهمة صالحة: معلومة واحدة وإجراء واحد وحالة واحدة. الاختبار `EXP-84` يشغّل هذا المقطع كما هو.

**مستوى الدليل: اختبارات وحدات فقط.**

## الغرض

وصف المهمة بيانات خالصة تجمع ثلاث طبقات: القصد، وبنية المعلومات، وعقد التفاعل. لا تذكر منطقة ولا مقاسًا ولا
لونًا ولا مكوّنًا.

| الجزء | ما يُكتب فيه |
|---|---|
| `intent` | `goal` و`success` رمزا رسالتين، و`completedBy` الإجراء الذي يُتم المهمة، ويجب أن يكون الإجراء الأساسي. |
| `information` | لكل معلومة: `id`، و`kind` (`value` أو `collection` أو `status` أو `input` أو `summary`)، و`dataType`، و`importance` (`critical` أو `primary` أو `secondary` أو `tertiary`)، و`volatility` (`static` أو `session` أو `live`)، و`label` رمز رسالة. واختياريًّا: `group`، `dependsOn`، `summarises`، `feeds`، `cardinality`، `fields`، `capture`. وترتيب القائمة هو ترتيب القراءة. |
| `actions` | لكل إجراء: `importance` (`primary` أو `secondary` أو `tertiary`)، و`frequency` (`every-time` أو `often` أو `rare`)، و`risk` (`safe` أو `reversible` أو `destructive`)، و`needs`، و`shortcut` (غرض الاختصار لا المفتاح)، و`confirmation` (`none` أو `inline` أو `explicit`). |
| `states` و`transitions` | حالات من الأنواع `ready` و`empty` و`loading` و`error` و`offline` و`partial`، وما يتعطل أو يتقادم في كل منها، والانتقالات بينها بإجراء أو بحدث. |
| `constraints` | قيود المهمة نفسها: `always-visible`، `action-reach`، `together`، `before`، `not-adjacent`، `min-emphasis`، `action-availability`. |

## الواجهة العامة

- `defineTask(input)`: يتحقق من الوصف ويعيد نسخة مطبَّعة مجمَّدة (`TaskSpec`): كل قائمة اختيارية حاضرة، وكل قيمة
  فارغة `null`. لا يغيّر كائن المؤلف ولا يجمّده. وإن وُجدت أخطاء رمى `ExperienceError` واحدًا يحملها كلها في `issues`.
- `validateTask(input)`: يعيد قائمة الملاحظات بلا رمي، حتى لو كان المدخل ليس كائنًا أصلًا.
- `analyseTask(task)`: يستنتج دور كل معلومة (`facet`) والإجراء الأساسي. وجدول القرار، وأول مطابقة تفوز:
  1. النوع `status` ← `status`
  2. حقل إدخال تعتمد عليه مجموعة ← `filter`
  3. مجموعة تغذّي مجموعة أخرى (`feeds`) ← `source`
  4. مجموعة يغذّيها مصدر ← `working-set`
  5. مجموعة يعتمد عليها عنصر آخر ← `selector`
  6. النوع `summary` ← `outcome`
  7. أي مجموعة أو حقل إدخال آخر ← `subject`
  8. ما عدا ذلك ← `detail`

  ثم قاعدة المجموعة: القيم والملخَّصات وحقول الإدخال في مجموعة واحدة تأخذ دور قائدها، وهو أهم ناتج فيها.
- `isDefinedTask(value)`، والمفردات المغلقة (`INFORMATION_KINDS`، `DATA_TYPES`، `IMPORTANCES`، `VOLATILITIES`،
  `FREQUENCIES`، `RISKS`، `CONFIRMATIONS`، `SHORTCUT_INTENTS`، `STATE_KINDS`، `FACETS`) و`DATA_TYPE_TRAITS`.

كل ملاحظة لها `code` و`path` و`message` و`fix` و`ar`. الرموز: `task.shape`، `task.unknown-field`، `task.empty`، `task.id`،
`task.version`، `task.label`، `task.value`، `task.duplicate-id`، `task.unknown-reference`، `task.self-reference`،
`task.dependency-cycle`، `task.summary-sources`، `task.collection-only`، `task.input-only`، `task.cardinality`،
`task.primary-action`، `task.intent-action`، `task.destructive-unconfirmed`، `task.shortcut-duplicate`،
`task.initial-state`، `task.unreachable-state`، `task.constraint`.

## الثوابت

- إجراء أساسي واحد بالضبط، و`intent.completedBy` يشير إليه.
- التسميات رموز رسائل لا نصوص معروضة؛ نص عربي أو إنجليزي في `label` خطأ (`task.label`).
- الإجراء المُتلِف لا يكون بلا تأكيد.
- المعرِّفات فريدة، والمعلومات والإجراءات تتشاركان فضاء أسماء واحدًا، ولا يتكرر غرض اختصار.
- علاقة `dependsOn` بلا حلقات، وكل حالة يمكن الوصول إليها من الحالة الأولى.
- `defineTask` لا يغيّر مدخله، وتطبيقه مرتين كتطبيقه مرة.
- حقل غير معروف خطأ (`task.unknown-field`) أينما كان: فالحقل الاختياري المكتوب خطأً (`dependOn` بدل
  `dependsOn`) لا يُعامل كأنه لم يُكتب. والقيود تُنسخ بحقول نوعها فقط، و`while` يصير صريحًا (`EXP-97`).
- الرسالة تُظهر ما لا يُرى: المحارف عديمة العرض ومحارف تغيير الاتجاه تُكتب `\uXXXX`، والقيمة الطويلة تُقصّ
  ويُذكر طولها. والأرقام العربية والفارسية والحركات والتطويل في معرِّف أو إصدار أو رمز تُرفض ولا تُطبَّع (`EXP-98`، `EXP-99`).
- `validateTask` لا يستعمل الاستدعاء الذاتي في تتبّع `dependsOn`، فسلسلة من 20 ألف عنصر لا ترمي خطأً (`EXP-95`).

## حدود معروفة

- لا توصف مهمة بلا إجراء أساسي (شاشة للقراءة فقط).
- آلة الحالات مسطحة: لا حالات متوازية ولا متداخلة.
- `dataType` يصف شكل القيمة القانوني ولا يتحقق من أي قيمة؛ هذه الوحدة لا ترى بيانات.
- `needs` و`capture` و`staleInformation` و`transitions` تُوصف ويُتحقق من مراجعها، ولا تقرؤها قاعدة تركيب أو
  فحص بعد.
- الصياغة العربية لرسائل الأخطاء لم يراجعها مدقق لغوي بعد.

</div>
