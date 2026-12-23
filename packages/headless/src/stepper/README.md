<div dir="rtl" lang="ar">

# الخطوات — `@hayzo/headless/stepper` (STP)

```ts
import { createStepper, describeStepper } from '@hayzo/headless/stepper'

const stepper = createStepper(['details', 'address', 'payment'])
const { state } = stepper.next(stepper.initial)

state.current                          // 'address'
const view = stepper.view(state)
view.position                          // 2
view.count                             // 3
describeStepper(view)                  // 'الخطوة ٢ من ٣'
```

قائمة مفاتيح تكفي لمعالج خطّي. الاختبار `STP-01` يشغّل هذا المقطع.

## الغرض

حالة المعالج متعدد الخطوات: أي خطوة هي الحالية، وأيها زِيرت، وأيها صالحة، وهل يجوز الانتقال. مخفِّض نقي لا يرسم
شيئًا.

الانتقال الممنوع لا يغيّر شيئًا، **ويقول السبب**: أثر `blocked` فيه رمز والخطوة المسؤولة، لتنقل طبقة الربط
التركيز إلى الخطأ ولا تخمّن.

## مستوى الدليل: اختبارات وحدات فقط

32 اختبارًا (`STP-01` … `STP-32`) تعمل في Node؛ `STP-25` وما بعده أضافتها مراجعة مستقلة في `stepper.review.test.ts`. لا متصفح ولا قارئ شاشة. APG لا يعرّف نمطًا للخطوات؛ العقد في
سجل النمط `stepper` في مجموعة البحث (حالته needs-review): قائمة مرتبة مع `aria-current="step"`، بلا مفاتيح أسهم.

## الواجهة العامة

```ts
createStepper(
  steps: readonly (string | { key: string; optional?: boolean; disabled?: boolean })[],
  config?: { linear?: boolean; canAdvance?: (move: { from; to: string | null; state }) => boolean | { allowed; reason? } },
): Stepper

interface Stepper {
  options; initial: StepperState
  reduce(state, action): { state; effects }
  next(state); prev(state); goTo(state, key); complete(state)     // → { state; effects }
  setValidity(state, key, validity: 'unknown' | 'valid' | 'invalid'): StepperState
  view(state): StepperView
}

interface StepperState { current: string | null; status: Record<string, { visited; validity }>; completed: boolean }

stepperReducer(state, action, options) · initialStepper(options) · stepperView(state, options)
describeStepper(view, { language?, numerals? }) · describeStepperBlock(code, language?)
stepChevron(move: 'prev' | 'next', dir): 'left' | 'right'
```

الأفعال: `next` `prev` `goTo` `setValidity` `complete` `reset` `sync`.

الآثار: `change { from, to }` و`blocked { code, step, reason? }` و`complete`.

## القواعد

### الوضع الخطّي (الافتراضي)

- `next` يُمنع إذا كانت الخطوة الحالية `invalid`. أما `unknown` فلا يمنع: معالج لم يضبط أحدٌ صلاحية خطواته يعمل
  بلا إعداد (`STP-05`).
- الرجوع مسموح دائمًا.
- القفز إلى الأمام يحتاج أن تكون كل خطوة قبل الهدف «مجتازة»: زِيرت وليست `invalid`، أو اختيارية وليست `invalid`.
- الخطوة المعطَّلة يتخطاها `next` و`prev`، ولا تُفتح.

### الوضع غير الخطّي (`linear: false`)

أي خطوة متاحة تُفتح في أي وقت، ولو تُركت خلفها خطوة غير صالحة. وتظهر تلك بحالة `error`.

### الإنهاء (`complete`) في الوضعين

يحتاج أن تكون كل خطوة إلزامية قد زِيرت، وألا تكون أي خطوة `invalid`. بعد الإنهاء تصير الحالة نهائية: الأفعال لا
تفعل شيئًا حتى `reset`.

### الحارس `canAdvance`

يُسأل قبل كل انتقال إلى الأمام (`next`، وقفزة أمامية بـ`goTo`، و`complete` وفيه `to: null`)، في الوضعين. لا
يُسأل عند الرجوع، ولا حين تمنع الصلاحيةُ الانتقال أصلًا. يجب أن يكون متزامنًا وبلا آثار جانبية. وللتحقق غير
المتزامن: اضبط صلاحية الخطوة حين يصل الجواب ثم أرسل الانتقال.

### رموز المنع

