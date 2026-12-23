# أكورديون: Accordion

```tsx
import { Accordion } from '@hayzo/react/components/accordion'

<Accordion items={[{ value: 'shipping', label: 'الشحن', content: 'يصل خلال يومين.' }, { value: 'returns', label: 'الإرجاع', content: 'خلال ١٤ يومًا.' }]} />
```

قسم واحد مفتوح في كل مرة، ويمكن إغلاقه. يشغّل الاختبار `AC-01` هذا المقطع.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّب مرة واحدة بنص برمجي في Chromium وروجعت لقطات بالعربية والإنجليزية، فاتحًا وداكنًا، وفي وضع الألوان المفروضة. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس.

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `items` | مطلوبة | `{ value, label, content, description, extra, disabled }`. و`extra` خارج زر العنوان، فيجوز أن يحمل أزرارًا |
| `multiple` | `false` | معها تصير القيمة قائمة |
| `value`، `defaultValue`، `onValueChange` | — | نص أو `null`، ومع `multiple` مصفوفة بترتيب الفتح |
| `collapsible` | `true` | مع `false` يبقى قسم مفتوحًا دائمًا بعد فتح أول قسم |
| `headingLevel` | `3` | مستوى العناوين في الصفحة |
| `variant` | `outline` | أو `plain` بلا إطار |

## لوحة المفاتيح

`Enter` و`Space` يفتحان ويغلقان. و`ArrowDown` و`ArrowUp` و`Home` و`End` بين العناوين، ولا ينعكس شيء منها مع الاتجاه.

## مع مكتبة أخرى

```tsx
const { getTriggerProps, getPanelProps } = useAccordion({ items: ['shipping', 'returns'] })
<button {...getTriggerProps('shipping')}>الشحن</button>
<div {...getPanelProps('shipping')}>…</div>
```

## الحدود المعروفة

- البحث داخل الصفحة في المتصفح لا يصل إلى الأقسام المغلقة.
- لا حركة عند الفتح، والمحتوى المغلق يبقى مركّبًا في الصفحة.
- فوق ستة أقسام لا تصير الألواح معالم (`region`)، حتى لا تغرق معالم الصفحة.

ملفات الأسلوب: `packages/styles/src/components/accordion/`.
