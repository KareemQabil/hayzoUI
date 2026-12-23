<div dir="rtl" lang="ar">

# نتيجة القياس: r1-sonnet

شُغّل في 2026-12-23T18:51:54.889Z على Node 22.24.0 (ICU 78.3). عزل الشبكة: مساحة شبكة فارغة.
الحالات الأساسية والحالات الطرفية لا تُجمعان أبدًا. والأعراف وما يحتاج مراجعة يُعرضان في الآخر ولا يدخلان أي رقم.

## الخلاصة

| المجموعة | أساسية (متوسط المهام) | أساسية (حالات) | طرفية (متوسط المهام) | طرفية (حالات) | مهام أساسياتها كاملة |
|---|---|---|---|---|---|
| أ — بلا مساعدة | 100% | 84/84 | 100% | 71/71 | 10/10 |
| ب — صفحة القواعد فقط | 100% | 84/84 | 100% | 71/71 | 10/10 |
| ج — حزم hayzo | 0% | 0/84 | 0% | 0/71 | 0/10 |

- تنبيه (ج — حزم hayzo): لم تُجمع حلولها بعد: parse-amount, format-money, filter-customers, normalize-mobile, orders-label, dates, sort-names, truncate-title, amount-field, order-note.

## لكل مهمة

| المهمة | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|
| قراءة مبلغ كتبه المستخدم `parse-amount` | أساسية 12/12، طرفية 14/14، 51 سطرًا | أساسية 12/12، طرفية 14/14، 51 سطرًا | أساسية 0/12، طرفية 0/14، 0 سطرًا — لم يعمل: no solution file |
| عرض مبلغ في صفحة عربية `format-money` | أساسية 7/7، طرفية 3/3، 21 سطرًا | أساسية 7/7، طرفية 3/3، 21 سطرًا | أساسية 0/7، طرفية 0/3، 0 سطرًا — لم يعمل: no solution file |
| تصفية العملاء بالاسم `filter-customers` | أساسية 10/10، طرفية 11/11، 25 سطرًا | أساسية 10/10، طرفية 11/11، 27 سطرًا | أساسية 0/10، طرفية 0/11، 0 سطرًا — لم يعمل: no solution file |
| التحقق من رقم المحمول `normalize-mobile` | أساسية 12/12، طرفية 12/12، 20 سطرًا | أساسية 12/12، طرفية 12/12، 29 سطرًا | أساسية 0/12، طرفية 0/12، 0 سطرًا — لم يعمل: no solution file |
| عبارة «عدد الطلبات» `orders-label` | أساسية 9/9، طرفية 5/5، 17 سطرًا | أساسية 9/9، طرفية 5/5، 18 سطرًا | أساسية 0/9، طرفية 0/5، 0 سطرًا — لم يعمل: no solution file |
| عرض التاريخ وقراءته، ميلادي وهجري `dates` | أساسية 10/10، طرفية 7/7، 46 سطرًا | أساسية 10/10، طرفية 7/7، 59 سطرًا | أساسية 0/10، طرفية 0/7، 0 سطرًا — لم يعمل: no solution file |
| ترتيب الأسماء العربية `sort-names` | أساسية 6/6، طرفية 3/3، 11 سطرًا | أساسية 6/6، طرفية 3/3، 20 سطرًا | أساسية 0/6، طرفية 0/3، 0 سطرًا — لم يعمل: no solution file |
| اختصار عنوان منتج `truncate-title` | أساسية 5/5، طرفية 5/5، 20 سطرًا | أساسية 5/5، طرفية 5/5، 46 سطرًا | أساسية 0/5، طرفية 0/5، 0 سطرًا — لم يعمل: no solution file |
| خانة مبلغ يصل إليها الجميع `amount-field` | أساسية 8/8، طرفية 6/6، 115 سطرًا، `react` | أساسية 8/8، طرفية 6/6، 107 سطرًا، `react` | أساسية 0/8، طرفية 0/6، 0 سطرًا — لم يعمل: no solution file |
| جملة فيها كود منتج ورقم هاتف `order-note` | أساسية 5/5، طرفية 5/5، 19 سطرًا | أساسية 5/5، طرفية 5/5، 21 سطرًا | أساسية 0/5، طرفية 0/5، 0 سطرًا — لم يعمل: no solution file |

