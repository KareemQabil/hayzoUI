# القوائم: DropdownMenu و ContextMenu

قائمة إجراءات تُفتح من زر، أو من منطقة بالنقر الأيمن أو الضغط المطوّل أو لوحة المفاتيح.

```tsx
import { DropdownMenu } from '@hayzo/react/components/menu'

<DropdownMenu label="إجراءات الفاتورة" items={['تعديل', 'حذف']} onSelect={(key) => run(key)} />
```

هذا يكفي: زر يحمل النص، وقائمة لها الاسم نفسه، وتنقّل كامل بلوحة المفاتيح، واتجاه مأخوذ من النطاق. يشغّل الاختبار `MN-01` هذا
السطر.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّبت لوحة المفاتيح والتحويم والتركيز مرة واحدة بنص برمجي في Chromium، وروجعت لقطات
> بالعربية والإنجليزية في الوضعين الفاتح والداكن. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس حقيقي.

## العناصر

```tsx
<DropdownMenu
  label="إجراءات"
  onSelect={run}
  items={[
    { key: 'edit', label: 'تعديل', icon: <Pen />, shortcut: 'Ctrl+E' },
    { key: 'export', label: 'تصدير', items: ['PDF', 'Excel'] },
    { type: 'separator' },
    { type: 'checkbox', label: 'إظهار الضريبة', checked, onCheckedChange: setChecked },
    { type: 'radio-group', label: 'الترتيب', value: sort, onValueChange: setSort, items: [{ value: 'new', label: 'الأحدث' }] },
    { type: 'group', label: 'خطر', items: [{ key: 'delete', label: 'حذف', tone: 'danger', onSelect: askFirst }] },
  ]}
/>
```

| النوع | الحقول |
| --- | --- |
| نص | التسمية هي المفتاح |
| عنصر (`type` اختياري) | `key` (الافتراضي التسمية)، `label`، `textValue`، `description`، `shortcut`، `icon`، `tone`، `disabled`، `closeOnSelect`، `onSelect`، و`items` لقائمة فرعية |
| `checkbox` | حقول العنصر عدا `tone` و`onSelect` و`items`، مع `checked` / `defaultChecked` / `onCheckedChange` |
| `radio-group` | `label`، `value` / `defaultValue` / `onValueChange`، و`items` من `{ value, label, … }`. القيمة `null` تعني «لا اختيار» وهي محكومة |
| `group` | `label` و`items` |
| `separator` | — |

المفاتيح فريدة في القائمة كلها، بما فيها القوائم الفرعية. المفتاح المكرّر خطأ يذكر الحل. يجوز لمجموعتي راديو أن تعرضا القيمة نفسها، ويجوز أن تحمل مجموعتان العنوان نفسه.

## الخصائص

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `label`، `items` | مطلوبان | الاسم المسموع للقائمة، ونص الزر الافتراضي |
| `onSelect(key)` | — | بعد `onSelect` الخاص بالعنصر وقبل الإغلاق |
| `open`، `defaultOpen`، `onOpenChange(open, { reason })` | — | الأسباب: `trigger` `context-menu` `escape` `select` `tab` `outside` `blur` `programmatic` |
| `closeOnSelect` | `true` | المسافة على عنصر اختيار أو راديو لا تغلق أبدًا ما لم يطلب العنصر ذلك |
| `labels` | عربي وإنجليزي | `empty` و`contextHint` |
| `trigger`، `size`، `placement`، `disabled` | زر محايد | `DropdownMenu` وحدها. معالجات زرّك تبقى كما هي |
| `focusable`، `disabled` | `true`، `false` | `ContextMenu` وحدها. اجعل `focusable={false}` إن كان في المنطقة ما يقبل التركيز |

**الجذر**: في `DropdownMenu` هو لوحة القائمة (توجد وهي مفتوحة فقط)، وفي `ContextMenu` هو المنطقة المحيطة بالمحتوى. إليه تصل `ref` و`id`
و`className` و`style` و`data-*`.

```tsx
<ContextMenu label="إجراءات الصف" items={items} onSelect={run}>…</ContextMenu>
```

## لوحة المفاتيح

