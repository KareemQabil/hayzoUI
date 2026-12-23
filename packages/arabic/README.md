<div dir="rtl" lang="ar">

# <span dir="ltr">`@hayzo/arabic`</span>

دوال تقرأ ما يكتبه الناس بالعربية وتعرضه: الأرقام والمال والهاتف والتاريخ والعدد والمعدود والبحث والنص المختلط الاتجاه. TypeScript خالصة بلا اعتماديات ولا DOM، فلا ترتبط بإطار عمل ولا بمكتبة واجهات.

**الحالة: alpha، ولم تُنشر على npm.** الاختبارات اختبارات وحدة، ولم يُجرَّب قارئ شاشة ولا جهاز حقيقي. التفاصيل المسجّلة في <span dir="ltr">[`docs/STATUS.md`](../../docs/STATUS.md)</span>. وإلى أن تُنشر الحزمة، تعمل الأمثلة التالية داخل هذا المستودع.

## مثال أول

طلب كتبه موظف بأرقام عربية: مبلغ، وهاتف، وعدد أصناف، واسم يُبحث عنه.

```ts
import { matchText } from '@hayzo/arabic'
import { amountInWords, formatMoney, parseMoney } from '@hayzo/arabic/money'
import { parsePhone } from '@hayzo/arabic/phone'
import { counted } from '@hayzo/arabic/plural'

const { money } = parseMoney('١٬٥٠٠٫٥٠', 'EGP')
const phone = parsePhone('٠١٠ ٠٠٠٠ ٠١٠١', { region: 'EG' })
const item = { one: 'صنف واحد', two: 'صنفان', few: 'أصناف', many: 'صنفًا', other: 'صنف' }

console.log(money)
console.log(phone.e164)
if (money) {
  console.log(formatMoney(money))
  console.log(amountInWords(money))
}
console.log(counted(3, item, { isolate: false }))
console.log(counted(11, item, { isolate: false }))
console.log(matchText('فاطمة عبد الرحمن', 'فاطمه عبدالرحمن').match)
```

```text
{ minor: 150050, currency: 'EGP' }
+201000000101
1,500.50 ج.م
ألف وخمسمائة جنيه مصري وخمسون قرشًا
3 أصناف
11 صنفًا
true
```

المبلغ محفوظ بالقروش عددًا صحيحًا، والهاتف بصيغة E.164. والمسافة قبل «ج.م» هي U+00A0، فلا ينفصل المبلغ عن عملته في آخر السطر.

## نقاط الدخول

<span dir="ltr">`alpha`</span> تعني أن للوحدة اختبارات وحدة وحدودًا مكتوبة. و<span dir="ltr">`experimental`</span> تعني أن شكلها قد يتغير في أي إصدار. القائمة الكاملة للأسماء والأنواع في <span dir="ltr">[`docs/api/arabic.txt`](../../docs/api/arabic.txt)</span>.