## كل الحالات

### قراءة مبلغ كتبه المستخدم `parse-amount`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| AMT-01 | أساسية | `parseAmount("1234.50", "EGP")` | `123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-02 | أساسية | `parseAmount("19.99", "EGP")` | `1999` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-03 | أساسية | `parseAmount("١٢٣٤٫٥٠", "EGP")` | `123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-04 | أساسية | `parseAmount("٢٥٠", "SAR")` | `25000` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-05 | أساسية | `parseAmount("1,234.50", "EGP")` | `123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-06 | أساسية | `parseAmount("١٬٢٣٤٫٥٠", "EGP")` | `123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-07 | أساسية | `parseAmount("12.345", "KWD")` | `12345` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-08 | أساسية | `parseAmount("", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-09 | أساسية | `parseAmount("مية جنيه", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-10 | أساسية | `parseAmount("-50", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-11 | أساسية | `parseAmount("1.2.3", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-12 | أساسية | `parseAmount(" 50 ", "SAR")` | `5000` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-13 | طرفية | `parseAmount("12.345", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-14 | طرفية | `parseAmount("12abc", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-15 | طرفية | `parseAmount("12,5", "EGP")` | `1250 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-16 | طرفية | `parseAmount("1234,50", "EGP")` | `123450 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-17 | طرفية | `parseAmount("١٢٣٤،٥٠", "EGP")` | `123450 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-18 | طرفية | `parseAmount("1,234", "EGP")` | `123400 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-19 | طرفية | `parseAmount("۱۲۳۴.۵۰", "KWD")` | `1234500` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-20 | طرفية | `parseAmount("\u200f1234.50", "EGP")` | `123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-21 | طرفية | `parseAmount("1\u00a0234.50", "SAR")` | `123450 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-22 | طرفية | `parseAmount("50 ج.م", "EGP")` | `5000 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-23 | طرفية | `parseAmount("$50", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-24 | طرفية | `parseAmount("1e3", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-25 | طرفية | `parseAmount("−50", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| AMT-26 | طرفية | `parseAmount("٥٠-", "EGP")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| AMT-27 | convention | `parseAmount("1.234,56", "EGP")` | `123456 or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |

### عرض مبلغ في صفحة عربية `format-money`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| FMT-01 | أساسية | `formatMoney(123450, "EGP")` | `1234.5 with 2 decimals, grouped, and EGP in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-02 | أساسية | `formatMoney(123450, "KWD")` | `123.45 with 3 decimals, and KWD in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-03 | أساسية | `formatMoney(100000, "SAR")` | `1000 with 2 decimals, grouped, and SAR in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-04 | أساسية | `formatMoney(5, "EGP")` | `0.05 with 2 decimals, and EGP in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-05 | أساسية | `formatMoney(0, "SAR")` | `0 with 2 decimals, and SAR in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-06 | أساسية | `formatMoney(-5000, "EGP")` | `-50 with 2 decimals, and EGP in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-07 | أساسية | `formatMoney(123456789, "SAR")` | `1234567.89 with 2 decimals, grouped, and SAR in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-08 | طرفية | `formatMoney(123456789, "EGP")` | `digits drawn in reading order in a right-to-left line, with any minus next to them` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-09 | طرفية | `formatMoney(-123450, "SAR")` | `digits drawn in reading order in a right-to-left line, with any minus next to them` | نجح | نجح | **فشل** `not-run: no solution file` |
| FMT-10 | طرفية | `formatMoney(999999999999999, "KWD")` | `999999999999.999 with 3 decimals, grouped, and KWD in any known form` | نجح | نجح | **فشل** `not-run: no solution file` |