| المفتاح | RTL | LTR |
| --- | --- | --- |
| `Enter` / `Space` / `ArrowDown` على الزر | تفتح على أول عنصر | كذلك |
| `ArrowUp` على الزر | تفتح على آخر عنصر | كذلك |
| `ArrowLeft` | **يفتح** القائمة الفرعية | **يغلقها** |
| `ArrowRight` | **يغلقها** | **يفتحها** |
| `Escape` | مستوى واحد، ثم الزر | كذلك |
| `Tab` / `Shift+Tab` | يغلق الكل، ويتابع التركيز من الزر لا من آخر الصفحة | كذلك |
| حرف | ينتقل إلى العنصر، بلا اعتبار للتشكيل أو نظام الأرقام | كذلك |
| `Shift+F10` / مفتاح القائمة | تفتح قائمة السياق عند العنصر المركَّز، على أول عنصر | كذلك |

## مع مكتبة أخرى

السلوك كله في `useMenu`، ولا يحتاج مكوّنًا من hayzo ولا `ExperienceScope`. الاتجاه من `dir`، ثم من النطاق، ثم `rtl`.

```tsx
const menu = useMenu({ label: 'إجراءات', items, onSelect })
const { getTriggerProps } = useMenuTrigger(menu) // أو useContextMenuTrigger(menu).getAreaProps

<button {...getTriggerProps()}>إجراءات</button>
{menu.levels.map((level) => <Panel key={level.parentKey} menu={menu} level={level} />)}

function Panel({ menu, level }) {
  const { style } = useMenuPosition(menu, level)
  return (
    <ul {...menu.getMenuProps(level)} style={style}>
      {level.entries.map((entry) => entry.type === 'item' && <li key={entry.key} {...menu.getItemProps(entry)}>{entry.label}</li>)}
    </ul>
  )
}
```

- `getMenuProps` للقائمة الجذر يعيد `ref`. إن كان لك `ref` فادمج الاثنين.
- الوصف والاختصار يأخذان `getItemDescriptionProps` و`getItemShortcutProps`، والمجموعات `getGroupProps` و`getGroupLabelProps`.
- إن نقلت اللوحات ببوابة (portal) فضع كل المستويات في عنصر واحد، وإلا عطّلها حوار مفتوح تحتها.

الاختبار `MN-25` يشغّل الخطّافات على `<button>` و`<section>` مجرّدين.

## ما تتولاه عنك

- **الاختصار معزول من اليسار إلى اليمين** داخل الصف العربي، فلا تنقلب `Ctrl+S`. وهو وصف للعنصر لا جزء من اسمه.
- **القائمة الفرعية جهة نهاية السطر**، وتنقلب إن ضاقت، وتنزل تحت عنصرها إن ضاقت الجهتان (الهاتف).
- **المنطقة الآمنة**: عبور المؤشّر فوق عناصر مجاورة في طريقه إلى القائمة الفرعية لا يغلقها.
- **موضع المؤشّر لا يُعكَس في RTL**، لكن القائمة تمتد منه نحو نهاية السطر.
- **التسميات الطويلة تلتف** ولا تُقطع بنقاط.
- **حقول النص داخل منطقة السياق** تحتفظ بقائمة المتصفح (لصق، تدقيق). خانة الاختيار في الصف ليست حقل نص، فتفتح قائمة الصف.
- **إبقاء Enter مضغوطًا** يفتح القائمة ولا يختار أول عنصر، ويختار العنصر مرة واحدة ولا يعيد فتح القائمة.
- **عنصر ينقل التركيز بنفسه** («إعادة تسمية» يركّز حقلًا داخل `onSelect`) يبقى التركيز حيث وضعه، ولا يعيده الإغلاق إلى الزر.
- **مناطق السياق المتداخلة**: تُفتح قائمة المنطقة الأقرب وحدها، بالنقر الأيمن وبالضغط المطوّل.

## الحدود المعروفة

- `shortcut` تلميح فقط؛ القائمة لا تربط المفاتيح. ومن يربطها يقارن `event.code` أيضًا، لأن `Ctrl+S` مع لوحة عربية يعطي الحرف «س».
- العناصر المعطّلة تُتخطّى في التنقّل، بخلاف توصية APG، وهو قرار المحرّك.
- بلا عناصر روابط، ولا بحث داخل القائمة، ولا شريط قوائم.
- قارئ الشاشة الذي ينقل تركيز DOM إلى عنصر بلا مفتاح ولا نقر لا يغيّر العنصر النشط في المحرّك.
- عند الضغط خارج القائمة يعود التركيز إلى الزر، ثم ينقله المتصفح إلى ما ضُغط. إن لم يقبل المضغوط التركيز ضاع التركيز، كعادة المتصفح.
- الضغط المطوّل مؤقّت بـ500 مللي ثانية، وجُرّب بأحداث محاكاة فقط.

ملفات الأسلوب: `packages/styles/src/components/menu/` (الطبقة `hz-components-menu`، والوصفة `menu.css`).
