<div dir="rtl" lang="ar">

# @hayzo/react

مكوّنات React وخطّافاتها. السلوك العربي هو الأصل، لا خيار تفعّله.

</div>

```tsx
import { Button, ExperienceScope, TextField } from '@hayzo/react'

<ExperienceScope>
  <TextField label="اسم العميل" />
  <Button onPress={save}>حفظ</Button>
</ExperienceScope>
```

<div dir="rtl" lang="ar">

هذا نموذج عربي من اليمين إلى اليسار بلا أي إعداد. الخانة موصولة بعنوانها، والفارغ <span dir="ltr">`null`</span>، ولا تضبط <span dir="ltr">`dir`</span> في أي مكان. وإذا أعادت <span dir="ltr">`save`</span> وعدًا (Promise) بقي الزر مشغولًا حتى ينتهي، فلا يحفظ النقر المزدوج مرتين. الاختبار <span dir="ltr">`RDM-01`</span> يشغّل هذا المثال كما هو.

الحزمة في مرحلة alpha ولم تُنشر على npm. ما جُرّب منها وأين: [صفحة الحالة](../../docs/STATUS.md).

## المكوّنات

| العائلة | المكوّنات |
|---|---|
| الإجراءات | `Button`، `IconButton`، `Link`، `SegmentedControl` |
| خانات النص والأرقام | `TextField`، `TextArea`، `SearchField`، `NumberField`، `CurrencyField`، `PercentField`، `QuantityField`، `PhoneField`، `IbanField`، `OtpField` |
| الاختيار | `Checkbox`، `RadioGroup`، `Switch`، `Select`، `Listbox`، `Combobox`، `Slider`، `RangeSlider` |
| التاريخ | `Calendar`، `RangeCalendar`، `DateField`، `DatePicker`، `DateRangePicker` |
| النماذج | `Form`، `FormField`، `FormSummary`، `FormSubmit` |
| القوائم والطبقات | `DropdownMenu`، `ContextMenu`، `Popover`، `Tooltip`، `Dialog`، `Drawer` |
| التنقل والبنية | `Tabs`، `Accordion`، `TreeView`، `Breadcrumb`، `Pagination`، `Stepper`، `Separator` |
| البيانات | `Table`، `DataGrid` |
| الحالة والتنبيه | `Alert`، `InlineMessage`، `ToastProvider`، `Badge`، `Progress`، `Spinner`، `Skeleton`، `EmptyState` |
| النص | `Text`، `Heading`، `AutoText`، `Num`، `AmountText`، `DateText`، `Counted`، `Highlight`، `LtrIsland`، `Kbd`، `Icon` |
| نقطة البيع | `OrderLine`، `OrderSummary`، `TaxSummary`، `NumericKeypad`، `AmountInWords`، `Receipt` |
| المحادثة | `ChatThread`، `ChatMessage`، `StreamingText`، `MarkdownMessage`، `PromptInput` |

أمثلة حية في [الموقع](https://hayzoui.vercel.app/#/site/components)، وشرح كل مكوّن في مجلده داخل [`src/components/`](src/components/). وكل ما تصدّره الحزمة مسرود في [`docs/api/react.txt`](../../docs/api/react.txt).

لأغلب المكوّنات خطّاف مقابل يعطيك السلوك من دون شكلنا، مثل <span dir="ltr">`useCurrencyField`</span> و<span dir="ltr">`useCombobox`</span> و<span dir="ltr">`useDataGrid`</span>.

## خصائص مشتركة

| الغرض | الأسماء |
|---|---|
| القيمة | <span dir="ltr">`value` · `defaultValue` · `onValueChange(value, details)`</span>. الفارغ <span dir="ltr">`null`</span>، ولا يُستدعى المعالج إن لم تتغير القيمة |
| التفعيل | <span dir="ltr">`checked` · `defaultChecked` · `onCheckedChange`</span> |
| الفتح | <span dir="ltr">`open` · `defaultOpen` · `onOpenChange(open, { reason })`</span> |
| الحالة | <span dir="ltr">`disabled` · `readOnly` · `required` · `loading` · `invalid`</span> |
| الرسائل | <span dir="ltr">`label` · `description` · `error`</span>. وجود <span dir="ltr">`error`</span> يعني <span dir="ltr">`invalid`</span> |
| الزر | <span dir="ltr">`variant` · `tone` · `size` · `onPress`</span> |
| النصوص الجاهزة | <span dir="ltr">`labels`</span> يستبدل العربية والإنجليزية المدمجتين |

لا يأخذ أي مكوّن <span dir="ltr">`dir`</span>. الاتجاه واللغة والأرقام والتقويم والكثافة كلها من <span dir="ltr">`ExperienceScope`</span>.

- <span dir="ltr">`ref`</span> يصل إلى العنصر الأساسي: <span dir="ltr">`<input>`</span> في الخانة، و<span dir="ltr">`<button>`</span> في الزر.
- <span dir="ltr">`className`</span> و<span dir="ltr">`style`</span> و<span dir="ltr">`id`</span> و<span dir="ltr">`data-*`</span> وبقية سمات DOM تصل إلى الجذر، وهو الذي يحمل <span dir="ltr">`data-hz`</span>.
- معالجات الأحداث تُجمع، ومعالجك أولًا.

## الشكل

الأنماط CSS عادي داخل <span dir="ltr">`@layer hayzo`</span>، وكل مكوّن يستورد ورقته بنفسه. أي CSS عندك خارج الطبقات يغلب أنماطنا. وإن كنت تستعمل Tailwind v4 فاكتب هذا السطر أول ورقة الأنماط، فتبقى إعادة الضبط تحتنا والأدوات فوقنا:

</div>

```css
@layer theme, base, hayzo, components, utilities;
```

<div dir="rtl" lang="ar">

## حدود معروفة

- تُقبل الأرقام الفارسية (<span dir="ltr">`۰۱۲۳`</span>) في الإدخال، ولا تُعرض: العرض بالأرقام اللاتينية أو العربية المشرقية.
- سمات <span dir="ltr">`<input>`</span> غير المذكورة في خصائص <span dir="ltr">`TextField`</span>، مثل <span dir="ltr">`maxLength`</span>، تصل إلى الجذر لا إلى الخانة.
- لم يُجرَّب أي مكوّن مع قارئ شاشة ومستخدمه، ولا على هاتف حقيقي.

حدود كل مكوّن مكتوبة في README الخاص به. ولإضافة مكوّن: [الدليل](../../docs/ADDING_A_COMPONENT.md).

</div>