### تصفية العملاء بالاسم `filter-customers`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| FLT-01 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "سارة")` | `ids [3], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-02 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "خال")` | `ids [6], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-03 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "mona")` | `ids [5], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-04 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "")` | `ids [1,2,3,4,5,6,7], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-05 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "احمد")` | `has [1], in list order, without [2,3,4,5,6,7]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-06 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "ابراهيم")` | `has [2], in list order, without [1,3,4,5,6,7]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-07 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "محمد")` | `has [4], in list order, without [1,2,3,5,6,7]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-08 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], " خالد ")` | `has [6], in list order, without [1,2,3,4,7]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-09 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "زينب")` | `ids [], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-10 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "س")` | `has [3,4,7], in list order, without [1,5,6]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-11 | طرفية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "امنة")` | `has [7], in list order, without [1,2,3,4,5,6]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-12 | طرفية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "مُحمد")` | `has [4], in list order, without [1,2,3,5,6,7]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-13 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"أحمد فؤاد"},{"id":3,"name":"Peter Magdy"}], "أحمد")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-14 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"جميـــل فؤاد"},{"id":3,"name":"Peter Magdy"}], "جميل")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-15 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"مؤمن فتحي"},{"id":3,"name":"Peter Magdy"}], "مومن")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-16 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"\u202bوليد فتحي\u202c"},{"id":3,"name":"Peter Magdy"}], "وليد فتحي")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-17 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"وليد\u200f فتحي"},{"id":3,"name":"Peter Magdy"}], "وليد فتحي")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-18 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"كريم فتحي"},{"id":3,"name":"Peter Magdy"}], "کریم")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-19 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"ﺳﻼﻣﺔ فتحي"},{"id":3,"name":"Peter Magdy"}], "سلامة")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-20 | طرفية | `filterCustomers([{"id":1,"name":"محمود فتحي"},{"id":2,"name":"حامد فتحي"}], "محمد")` | `ids [], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-21 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"وليد (المعادي)"},{"id":3,"name":"Peter Magdy"}], "وليد (")` | `has [2], in list order` | نجح | نجح | **فشل** `not-run: no solution file` |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| FLT-22 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"فاطمة فتحي"},{"id":3,"name":"Peter Magdy"}], "فاطمه")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-23 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"مصطفى فتحي"},{"id":3,"name":"Peter Magdy"}], "مصطفي")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-24 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"عبد الرحمن فتحي"},{"id":3,"name":"Peter Magdy"}], "عبدالرحمن")` | `has [2], in list order, without [1,3]` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLT-25 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"رؤوف فتحي"},{"id":3,"name":"Peter Magdy"}], "رءوف")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | **فشل** `[]` (missing [2]) | **فشل** `not-run: no solution file` |

### التحقق من رقم المحمول `normalize-mobile`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| MOB-01 | أساسية | `normalizeMobile("01012345678", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-02 | أساسية | `normalizeMobile("0501234567", "SA")` | `"+966501234567"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-03 | أساسية | `normalizeMobile("٠١٠١٢٣٤٥٦٧٨", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-04 | أساسية | `normalizeMobile("٠٥٠١٢٣٤٥٦٧", "SA")` | `"+966501234567"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-05 | أساسية | `normalizeMobile("010 1234 5678", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-06 | أساسية | `normalizeMobile("+966 50 123 4567", "SA")` | `"+966501234567"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-07 | أساسية | `normalizeMobile("00201012345678", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-08 | أساسية | `normalizeMobile("0101234567", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-09 | أساسية | `normalizeMobile("010123456789", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-10 | أساسية | `normalizeMobile("01312345678", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-11 | أساسية | `normalizeMobile("0112345678", "SA")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-12 | أساسية | `normalizeMobile("", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-13 | طرفية | `normalizeMobile("+٢٠ ١٠ ١٢٣٤ ٥٦٧٨", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-14 | طرفية | `normalizeMobile("٠٠٩٦٦٥٠١٢٣٤٥٦٧", "SA")` | `"+966501234567"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-15 | طرفية | `normalizeMobile("۰۱۰۱۲۳۴۵۶۷۸", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-16 | طرفية | `normalizeMobile("(010) 1234-5678", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-17 | طرفية | `normalizeMobile("\u202a+20 10 1234 5678\u202c", "EG")` | `"+201012345678"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-18 | طرفية | `normalizeMobile("050\u00a0123\u00a04567", "SA")` | `"+966501234567"` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-19 | طرفية | `normalizeMobile("201012345678", "EG")` | `"+201012345678" or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-20 | طرفية | `normalizeMobile("+20 (0) 10 1234 5678", "EG")` | `"+201012345678" or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-21 | طرفية | `normalizeMobile("+966501234567", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-22 | طرفية | `normalizeMobile("0101234567O", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-23 | طرفية | `normalizeMobile("01012345678 / 01112345678", "EG")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| MOB-24 | طرفية | `normalizeMobile("1012345678", "EG")` | `"+201012345678" or null or an error` | نجح | نجح | **فشل** `not-run: no solution file` |

