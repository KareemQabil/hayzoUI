<div dir="rtl" lang="ar">

# زر الأيقونة

زر لا يظهر منه إلا أيقونة، وله اسم مسموع دائمًا.

```tsx
import { IconButton } from '@hayzo/react/components/icon-button'

<IconButton icon="trash" label="حذف الفاتورة" onPress={remove} />
```

`label` مطلوبة لأنها اسم الزر الوحيد. إن أعادت `remove` وعدًا (promise) انشغل الزر حتى ينتهي، ولا ينفّذ النقر المزدوج مرتين. يشغّل
الاختبار `IBT-01` هذا السطر.

> **مستوى الدليل: اختبارات وحدة في jsdom.** روجعت لقطات في Chromium في الوضعين الفاتح والداكن وفي الألوان الإجبارية. لا تجربة بقارئ
> شاشة ولا على جهاز لمس.

## الخصائص

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `icon` | مطلوبة | اسم من المجموعة، أو عنصر `<Icon>` أو `<svg>` من عندك |
| `label` | مطلوبة | ما يفعله الزر، لا وصف الصورة |
| `tooltip` | `false` | `true` يعرض التسمية ولا يكررها على قارئ الشاشة. ونص آخر يُعرض ويُقرأ وصفًا |
| `variant` | `ghost` | `outline` و`solid` |
| `tone` | `neutral` | `accent` و`danger` |
| `size` | `md` | مربع دائمًا، ولا ينزل عن مساحة اللمس الدنيا في السياق |
| `onPress`، `loading`، `disabled` | — | كما في `Button` |
| `labels` | عربي وإنجليزي | `loading` |

`ref` وبقية الخصائص تصل إلى `<button>`.

```tsx
<IconButton icon="print" label="طباعة" tooltip="على الطابعة الحرارية" />
<IconButton icon="chevron-end" label="الصفحة التالية" variant="outline" />
```

## حدود معروفة

- التلميح لا يظهر باللمس. إن لم تكن الصورة مفهومة وحدها فاستعمل `Button` ومعه كلمة.
- لا نسخة `soft`، ولا شكل خاص لحالة `aria-pressed`: تمرّ إلى الزر كما هي.

</div>
