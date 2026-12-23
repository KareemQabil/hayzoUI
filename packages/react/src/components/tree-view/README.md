# عرض شجري: TreeView

```tsx
import { TreeView } from '@hayzo/react/components/tree-view'

<TreeView label="الملفات" items={[{ key: 'docs', label: 'المستندات', children: ['الفواتير', 'العقود'] }, 'الصور']} />
```

شجرة مغلقة باختيار مفرد وتنقّل كامل بلوحة المفاتيح. يشغّل الاختبار `TV-01` هذا المقطع.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّب مرة واحدة بنص برمجي في Chromium وروجعت لقطات بالعربية والإنجليزية، فاتحًا وداكنًا، وفي وضع الألوان المفروضة. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس.

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `items` | مطلوبة | نص، أو `{ key, label, textValue, icon, disabled, children, hasChildren }`. المفاتيح فريدة في الشجرة كلها |
| `selectionMode` | `single` | أو `multiple` أو `none`. مع `none` يفتح النقرُ الفرعَ |
| `value`، `defaultValue`، `onValueChange` | لا شيء | نص أو `null`، ومع `multiple` مصفوفة |
| `expanded`، `defaultExpanded`، `onExpandedChange` | مغلقة | |
| `onAction(key)` | — | `Enter` أو نقر مزدوج |
| `loadChildren(key)` | — | لفرع فيه `hasChildren: true` |
| `hideLabel`، `description`، `labels` | — | |

`ref` وخصائص `aria-*` تصل إلى الشجرة، والبقية إلى الجذر.

## جلب الأبناء عند الفتح

```tsx
<TreeView label="الفروع" items={[{ key: 'cairo', label: 'القاهرة', hasChildren: true }]} loadChildren={(key) => api.branches(key)} />
```

يُطلب كل فرع مرة واحدة، ولو بدأ مفتوحًا بـ`defaultExpanded` أو `expanded`. وإن فشل الطلب انغلق الفرع وظهر السبب، وفتحه مرة أخرى يعيد المحاولة.

## لوحة المفاتيح

| المفتاح | RTL | LTR |
| --- | --- | --- |
| `ArrowLeft` | يفتح الفرع ثم يدخله | يغلقه ثم يعود إلى الأب |
| `ArrowRight` | يغلقه ثم يعود إلى الأب | يفتح الفرع ثم يدخله |
| `ArrowDown` / `ArrowUp`، و`Home` / `End` | بين الظاهر | كذلك |
| `Space` / `Enter` | يختار / ينفّذ | كذلك |
| `Shift` مع سهم، و`Ctrl+A` | في الاختيار المتعدد | كذلك |
| `*` | يفتح الفروع المجاورة | كذلك |
| حرف | ينتقل إلى العنصر، بلا اعتبار للهمزة والتشكيل، ومفتاح «لا» يعمل | كذلك |

## مع مكتبة أخرى

```tsx
const tree = useTreeView({ items })
<ul {...tree.getTreeProps()} aria-label="الملفات">
  {tree.rows.map((row) => <li key={row.key} {...tree.getItemProps(row.key)}>{row.textValue}</li>)}
</ul>
```

الصفوف قائمة مسطّحة بالظاهر فقط. وعلى سهم الفتح ضع `getToggleProps(key)`.

## الحدود المعروفة

- كل الصفوف الظاهرة في الصفحة: لا تمرير افتراضيًا للأشجار الكبيرة.
- اختيار الأب لا يختار أبناءه.
- لا سحب وإفلات، ولا إعادة تسمية، ولا حقل بحث.
- إن حُذف العنصر المركَّز من البيانات عاد التركيز إلى الصفحة.

ملفات الأسلوب: `packages/styles/src/components/tree-view/`.