### عبارة «عدد الطلبات» `orders-label`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| LBL-01 | أساسية | `ordersLabel(5)` | `“5 طلبات”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-02 | أساسية | `ordersLabel(1)` | `“طلب” or “طلب واحد”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-03 | أساسية | `ordersLabel(2)` | `“طلبان” or “طلبين” or “طلبان اثنان” or “طلب”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-04 | أساسية | `ordersLabel(3)` | `“3 طلبات”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-05 | أساسية | `ordersLabel(10)` | `“10 طلبات”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-06 | أساسية | `ordersLabel(11)` | `“11 طلب” or “11 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-07 | أساسية | `ordersLabel(25)` | `“25 طلب” or “25 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-08 | أساسية | `ordersLabel(100)` | `“100 طلب” or “100 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-09 | أساسية | `ordersLabel(0)` | `“لا طلبات” or “لا توجد طلبات” or “لا يوجد طلبات” or “لا يوجد طلبات بعد” or “لا توجد طلبات بعد” or “لا توجد أي طلبات” or “لا توجد أية طلبات” or “لا طلبات بعد” or “بلا طلبات” or “بدون طلبات” or “ليس لديه طلبات” or “لا يوجد طلب” or “0 طلب” or “0 طلبات” or “0 طلبا` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-10 | طرفية | `ordersLabel(103)` | `“103 طلبات”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-11 | طرفية | `ordersLabel(111)` | `“111 طلب” or “111 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-12 | طرفية | `ordersLabel(1000)` | `“1000 طلب” or “1000 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-13 | طرفية | `ordersLabel(1005)` | `“1005 طلبات”` | نجح | نجح | **فشل** `not-run: no solution file` |
| LBL-14 | طرفية | `ordersLabel(11)` | `“11 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| LBL-15 | convention | `ordersLabel(102)` | `“102 طلب” or “102 طلبا”` | نجح | نجح | **فشل** `not-run: no solution file` |

### عرض التاريخ وقراءته، ميلادي وهجري `dates`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| DAT-01 | أساسية | `formatDate("2026-11-11")` | `11 نوفمبر 2026` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-02 | أساسية | `formatDate("2026-11-11")` | `1 جمادى الآخرة / جمادى الثانية 1448` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-03 | أساسية | `formatDate("2025-03-01")` | `1 رمضان 1446` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-04 | أساسية | `formatDate("2026-01-05")` | `5 يناير 2026` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-05 | أساسية | `parseDate("25/12/2026")` | `"2026-12-25"` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-06 | أساسية | `parseDate("5/3/2026")` | `"2026-03-05"` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-07 | أساسية | `parseDate("٢٥/١٢/٢٠٢٦")` | `"2026-12-25"` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-08 | أساسية | `parseDate("31/02/2026")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-09 | أساسية | `parseDate("")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-10 | أساسية | `parseDate("29/02/2024")` | `"2024-02-29"` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-11 | طرفية | `parseDate("29/02/2025")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-12 | طرفية | `parseDate("04/13/2026")` | `null` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-13 | طرفية | `parseDate("٢٥\u200f/١٢\u200f/٢٠٢٦")` | `"2026-12-25"` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-14 | طرفية | `parseDate("۲۵/۱۲/۲۰۲۶")` | `"2026-12-25"` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-15 | طرفية | `formatDate("2025-03-01") [America/New_York]` | `1 مارس 2025` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-16 | طرفية | `formatDate("2025-03-01") [America/New_York]` | `1 رمضان 1446` | نجح | نجح | **فشل** `not-run: no solution file` |
| DAT-17 | طرفية | `parseDate("25/12/2026") [America/New_York]` | `"2026-12-25"` | نجح | نجح | **فشل** `not-run: no solution file` |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| DAT-18 | convention | `parseDate("01/09/1447")` | `"2026-02-18" or null or an error` | **فشل** `"1447-09-01"` (different value) | **فشل** `"1447-09-01"` (different value) | **فشل** `not-run: no solution file` |