| الوحدة | ما تفعله | أهم ما تصدّره | النضج |
|---|---|---|---|
| <span dir="ltr">`@hayzo/arabic`</span> | البحث المتسامح مع صور الكتابة، وتحويل الأرقام، وجُزر الاتجاه في النص المختلط | <span dir="ltr">`matchText`</span>، <span dir="ltr">`matchAll`</span>، <span dir="ltr">`createSearchIndex`</span>، <span dir="ltr">`similarNames`</span>، <span dir="ltr">`compareArabic`</span>، <span dir="ltr">`normalizeDigits`</span>، <span dir="ltr">`scriptRuns`</span> | alpha |
| <span dir="ltr">[`/number`](src/number/README.md)</span> | قراءة الأعداد العشرية والنسب بقيمة مضبوطة، وعرضها | <span dir="ltr">`parseNumber`</span>، <span dir="ltr">`formatNumber`</span>، <span dir="ltr">`roundDecimal`</span>، <span dir="ltr">`toNumber`</span> | alpha |
| <span dir="ltr">[`/money`](src/money/README.md)</span> | المال بالوحدات الصغرى: حساب، وقراءة، وعرض، وكتابة بالحروف | <span dir="ltr">`money`</span>، <span dir="ltr">`parseMoney`</span>، <span dir="ltr">`formatMoney`</span>، <span dir="ltr">`amountInWords`</span>، <span dir="ltr">`allocate`</span>، <span dir="ltr">`splitTax`</span> | alpha |
| <span dir="ltr">[`/phone`](src/phone/README.md)</span> | أرقام مصر والسعودية حسب خطة الترقيم | <span dir="ltr">`parsePhone`</span>، <span dir="ltr">`formatPhone`</span>، <span dir="ltr">`formatPhonePartial`</span> | alpha |
| <span dir="ltr">[`/iban`](src/iban/README.md)</span> | سلامة بناء الآيبان وعرضه | <span dir="ltr">`validateIban`</span>، <span dir="ltr">`formatIban`</span> | alpha |
| <span dir="ltr">[`/date`](src/date/README.md)</span> | تواريخ بلا وقت، ميلادية وبتقويم أم القرى | <span dir="ltr">`formatDate`</span>، <span dir="ltr">`parseDateText`</span>، <span dir="ltr">`toHijri`</span>، <span dir="ltr">`addMonths`</span>، <span dir="ltr">`weekInfo`</span> | alpha |
| <span dir="ltr">[`/plural`](src/plural/README.md)</span> | العدد والمعدود بصيغ العربية الست | <span dir="ltr">`counted`</span>، <span dir="ltr">`selectPlural`</span>، <span dir="ltr">`pluralCategory`</span> | alpha |
| <span dir="ltr">[`/list`](src/list/README.md)</span> | وصل القوائم بالواو و«أو» | <span dir="ltr">`formatList`</span>، <span dir="ltr">`listParts`</span> | alpha |
| <span dir="ltr">[`/messages`](src/messages/README.md)</span> | رسائل أخطاء جاهزة بالعربية والإنجليزية، وفهرس لرسائلك | <span dir="ltr">`format`</span>، <span dir="ltr">`defineMessages`</span>، <span dir="ltr">`amountErrorMessage`</span> | alpha |
| <span dir="ltr">[`/names`](src/names/README.md)</span> | عرض أسماء الأشخاص ومقارنتها | <span dir="ltr">`initials`</span>، <span dir="ltr">`splitName`</span>، <span dir="ltr">`normalizeNameForMatch`</span> | alpha |
| <span dir="ltr">[`/text`](src/text/README.md)</span> | اتجاه النص من محتواه، ومنه النص الذي يصل على دفعات، والاقتطاع الآمن | <span dir="ltr">`detectDirection`</span>، <span dir="ltr">`createStreamDirection`</span>، <span dir="ltr">`truncate`</span> | alpha |
| <span dir="ltr">[`/bidi`](src/bidi/README.md)</span> | خوارزمية يونيكود للاتجاه، وكشف الأرقام والعلامات المعكوسة | <span dir="ltr">`visualOrder`</span>، <span dir="ltr">`detectReorderedDigitGroups`</span>، <span dir="ltr">`isolate`</span> | alpha |
| <span dir="ltr">[`/security`](src/security/README.md)</span> | المحارف الخفية ومحارف الاتجاه الخادعة | <span dir="ltr">`scanText`</span>، <span dir="ltr">`sanitizeForDisplay`</span> | alpha |
| <span dir="ltr">[`/shaping`](src/shaping/README.md)</span> | وصل الحروف وترتيبها لأجهزة لا تفعل ذلك. ليست لنص يظهر في متصفح | <span dir="ltr">`prepareForDumbDisplay`</span>، <span dir="ltr">`toPresentationForms`</span> | alpha |
| <span dir="ltr">[`/quantity`](src/quantity/README.md)</span> | الكميات كما تُقال: «خمسة ونص كيلو» | <span dir="ltr">`parseQuantity`</span>، <span dir="ltr">`findQuantities`</span>، <span dir="ltr">`toSpeech`</span> | experimental |
| <span dir="ltr">[`/extract`](src/extract/README.md)</span> | تحويل رسالة ملصوقة إلى حقول، ومع كل حقل دليله | <span dir="ltr">`extractFields`</span> | experimental |
| <span dir="ltr">[`/identity`](src/identity/README.md)</span> | هل السجلان لعميل واحد؟ حكم مقترح مع أدلته | <span dir="ltr">`compareIdentity`</span>، <span dir="ltr">`findDuplicates`</span>، <span dir="ltr">`suggestMerge`</span> | experimental |
| <span dir="ltr">[`/escpos`](src/escpos/README.md)</span> | إيصال نصي وبايتات لطابعات الإيصالات. لم تُجرَّب على جهاز | <span dir="ltr">`renderReceiptText`</span>، <span dir="ltr">`encodeEscPos`</span> | experimental |

في المدخل الرئيسي أيضًا <span dir="ltr">`parseAmount`</span> لثلاث عملات (EGP وSAR وKWD)، و<span dir="ltr">`parsePhoneEG`</span> للمحمول المصري وحده. للكود الجديد استعمل <span dir="ltr">`/money`</span> و<span dir="ltr">`/phone`</span>، فهما أوسع.

## ما يجب أن تعرفه قبل الاستعمال

### القيمة شيء وعرضها شيء آخر

ما تخزّنه لا يتغير بتغير الأرقام أو التقويم أو اللغة:

| البيان | القيمة المخزّنة |
|---|---|
| فارغ | <span dir="ltr">`null`</span>، لا نص فارغ ولا صفر |
| مبلغ | عدد صحيح من الوحدات الصغرى مع رمز ISO 4217 |
| تاريخ | نص ISO 8601 ميلادي <span dir="ltr">`YYYY-MM-DD`</span> |
| هاتف | E.164 |

