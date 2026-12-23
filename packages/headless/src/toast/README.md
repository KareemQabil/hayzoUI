<div dir="rtl" lang="ar">

# الإشعارات العابرة — `@hayzo/headless/toast` (TST)

```ts
import { createToaster } from '@hayzo/headless/toast'

const toaster = createToaster({ now: Date.now, setTimeout, clearTimeout })
toaster.add({ payload: 'تم الحفظ' })
```

يظهر الإشعار، ويختفي بعد مدته الافتراضية (خمس ثوانٍ لنبرة `info`). الاختبار `TST-01` يشغّل هذا المقطع بساعة
وهمية، و`TST-02` يشغّله بدوال المؤقت الحقيقية.

**لماذا تُعطى الساعة والمؤقت؟** هذه الحزمة نقية: لا تستدعي `setTimeout` ولا `Date.now()` بنفسها، حتى تعمل في
أي بيئة وتُختبر بساعة وهمية. طبقة React تعطيهما عنك، فلا يكتب مستخدم المكوّن هذا السطر.

## الغرض

طابور الإشعارات العابرة: الأولويات، وحدّ الظاهر منها، والمدة بحسب النبرة، والإيقاف المؤقت والاستئناف بالوقت
المتبقي، ودمج المكرر، وإشعارات الوعود (تحميل ثم نجاح أو خطأ)، وقرار السحب للإغلاق. لا يرسم شيئًا.

## مستوى الدليل: اختبارات وحدات فقط

38 اختبارًا (`TST-01` … `TST-38`) تعمل في Node بساعة وهمية؛ `TST-29` وما بعده أضافتها مراجعة مستقلة في `toast.review.test.ts`. لا متصفح، ولا قارئ شاشة، ولا إيماءات لمس حقيقية.
المدد الافتراضية اختيار تصميمي في هذه الوحدة لا حقيقة مبحوثة. واتجاه السحب مأخوذ من سجل النمط `toast` في
مجموعة البحث (حالته needs-review).

## القواعد

| القاعدة | التفصيل |
|---|---|
| حدّ الظاهر | `maxVisible` (الافتراضي 3). الباقي ينتظر. |
| الأولوية | حين يفرغ مكان يخرج من الطابور الأعلى `priority`، ثم الأقدم. **الإشعار الظاهر لا يُزاح أبدًا**. |
| المدة | `info` ‏5000، `success` ‏4000، `warning` ‏8000 مللي ثانية. تتغير لكل نبرة بـ`durations` أو لكل إشعار بـ`durationMs`. |
| الخطر | **نبرة `danger` لا تختفي وحدها أبدًا**، ولو أُعطيت مدة. رسالة الخطأ تبقى حتى يغلقها صاحبها. |
| الانتظار | الإشعار المنتظر لا يخسر وقتًا: ساعته تبدأ حين يظهر. |
| الإيقاف | الأسباب مستقلة: `hover` و`focus` و`window-blur`. الساعة تعمل حين تزول كلها فقط، وتُكمل **الوقت المتبقي بالضبط**. |
| المكرر | إضافة إشعار بـ`key` موجود تحدّث الإشعار القائم، وتزيد `count`، وتعيد مدته من أولها. |
| الوعود | `loading: true` لا مدة له. النجاح يصير `success` بمدته، والفشل يصير `danger` فيبقى. |

## الواجهة العامة

```ts
createToaster<T>(host: ToastHost, config?: ToastConfig): Toaster<T>

interface ToastHost { now(): number; setTimeout(cb, ms): unknown; clearTimeout(handle): void }
interface ToastConfig { maxVisible?: number; durations?: Partial<Record<ToastTone, number | null>> }

interface Toaster<T> {
  add(toast: { payload: T; id?; tone?; key?; priority?; durationMs?; loading? }): string   // returns the id
  update(id, patch): void
  dismiss(id, reason?): void
  dismissAll(): void
  pause(reason: 'hover' | 'focus' | 'window-blur'): void
  resume(reason): void
  promise(promise, { loading, success, error }, options?): string
  getState(): ToastState<T>
  subscribe(listener: (state, effects) => void): () => void
  destroy(): void
}
```

`payload` هو ما ترسمه طبقة الربط: نص، أو كائن فيه عنوان وزر.

المخفِّض النقي لمن يدير الحالة بنفسه. كل فعل يحمل `now`:

```ts
toastReducer(state, action, config?): { state; effects }
visibleToasts(state)      // oldest first
queuedToasts(state)       // in the order they will appear
toastRemaining(state, id, now): number | null
EMPTY_TOASTS, DEFAULT_TOAST_DURATIONS, DEFAULT_MAX_VISIBLE_TOASTS
```

الأفعال: `add` `update` `settle` `dismiss` `dismissAll` `expire` `tick` `pause` `resume`.

| الأثر | المطلوب من المضيف |
|---|---|
| `schedule { id, delayMs }` | شغّل مؤقت هذا الإشعار (ويحل محل مؤقته السابق)، وعند انقضائه أرسل `expire` |
| `cancel { id }` | ألغِ مؤقته |
| `shown { id }` | صار ظاهرًا: أعلنه |
| `dismissed { id, reason, toast }` | أُغلق. السبب: `timeout` أو `user` أو `swipe` أو `programmatic` |
| `deduped { id, requestedId }` | الإضافة حدّثت إشعارًا قائمًا |

كل إشعار يحمل `politeness`: ‏`assertive` لنبرة `danger` (أي `role="alert"`)، و`polite` لغيرها (`role="status"`).

## السحب للإغلاق: الاتجاه منطقي

```ts
toastSwipe({ deltaX: -180, width: 320 }, { dir: 'rtl' })
// { distance: 180, translateX: -180, progress: 1, dismiss: true }
```

الاتجاه الافتراضي نحو **نهاية السطر**: يسارًا في الواجهة العربية ويمينًا في الإنجليزية. الحركة في الاتجاه
المعاكس لا تحرّك الإشعار (`distance: 0`). يُغلق عند تجاوز نصف العرض (`threshold`)، أو عند سحبة سريعة في الاتجاه
نفسه (`velocityThreshold`، الافتراضي 0.5 بكسل لكل مللي ثانية). وطبقة الربط هي التي تقيس حركة المؤشر وتطبق
`translateX`.

## ثوابت السلوك

- لا يظهر أكثر من `maxVisible` في أي لحظة.
- المؤقت الذي ينطلق قبل أوانه لا يغلق الإشعار: المخفِّض يطلب انتظار الباقي (`TST-11`).
- إضافة `id` موجود لا تغيّر شيئًا. تسوية وعدٍ أُغلق إشعاره لا تفعل شيئًا.
- `update` بلا تغيير النبرة يحتفظ بالمدة المعطاة، ومع تغييرها يأخذ مدة النبرة الجديدة.
- المتجر مطابق لنموذج بسيط يتقدم في الزمن خطوة خطوة، على 600 خطوة عشوائية ببذرة ثابتة (`TST-28`).
- الأولوية التي ليست عددًا منتهيًا (`NaN`، ما لا نهاية، نص) تُهمل: 0 عند الإضافة، والقيمة السابقة عند الدمج
  و`update` (`TST-29`).
- `destroy` يلغي كل المؤقتات **ويُسقط كل الإشعارات**: وعدٌ يُسوّى بعدها لا يجد إشعارًا ولا يبدأ مؤقتًا. والمتجر
  يبقى صالحًا للاستعمال بعدها (`TST-33`، `TST-34`).
- السحب في الواجهة العربية صورة مرآة تامة للسحب في الإنجليزية (`TST-35`، 800 سحبة ببذرة ثابتة).

## حدود معروفة

- لا إزاحة: إشعار خطر عاجل ينتظر دوره إذا امتلأت الأماكن. ارفع `maxVisible` أو أغلق غيره إن لزم.
- الإيقاف يشمل كل الإشعارات معًا، لا إشعارًا بعينه.
- في `promise`: إن رمت دالة `success` أو `error` نفسها خطأً بقي الإشعار في حالة التحميل. المحرك لا يلتقط أخطاء
  دوال الرسائل.
- لا مفتاح اختصار للانتقال إلى منطقة الإشعارات (F8 في Radix و F6 في Base UI): ذلك من عمل طبقة الربط.
- السحب أفقي فقط. لا سحب عمودي، ولا حركة ارتداد.
- لا حدّ أدنى للوقت بعد الاستئناف: إشعار بقي له 50 مللي ثانية يختفي بعد 50 مللي ثانية من زوال آخر سبب.
- زرّ داخل إشعار يحتاج طريقًا بديلًا في الواجهة، لأن الإشعار قد ينقضي. هذا واجب المنتج، ولا يفرضه المحرك.

</div>