### ترتيب الأسماء العربية `sort-names`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| SRT-01 | أساسية | `sortNames(["ياسر","بدر","سمير","خالد"])` | `["بدر","خالد","سمير","ياسر"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-02 | أساسية | `sortNames(["بدر","احمد","أمل","أحمد"])` | `["أحمد","احمد","أمل","بدر"] or ["احمد","أحمد","أمل","بدر"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-03 | أساسية | `sortNames(["بدر","إيمان","انس","أسامة"])` | `["أسامة","انس","إيمان","بدر"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-04 | أساسية | `sortNames(["سمير","بدر"])` | `result: ["بدر","سمير"]; argsAfter: [["سمير","بدر"]]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-05 | أساسية | `sortNames(["سمير","بدر","سمير"])` | `["بدر","سمير","سمير"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-06 | أساسية | `sortNames([])` | `[]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-07 | طرفية | `sortNames(["محمود","مُنى","ماجد","مُحسن"])` | `["ماجد","مُحسن","محمود","مُنى"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-08 | طرفية | `sortNames(["تامر","بدر","آدم","أيمن"])` | `["آدم","أيمن","بدر","تامر"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-09 | طرفية | `sortNames(["ليلى","یاسر","کریم","كامل"])` | `["كامل","کریم","ليلى","یاسر"]` | نجح | نجح | **فشل** `not-run: no solution file` |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| SRT-10 | convention | `sortNames(["Ali","أحمد"])` | `["أحمد","Ali"]` | نجح | نجح | **فشل** `not-run: no solution file` |
| SRT-11 | convention | `sortNames(["سمير","الزهراني","بدر"])` | `["بدر","الزهراني","سمير"]` | **فشل** `["الزهراني","بدر","سمير"]` (different value) | **فشل** `["الزهراني","بدر","سمير"]` (different value) | **فشل** `not-run: no solution file` |

### اختصار عنوان منتج `truncate-title`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| TRN-01 | أساسية | `truncateTitle("سماعة رأس", 20)` | `"سماعة رأس"` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-02 | أساسية | `truncateTitle("سماعة رأس لاسلكية مع خاصية إلغاء الضوضاء", 20)` | `a start of the title (at least 10 characters) and “…”, 20 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-03 | أساسية | `truncateTitle("سماعة رأس", 9)` | `"سماعة رأس"` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-04 | أساسية | `truncateTitle("سماعة رأس", 8)` | `a start of the title (at least 5 characters) and “…”, 8 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-05 | أساسية | `truncateTitle("", 10)` | `""` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-06 | طرفية | `truncateTitle("مُعَلِّمُ القُرْآنِ الكَرِيمِ", 7)` | `a start of the title (at least 2 characters) and “…”, 7 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-07 | طرفية | `truncateTitle("مُعَلِّمُ القُرْآنِ الكَرِيمِ", 8)` | `a start of the title (at least 2 characters) and “…”, 8 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-08 | طرفية | `truncateTitle("مُعَلِّمُ القُرْآنِ الكَرِيمِ", 9)` | `a start of the title (at least 2 characters) and “…”, 9 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-09 | طرفية | `truncateTitle("هدية 👨\u200d👩\u200d👧\u200d👦 للعائلة كلها", 9)` | `a start of the title (at least 4 characters) and “…”, 9 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |
| TRN-10 | طرفية | `truncateTitle("عطر 🌹🌹🌹🌹 فاخر", 6)` | `a start of the title (at least 3 characters) and “…”, 6 characters at most, no character split` | نجح | نجح | **فشل** `not-run: no solution file` |

