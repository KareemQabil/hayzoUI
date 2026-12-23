<div dir="rtl" lang="ar">

# internal

قطع مشتركة لمن يكتب مكوّنًا داخل `@hayzo/react`، حتى لا ينسخ مكوّنٌ مساعدًا من آخر.

```tsx
import { MixedText } from '../../internal'

<MixedText text="أحمد Khaled" />
```

السطر العربي يبقى على اتجاهه، و`Khaled` معزولة في `<bdi dir="ltr">` خاصة بها. الاختبار `RIN-01` يشغّل هذا المقطع.

مستوى الدليل: **اختبارات وحدات فقط** (`internal.test.tsx`، ‏`RIN-01` إلى `RIN-11`، و`wave-fixes.test.tsx`، في jsdom).

## المحتوى

ما يُستورد من `../../internal`:

| الاسم | ما يفعله |
|---|---|
| `MixedText({ text, ...bdiProps })` | نص حر قد تختلط فيه الكتابات. اتجاه السطر من الكتابة الغالبة بالكلمات، وكل جزء أجنبي في `<bdi dir>`. مبني على `scriptRuns`. والنص الفارغ لا يُرسم. |
| `VisuallyHidden(spanProps)` / `visuallyHiddenStyle` | نص للتقنيات المساعدة وحدها. نمط مباشر بلا صنف. |
| `isArabicLocale(locale)` | صحيح لـ `ar` و`ar-EG` و`AR_sa`. ينظر إلى اللغة وحدها. |
| `labelLanguage(locale)` / `pickLabels(locale, { ar, en })` | أي جدولَي النصوص يُقرأ. وكل ما ليس عربيًّا يقرأ الإنجليزي. |
| `displayNumerals(context)` | `'arab'` حين يكون نظام الأرقام في النطاق `arab`، وإلا `'latn'`. |
| `listSeparator(locale)` | `'، '` أو `', '`، لحالة تُلحق باسم. |
| `mergeProps(theirs, ours)` | يدمج خصائص المستدعي مع خصائص المكوّن لعنصر واحد. |
| `composeEventHandlers(theirs, ours, { checkDefaultPrevented })` | معالج المستدعي أولًا ثم معالج المكوّن، ما لم يمنع الأول السلوك الافتراضي. |
| `mergeRefs(...refs)` / `useMergedRefs(...refs)` | دالة `ref` واحدة لعدة مراجع. والخطاف يحفظ هويتها. |
| `RootDomProps<E, Own>` | خصائص DOM التي يمررها المكوّن إلى جذره: خصائص العنصر `E` ما عدا خصائصه هو و`dir` و`children`. |
| `ScopedPortal`، `useScopeSnapshot` | من `../platform/portal`. |

وما يُستورد من ملفه مباشرة، فلا يدفع ثمنه إلا من يستعمله:

| الملف | ما فيه |
|---|---|
| `warn-once.ts` | `warnOnce(message, { key, level })`: سوء الاستعمال يُقال مرة واحدة، وفي الرسالة إصلاحه. النسخة الوحيدة في الحزمة (`WF-21`). |
| `required-mark.tsx` | «(مطلوب)» بعد الاسم، وبينهما مسافة حقيقية حتى لا يلتصقا في الاسم المقروء (`WF-01`). |
| `form-control.ts` | ما يحتاجه حقل داخل `<form>`: أول حقل خطأ، وإعادة الضبط. |
| `fraction-digits.ts` | حقل العملة يعلن عدد خاناته العشرية، ولوحة الأرقام تقرؤه. |
| `field-kit.tsx`، `field-kit.testing.ts` | القشرة والإعدادات المشتركة بين حقول الهاتف والآيبان والبحث والرمز والنص الطويل، ومساعدات اختباراتها. |
| `nav-kit.tsx`، `environment.ts`، `root-props.ts` | مشترك عائلتي التنقّل والقوائم: اللغة والأرقام والاتجاه بلا نطاق، وفصل خصائص الجذر. |
| `money.tsx` | المبلغ والكمية في سطر الطلب والمجاميع والإيصال. |
| `message-text.tsx` | جملة رسالة فيها أسماء وأرقام من كتابتين. |
| `bidi-content.tsx`، `mark-ranges.ts` | رسم النص المختلط. والثاني وحده يحتاج جداول المحارف، فلا يستورده إلا من يعلّم أجزاء من النص (`WF-23`). |

## الثوابت

- `MixedText` لا يغيّر النص: ‏`textContent` يساوي `text`. ولا يفرض اتجاهًا على نص بلا حروف.
- `mergeProps`: المعالجات تُركَّب، و`className` يُضم، و`style` يُدمج وتغلب مفاتيح المكوّن. وقيمة المكوّن في <span dir="ltr">`data-*`</span> تغلب دائمًا ولو كانت
  `undefined`، وفي غيرها تغلب إن كانت معرَّفة وإلا بقيت قيمة المستدعي.
- `VisuallyHidden` لا يُظهره `style` من المستدعي، ولا يستعمل `display: none` ولا `hidden` ولا `aria-hidden`.
- دوال اللغة نقية ولا تقرأ نطاقًا. ومن يقرأ النطاق وقد لا يجده يستعمل `useOptionalExperience` من `platform/experience`.

## حدود معروفة

- `displayNumerals` تحوّل `arabext` إلى `latn`: لا نظام عرض `arabext` في `@hayzo/arabic` بعد.
- `pickLabels` تعرف لغتين.
- `MixedText` يعزل بحسب `scriptRuns`، ولا يشكّل الحروف ولا يقصّ ولا يلفّ.
- ليس من الواجهة العامة لـ `@hayzo/react`، وقد تتغير الأسماء.

</div>