| الرمز | المعنى | `step` |
|---|---|---|
| `STEP_INVALID` | خطّي: الخطوة المغادَرة (أو خطوة في الطريق) غير صالحة | الخطوة غير الصالحة |
| `STEP_UNREACHABLE` | خطّي: خطوة إلزامية قبل الهدف لم تُجتَز | أول خطوة لم تُجتَز |
| `STEP_DISABLED` | الخطوة معطَّلة | الهدف |
| `UNKNOWN_STEP` | لا خطوة بهذا المفتاح | المفتاح المطلوب |
| `INCOMPLETE` | الإنهاء: خطوة إلزامية لم تُزَر، أو خطوة غير صالحة | أول خطوة ناقصة |
| `GUARD_REJECTED` | الحارس رفض. و`reason` هو ما أعاده | الخطوة الحالية |

`describeStepperBlock(code)` يعطي جملة محايدة بالعربية أو الإنجليزية لكل رمز. والمنتج يعرض عادةً نصًّا أدق.

## العرض

`stepper.view(state)` يعطي لكل خطوة:

- `state`: ‏`current` أو `complete` أو `error` أو `upcoming`. و`error` يغلب `complete`. والخطوة الحالية تبقى
  `current` ولو كانت غير صالحة (انظر `validity`).
- `current` (أي `aria-current="step"`)، و`position` (الرقم المطبوع في علامة الخطوة)، و`visited` و`validity`
  و`optional` و`disabled`.
- `reachable`: فتح هذه الخطوة الآن لن يُمنع (بلا سؤال الحارس). يصلح لتعطيل رأس الخطوة أو تفعيله.

ومعها `position` و`count` (رقما «الخطوة ٢ من ٤») و`isFirst` و`isLast` و`canPrev` و`canNext` و`completed`.
`canNext` يعني أن بعدها خطوة متاحة، ولا يقول شيئًا عن الصلاحية: `next` الممنوع يشرح نفسه.

## التالي والسابق منطقيان

في الواجهة العربية الخطوة الأولى على اليمين، وزر «التالي» عند نهاية السطر (اليسار) وسهمه يشير إلى اليسار:

```ts
stepChevron('next', 'rtl')   // 'left'
stepChevron('prev', 'rtl')   // 'right'
```

و`describeStepper` يكتب الأرقام بأرقام العرض: «الخطوة ٢ من ٣» افتراضيًا، و«الخطوة 2 من 3» مع
`numerals: 'latn'`.

## ثوابت السلوك

- خطوة حالية واحدة على الأكثر. وهي متاحة دائمًا، أو `null` إن لم توجد خطوة متاحة.
- الفعل الممنوع والفعل الذي لا يغيّر شيئًا يعيدان كائن الحالة نفسه.
- الصلاحية قد تصل قبل الزيارة (`setValidity` على خطوة لم تُزَر).
- `sync` بعد تغيّر قائمة الخطوات: ينسى حالة المحذوف، ويغادر الخطوة المحذوفة أو المعطَّلة إلى آخر خطوة مزورة.
- المعالج الخطّي يطابق نموذجًا بسيطًا من فهرس ومصفوفتين على 1500 فعل عشوائي ببذرة ثابتة (`STP-24`).
- مفاتيح الخطوات نصوص معتمة لا تُطبَّع: `constructor` و`toString` و`__proto__` خطوات كغيرها، و«خطوة١»
  غير «خطوة1» (`STP-25` … `STP-27`).
- `position` و`count` في العرض يعدّان **كل** الخطوات، ومنها المعطَّلة.

## حدود معروفة

- لا خطوات متفرعة ولا شروط بين الخطوات. قائمة واحدة مرتبة، و`disabled` يتغير من الخارج ثم يُرسل `sync`.
- لا تحقق غير متزامن داخل المحرك.
- لا مفاتيح أسهم: رؤوس الخطوات أزرار عادية في ترتيب Tab، كما في سجل النمط.
- لا حفظ للتقدم بين الجلسات.
- الصياغة بالعربية والإنجليزية فقط، وبلا أسماء للخطوات.
- مفتاح خطوة مكرر أو فارغ يرمي `StepperUsageError` وفيه `code` و`fix`. وكذلك حارس `canAdvance` الذي يعيد غير
  `true` أو `false` أو `{ allowed: boolean }` (مثل دالة نسيت `return`): الرمز `INVALID_GUARD_RESULT` (`STP-28`).
  وإن رمى الحارس نفسه خطأً مرّ الخطأ كما هو.

</div>
