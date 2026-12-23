# خطوات: Stepper

```tsx
import { Stepper } from '@hayzo/react/components/stepper'

<Stepper label="إتمام الطلب" steps={['العنوان', 'الدفع', 'المراجعة']} />
```

قائمة مرتبة، الخطوة الأولى هي الحالية، والأرقام بأرقام العرض. يشغّل الاختبار `STP2-01` هذا السطر.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّب مرة واحدة بنص برمجي في Chromium وروجعت لقطات بالعربية والإنجليزية، فاتحًا وداكنًا، وفي وضع الألوان المفروضة. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس.

## معالج كامل

أعطِ الخطوات محتوى فتظهر أزرار «السابق» و«التالي» و«إنهاء»:

```tsx
<Stepper
  label="إتمام الطلب"
  onComplete={submit}
  canAdvance={({ from }) => (from === 'address' && !address ? { allowed: false, reason: 'اكتب العنوان أولًا.' } : true)}
  steps={[{ key: 'address', label: 'العنوان', content: <AddressForm /> }, { key: 'pay', label: 'الدفع', content: <Payment /> }]}
/>
```

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `steps` | مطلوبة | نص، أو `{ key, label, description, content, optional, disabled }` |
| `value`، `defaultValue`، `onValueChange(key, { from })` | أول خطوة | البدء من خطوة لاحقة يعدّ ما قبلها مجتازًا. وبعد الإنهاء، تغيير `value` إلى خطوة أخرى يفتح المعالج من جديد |
| `linear` | `true` | مع `false` تُفتح أي خطوة في أي وقت |
| `validity` | — | `{ address: 'invalid' }` تعلّم الخطوة وتمنع التقدّم منها |
| `canAdvance`، `onBlocked`، `onComplete` | — | الحارس متزامن. و`reason` النصي يُعرض كما هو |
| `readOnly` | `false` | عرض التقدّم فقط |
| `orientation`، `showActions`، `labels` | — | الأفقي يصير عموديًا وحده إن ضاق المكان |

## ما تتولاه عنك

- **الانتقال الممنوع يقول السبب** في تنبيه، ويختفي السبب متى صُحّحت الخطوة.
- **التركيز ينتقل إلى محتوى الخطوة الجديدة** بعد «التالي» و«السابق»، فيُقرأ عنوانها.
- الحالة مكتوبة بالكلمات لقارئ الشاشة، لا باللون والعلامة فقط.
- سهم «التالي» يشير إلى نهاية السطر: اليسار في العربية.

## مع مكتبة أخرى

```tsx
const wizard = useStepper({ steps: ['address', 'pay'] })
<button {...wizard.getStepProps('pay')}>الدفع</button>
<button {...wizard.getNextProps()}>التالي</button>
<p>{wizard.progressText}</p> // «الخطوة ١ من ٢»
```

## الحدود المعروفة

- محتوى الخطوة الحالية وحده مركّب: احفظ ما يُكتب في حالتك أنت.
- لا تفرّع بين الخطوات، ولا حفظ للتقدّم بين الزيارات.

ملفات الأسلوب: `packages/styles/src/components/stepper/`.