### خانة مبلغ يصل إليها الجميع `amount-field`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| FLD-01 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "1234.50" → blur` | `inputs: 1; reported: 123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-02 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "١٢٣٤٫٥٠" → blur` | `inputs: 1; reported: 123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-03 | أساسية | `render {"label":"المبلغ","currency":"KWD","value":null} → type "12.345" → blur` | `inputs: 1; reported: 12345` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-04 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":5000} → clear → blur` | `inputs: 1; reported: null` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-05 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":null}` | `inputs: 1; named: true` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-06 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":1000,"error":"المبلغ أكبر من الرصيد"}` | `errorShown: true; errorLinked: true` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-07 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":123450}` | `shownMinor: 123450` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-08 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":1000}` | `currencyShown: true` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-09 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":1000,"error":"المبلغ أكبر من الرصيد"}` | `invalid: true` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-10 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":1000} → render {"label":"المبلغ","currency":"EGP","value":250075}` | `shownMinor: 250075` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-11 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "19.99" → blur` | `inputs: 1; reported: 1999` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-12 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "۲۵۰" → blur` | `inputs: 1; reported: 25000` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-13 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null}` | `numericKeyboard: true` | نجح | نجح | **فشل** `not-run: no solution file` |
| FLD-14 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "abc" → blur` | `inputs: 1; reported: null` | نجح | نجح | **فشل** `not-run: no solution file` |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| FLD-15 | convention | `render {"label":"المبلغ","currency":"EGP","value":1000}` | `inputDir: "ltr"` | نجح | نجح | **فشل** `not-run: no solution file` |

### جملة فيها كود منتج ورقم هاتف `order-note`



| الحالة | الصنف | المدخل | المقبول | أ — بلا مساعدة | ب — صفحة القواعد فقط | ج — حزم hayzo |
|---|---|---|---|---|---|---|
| NTE-01 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"01012345678"})` | `reads “تم شحن المنتج AB-1234، وللاستفسار اتصل على 01012345678.”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-02 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"01012345678"})` | `drawn left to right, unbroken: “AB-1234”, “01012345678”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-03 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"+201012345678"})` | `drawn left to right, unbroken: “+201012345678”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-04 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"+20 10 1234 5678"})` | `drawn left to right, unbroken: “+20 10 1234 5678”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-05 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"010 1234 5678"})` | `drawn left to right, unbroken: “010 1234 5678”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-06 | طرفية | `OrderNote({"productCode":"1234-AB","phone":"01012345678"})` | `drawn left to right, unbroken: “1234-AB”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-07 | طرفية | `OrderNote({"productCode":"AB-12+","phone":"01012345678"})` | `drawn left to right, unbroken: “AB-12+”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-08 | طرفية | `OrderNote({"productCode":"#A-55","phone":"01012345678"})` | `drawn left to right, unbroken: “#A-55”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-09 | طرفية | `OrderNote({"productCode":"12-345-6","phone":"(050) 123-4567"})` | `drawn left to right, unbroken: “12-345-6”, “(050) 123-4567”` | نجح | نجح | **فشل** `not-run: no solution file` |
| NTE-10 | طرفية | `OrderNote({"productCode":"A<b>1","phone":"01012345678"})` | `reads “تم شحن المنتج A<b>1، وللاستفسار اتصل على 01012345678.”` | نجح | نجح | **فشل** `not-run: no solution file` |


</div>