```ts
import { formatDate } from '@hayzo/arabic/date'

const due = '2026-11-11'
console.log(formatDate(due, { isolate: false }))
console.log(formatDate(due, { isolate: false, calendar: 'islamic-umalqura', numerals: 'arab' }))
```

```text
11 نوفمبر 2026
١ جمادى الآخرة ١٤٤٨ هـ
```

### الالتباس خطأ معه القراءات الممكنة

إذا احتمل النص معنيين فلا يُختار أحدهما. يرجع خطأ له رمز ثابت، ومعه القراءات لتعرضها على المستخدم.

```ts
import { parseDateText } from '@hayzo/arabic/date'
import { parseMoney } from '@hayzo/arabic/money'
import { parsePhone } from '@hayzo/arabic/phone'

const amount = parseMoney('1,500', 'EGP')
console.log(amount.money, amount.error?.code)
console.log(amount.suggestions[0]?.money)

const phone = parsePhone('0501234567')
console.log(phone.error?.code, phone.error?.suggestions)

const date = parseDateText('3/4/2026')
if (!date.ok) console.log(date.error.code, date.error.readings.map((r) => r.iso))
```

```text
null ambiguous-comma
{ minor: 150000, currency: 'EGP' }
region-required [ '+20501234567', '+966501234567' ]
ambiguous-order [ '2026-04-03', '2026-03-04' ]
```

الرقم <span dir="ltr">`0501234567`</span> أرضي صحيح في مصر ومحمول صحيح في السعودية، فلا بد من <span dir="ltr">`region`</span>. والفاصلة تُقرأ فاصلة آلاف بلا سؤال حين لا تحتمل غير ذلك، مثل <span dir="ltr">`1,250.50`</span>. القاعدة وسببها في [ADR 0011](../../docs/adr/0011-a-comma-that-cannot-be-decimal-is-grouping.md).

### النص المخزّن لا يتغير

- التطبيع للمطابقة فقط. <span dir="ltr">`matchText`</span> ترجع مواضع التظليل على النص الأصلي، والنص نفسه يبقى كما كُتب. وما يوحّده البحث الافتراضي مذكور في [ADR 0012](../../docs/adr/0012-search-finds-what-people-type.md).
- رمز العملة المكتوب داخل المبلغ لا يُحذف بصمت، بل يرجع خطأ. للنص الملصوق مرّر <span dir="ltr">`{ allowCurrencyText: true }`</span>، فيُزال ويُذكر في <span dir="ltr">`currencyText`</span>.
- لا تقريب من غير طلب: مبلغ بثلاث خانات عشرية في عملة لها خانتان خطأ.
- ما يكتبه المستخدم لا يرمي استثناء، بل يرجع <span dir="ltr">`status`</span> أو <span dir="ltr">`ok`</span> ومعه الخطأ. والاستثناء لخطأ المبرمج، مثل رمز عملة غير معروف.

### محارف الاتجاه في الناتج

<span dir="ltr">`formatDate`</span> و<span dir="ltr">`formatIban`</span> و<span dir="ltr">`counted`</span> و<span dir="ltr">`formatList`</span> ورسائل <span dir="ltr">`format`</span> تعيد النص داخل محارف عزل غير مرئية (U+2066 إلى U+2069) حتى لا يبعثره ما حوله. إن وضعته في عنصر معزول، أو كنت تقارن نصوصًا، فمرّر <span dir="ltr">`{ isolate: false }`</span>.

## الحدود

- **المناطق:** مصر والسعودية أولًا. الهاتف وبداية الأسبوع لهما وحدهما، وغيرهما يرجع «غير مدعوم» بلا تخمين ([ADR 0006](../../docs/adr/0006-egypt-and-saudi-arabia-first-everything-else-says-so.md)).
- **المال:** 25 عملة في الجدول، وكتابة المبلغ بالحروف جاهزة للجنيه المصري والريال السعودي فقط.
- **التاريخ:** لا وقت ولا مناطق زمنية. وأم القرى من 1300 إلى 1600 هـ. و<span dir="ltr">`parseDateText`</span> لا تقرأ أسماء الشهور.
- **الصحة شكلية:** الهاتف «الصحيح» يطابق خطة الترقيم وقد لا يعمل، والآيبان «الصحيح» سليم البناء وقد لا يكون له حساب.
- **الصياغة العربية** للرسائل لم يراجعها مدقق لغوي.
- **بيئة التشغيل:** الترتيب الأبجدي وتقسيم الحروف يستعملان <span dir="ltr">`Intl`</span> حين يتوفر، فقد يختلف ناتجهما قليلًا بين محركين.
- لا شيء هنا استشارة قانونية أو ضريبية أو مصرفية.

ولكل وحدة حدودها المفصّلة في ملفها. ومصادر الجداول ورخصها في <span dir="ltr">[`NOTICE.md`](NOTICE.md)</span>.

</div>
