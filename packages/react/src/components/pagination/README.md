# ترقيم الصفحات: Pagination

```tsx
import { Pagination } from '@hayzo/react/components/pagination'

<Pagination total={95} />
```

هذا يكفي: معلم تنقّل له اسم، وأزرار صفحات بأرقام العرض، و«١ إلى ٢٠ من ٩٥». يشغّل الاختبار `PGN2-01` هذا السطر.

> **مستوى الدليل: اختبارات وحدة في jsdom.** جُرّب مرة واحدة بنص برمجي في Chromium وروجعت لقطات بالعربية والإنجليزية، فاتحًا وداكنًا، وفي وضع الألوان المفروضة. لا اختبار متصفح محفوظ في المستودع، ولا تجربة بقارئ شاشة أو جهاز لمس.

## المزيد

```tsx
<Pagination total={1240} page={page} onPageChange={(page, { offset }) => load(offset)} pageSizes={[20, 50]} showJump />
<Pagination defaultPage={3} hasNext={more} />                         // الإجمالي مجهول
<Pagination total={95} getPageHref={(page) => `/orders?page=${page}`} /> // روابط
<Pagination total={95} compact />                                      // للمساحات الضيقة
```

| الخاصية | الافتراضي | ملاحظة |
| --- | --- | --- |
| `total`، `totalIsEstimate`، `hasNext`، `rowsOnPage` | مجهول | `null` أو الحذف يعني أن الخادم لم يقل |
| `page`، `defaultPage`، `onPageChange(page, { reason, pageSize, offset })` | `1` | الأسباب: `page` `previous` `next` `jump` `page-size` |
| `pageSize`، `defaultPageSize`، `onPageSizeChange` | `20` | تغيير الحجم يبقي أول صف ظاهر في مكانه، وقد يتبعه `onPageChange` |
| `pageSizes`، `showJump`، `showRange`، `compact` | — | ما يظهر من الأجزاء |
| `siblings`، `boundaries` | `1` | الصفحات حول الحالية وعند الطرفين |
| `disabled`، `loading`، `size`، `labels` | — | مع `loading` تبقى الأزرار صالحة للضغط |

لإضافة المعدود: `labels={{ range: ({ text }) => `${text} طلبًا` }}`.

## مع مكتبة أخرى

```tsx
const pages = usePagination({ total: 95 })
<button {...pages.getNextProps()}>التالي</button>
<input {...pages.getJumpInputProps()} />
```

لا يحتاج مكوّنًا من hayzo ولا `ExperienceScope` (`PGN2-11`). الافتراضي عربي، أو مرّر `locale` و`numerals` و`direction`.

## ما تتولاه عنك

- **المدى بالكلمات لا بالشرطة**، لأن الشرطة بين رقمين قد تقلب ترتيبهما على الشاشة.
- **السابق يمينًا بسهم إلى اليمين** في العربية، والتالي يسارًا.
- **حقل الانتقال** يقبل ٥ و۵ و5، ويرفض الصفحة غير الموجودة بذكر المدى الممكن، ولا يصحّحها في صمت. و`Enter` فيه لا يرسل النموذج المحيط.
- **السابق في أول صفحة** يبقى قابلًا للتركيز ويُعلن أنه غير متاح.
- تغيّر المدى يُعلن لقارئ الشاشة، والتركيز يبقى على الزر المضغوط.

## الحدود المعروفة

- الإجمالي التقديري حد أعلى صارم: المحرّك يحصر الصفحة فيه.
- اختيار حجم الصفحة عنصر `<select>` أصلي، والمتصفح يرسم قائمته.
- على شاشة ضيقة تلتف الأزرار على سطرين. استعمل `compact`.
- لا اختصارات بالأسهم: دليل APG لا يعرّفها.

ملفات الأسلوب: `packages/styles/src/components/pagination/`. والأدوات الداخلية التي تشترك فيها عائلة التنقّل في `src/internal/nav-kit.tsx`.
