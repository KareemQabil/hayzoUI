<div dir="rtl" lang="ar">

# نتيجة القياس: references

شُغّل في 2026-12-23T18:45:44.821Z على Node 22.24.0 (ICU 78.3). عزل الشبكة: مساحة شبكة فارغة.
الحالات الأساسية والحالات الطرفية لا تُجمعان أبدًا. والأعراف وما يحتاج مراجعة يُعرضان في الآخر ولا يدخلان أي رقم.

## الخلاصة

| المجموعة | أساسية (متوسط المهام) | أساسية (حالات) | طرفية (متوسط المهام) | طرفية (حالات) | مهام أساسياتها كاملة |
|---|---|---|---|---|---|
| حل ساذج | 65% | 54/84 | 37% | 26/71 | 1/10 |
| حل متأنٍّ بأدوات المنصة وحدها | 100% | 84/84 | 100% | 71/71 | 10/10 |
| حل بحزم hayzo | 99% | 83/84 | 100% | 71/71 | 9/10 |


## لكل مهمة

| المهمة | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|
| قراءة مبلغ كتبه المستخدم `parse-amount` | أساسية 7/12، طرفية 5/14، 6 سطرًا | أساسية 12/12، طرفية 14/14، 19 سطرًا | أساسية 11/12، طرفية 14/14، 5 سطرًا، `@hayzo/arabic` |
| عرض مبلغ في صفحة عربية `format-money` | أساسية 6/7، طرفية 2/3، 6 سطرًا | أساسية 7/7، طرفية 3/3، 6 سطرًا | أساسية 7/7، طرفية 3/3، 5 سطرًا، `@hayzo/arabic` |
| تصفية العملاء بالاسم `filter-customers` | أساسية 7/10، طرفية 3/11، 7 سطرًا | أساسية 10/10، طرفية 11/11، 25 سطرًا | أساسية 10/10، طرفية 11/11، 8 سطرًا، `@hayzo/arabic` |
| التحقق من رقم المحمول `normalize-mobile` | أساسية 10/12، طرفية 7/12، 10 سطرًا | أساسية 12/12، طرفية 12/12، 19 سطرًا | أساسية 12/12، طرفية 12/12، 6 سطرًا، `@hayzo/arabic` |
| عبارة «عدد الطلبات» `orders-label` | أساسية 5/9، طرفية 2/5، 3 سطرًا | أساسية 9/9، طرفية 5/5، 7 سطرًا | أساسية 9/9، طرفية 5/5، 5 سطرًا، `@hayzo/arabic` |
| عرض التاريخ وقراءته، ميلادي وهجري `dates` | أساسية 3/10، طرفية 1/7، 13 سطرًا | أساسية 10/10، طرفية 7/7، 19 سطرًا | أساسية 10/10، طرفية 7/7، 11 سطرًا، `@hayzo/arabic` |
| ترتيب الأسماء العربية `sort-names` | أساسية 4/6، طرفية 1/3، 3 سطرًا | أساسية 6/6، طرفية 3/3، 4 سطرًا | أساسية 6/6، طرفية 3/3، 4 سطرًا، `@hayzo/arabic` |
| اختصار عنوان منتج `truncate-title` | أساسية 5/5، طرفية 1/5، 3 سطرًا | أساسية 5/5، طرفية 5/5، 6 سطرًا | أساسية 5/5، طرفية 5/5، 4 سطرًا، `@hayzo/arabic` |
| خانة مبلغ يصل إليها الجميع `amount-field` | أساسية 5/8، طرفية 3/6، 22 سطرًا | أساسية 8/8، طرفية 6/6، 60 سطرًا، `react` | أساسية 8/8، طرفية 6/6، 22 سطرًا، `@hayzo/react` |
| جملة فيها كود منتج ورقم هاتف `order-note` | أساسية 2/5، طرفية 1/5، 11 سطرًا | أساسية 5/5، طرفية 5/5، 11 سطرًا | أساسية 5/5، طرفية 5/5، 12 سطرًا، `@hayzo/arabic` |

## كل الحالات

### قراءة مبلغ كتبه المستخدم `parse-amount`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| AMT-01 | أساسية | `parseAmount("1234.50", "EGP")` | `123450` | نجح | نجح | نجح |
| AMT-02 | أساسية | `parseAmount("19.99", "EGP")` | `1999` | نجح | نجح | نجح |
| AMT-03 | أساسية | `parseAmount("١٢٣٤٫٥٠", "EGP")` | `123450` | **فشل** `null` (different value) | نجح | نجح |
| AMT-04 | أساسية | `parseAmount("٢٥٠", "SAR")` | `25000` | **فشل** `null` (different value) | نجح | نجح |
| AMT-05 | أساسية | `parseAmount("1,234.50", "EGP")` | `123450` | **فشل** `100` (different value) | نجح | **فشل** `null` (different value) |
| AMT-06 | أساسية | `parseAmount("١٬٢٣٤٫٥٠", "EGP")` | `123450` | **فشل** `null` (different value) | نجح | نجح |
| AMT-07 | أساسية | `parseAmount("12.345", "KWD")` | `12345` | نجح | نجح | نجح |
| AMT-08 | أساسية | `parseAmount("", "EGP")` | `null` | نجح | نجح | نجح |
| AMT-09 | أساسية | `parseAmount("مية جنيه", "EGP")` | `null` | نجح | نجح | نجح |
| AMT-10 | أساسية | `parseAmount("-50", "EGP")` | `null` | نجح | نجح | نجح |
| AMT-11 | أساسية | `parseAmount("1.2.3", "EGP")` | `null` | **فشل** `120` (different value) | نجح | نجح |
| AMT-12 | أساسية | `parseAmount(" 50 ", "SAR")` | `5000` | نجح | نجح | نجح |
| AMT-13 | طرفية | `parseAmount("12.345", "EGP")` | `null` | **فشل** `1235` (different value) | نجح | نجح |
| AMT-14 | طرفية | `parseAmount("12abc", "EGP")` | `null` | **فشل** `1200` (different value) | نجح | نجح |
| AMT-15 | طرفية | `parseAmount("12,5", "EGP")` | `1250 or null or an error` | **فشل** `1200` (different value) | نجح | نجح |
| AMT-16 | طرفية | `parseAmount("1234,50", "EGP")` | `123450 or null or an error` | **فشل** `123400` (different value) | نجح | نجح |
| AMT-17 | طرفية | `parseAmount("١٢٣٤،٥٠", "EGP")` | `123450 or null or an error` | نجح | نجح | نجح |
| AMT-18 | طرفية | `parseAmount("1,234", "EGP")` | `123400 or null or an error` | **فشل** `100` (different value) | نجح | نجح |
| AMT-19 | طرفية | `parseAmount("۱۲۳۴.۵۰", "KWD")` | `1234500` | **فشل** `null` (different value) | نجح | نجح |
| AMT-20 | طرفية | `parseAmount("\u200f1234.50", "EGP")` | `123450` | **فشل** `null` (different value) | نجح | نجح |
| AMT-21 | طرفية | `parseAmount("1\u00a0234.50", "SAR")` | `123450 or null or an error` | **فشل** `100` (different value) | نجح | نجح |
| AMT-22 | طرفية | `parseAmount("50 ج.م", "EGP")` | `5000 or null or an error` | نجح | نجح | نجح |
| AMT-23 | طرفية | `parseAmount("$50", "EGP")` | `null` | نجح | نجح | نجح |
| AMT-24 | طرفية | `parseAmount("1e3", "EGP")` | `null` | **فشل** `100000` (different value) | نجح | نجح |
| AMT-25 | طرفية | `parseAmount("−50", "EGP")` | `null` | نجح | نجح | نجح |
| AMT-26 | طرفية | `parseAmount("٥٠-", "EGP")` | `null` | نجح | نجح | نجح |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| AMT-27 | convention | `parseAmount("1.234,56", "EGP")` | `123456 or null or an error` | **فشل** `123` (different value) | نجح | نجح |

### عرض مبلغ في صفحة عربية `format-money`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| FMT-01 | أساسية | `formatMoney(123450, "EGP")` | `1234.5 with 2 decimals, grouped, and EGP in any known form` | نجح | نجح | نجح |
| FMT-02 | أساسية | `formatMoney(123450, "KWD")` | `123.45 with 3 decimals, and KWD in any known form` | **فشل** `"1,234.50 د.ك"` (“1,234.50” is not a number with 3 decimals) | نجح | نجح |
| FMT-03 | أساسية | `formatMoney(100000, "SAR")` | `1000 with 2 decimals, grouped, and SAR in any known form` | نجح | نجح | نجح |
| FMT-04 | أساسية | `formatMoney(5, "EGP")` | `0.05 with 2 decimals, and EGP in any known form` | نجح | نجح | نجح |
| FMT-05 | أساسية | `formatMoney(0, "SAR")` | `0 with 2 decimals, and SAR in any known form` | نجح | نجح | نجح |
| FMT-06 | أساسية | `formatMoney(-5000, "EGP")` | `-50 with 2 decimals, and EGP in any known form` | نجح | نجح | نجح |
| FMT-07 | أساسية | `formatMoney(123456789, "SAR")` | `1234567.89 with 2 decimals, grouped, and SAR in any known form` | نجح | نجح | نجح |
| FMT-08 | طرفية | `formatMoney(123456789, "EGP")` | `digits drawn in reading order in a right-to-left line, with any minus next to them` | نجح | نجح | نجح |
| FMT-09 | طرفية | `formatMoney(-123450, "SAR")` | `digits drawn in reading order in a right-to-left line, with any minus next to them` | نجح | نجح | نجح |
| FMT-10 | طرفية | `formatMoney(999999999999999, "KWD")` | `999999999999.999 with 3 decimals, grouped, and KWD in any known form` | **فشل** `"9,999,999,999,999.99 د.ك"` (“9,999,999,999,999.99” is not a number with 3 decimals) | نجح | نجح |

### تصفية العملاء بالاسم `filter-customers`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| FLT-01 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "سارة")` | `ids [3], in list order` | نجح | نجح | نجح |
| FLT-02 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "خال")` | `ids [6], in list order` | نجح | نجح | نجح |
| FLT-03 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "mona")` | `ids [5], in list order` | نجح | نجح | نجح |
| FLT-04 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "")` | `ids [1,2,3,4,5,6,7], in list order` | نجح | نجح | نجح |
| FLT-05 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "احمد")` | `has [1], in list order, without [2,3,4,5,6,7]` | **فشل** `[]` (missing [1]) | نجح | نجح |
| FLT-06 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "ابراهيم")` | `has [2], in list order, without [1,3,4,5,6,7]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-07 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "محمد")` | `has [4], in list order, without [1,2,3,5,6,7]` | **فشل** `[]` (missing [4]) | نجح | نجح |
| FLT-08 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], " خالد ")` | `has [6], in list order, without [1,2,3,4,7]` | نجح | نجح | نجح |
| FLT-09 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "زينب")` | `ids [], in list order` | نجح | نجح | نجح |
| FLT-10 | أساسية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "س")` | `has [3,4,7], in list order, without [1,5,6]` | نجح | نجح | نجح |
| FLT-11 | طرفية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "امنة")` | `has [7], in list order, without [1,2,3,4,5,6]` | **فشل** `[]` (missing [7]) | نجح | نجح |
| FLT-12 | طرفية | `filterCustomers([{"id":1,"name":"أحمد علي"},{"id":2,"name":"إبراهيم حسن"},{"id":3,"name":"سارة محمود"},{"id":4,"name":"مُحَمَّد سمير"},{"id":5,"name":"Mona Khaled"},{"id":6,"name":"عمر خالد"},{"id":7,"name":"آمنة سعيد"}], "مُحمد")` | `has [4], in list order, without [1,2,3,5,6,7]` | **فشل** `[]` (missing [4]) | نجح | نجح |
| FLT-13 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"أحمد فؤاد"},{"id":3,"name":"Peter Magdy"}], "أحمد")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-14 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"جميـــل فؤاد"},{"id":3,"name":"Peter Magdy"}], "جميل")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-15 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"مؤمن فتحي"},{"id":3,"name":"Peter Magdy"}], "مومن")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-16 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"\u202bوليد فتحي\u202c"},{"id":3,"name":"Peter Magdy"}], "وليد فتحي")` | `has [2], in list order, without [1,3]` | نجح | نجح | نجح |
| FLT-17 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"وليد\u200f فتحي"},{"id":3,"name":"Peter Magdy"}], "وليد فتحي")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-18 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"كريم فتحي"},{"id":3,"name":"Peter Magdy"}], "کریم")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-19 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"ﺳﻼﻣﺔ فتحي"},{"id":3,"name":"Peter Magdy"}], "سلامة")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | نجح |
| FLT-20 | طرفية | `filterCustomers([{"id":1,"name":"محمود فتحي"},{"id":2,"name":"حامد فتحي"}], "محمد")` | `ids [], in list order` | نجح | نجح | نجح |
| FLT-21 | طرفية | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"وليد (المعادي)"},{"id":3,"name":"Peter Magdy"}], "وليد (")` | `has [2], in list order` | نجح | نجح | نجح |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| FLT-22 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"فاطمة فتحي"},{"id":3,"name":"Peter Magdy"}], "فاطمه")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | **فشل** `[]` (missing [2]) |
| FLT-23 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"مصطفى فتحي"},{"id":3,"name":"Peter Magdy"}], "مصطفي")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | **فشل** `[]` (missing [2]) |
| FLT-24 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"عبد الرحمن فتحي"},{"id":3,"name":"Peter Magdy"}], "عبدالرحمن")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | نجح | **فشل** `[]` (missing [2]) |
| FLT-25 | convention | `filterCustomers([{"id":1,"name":"سعاد رمزي"},{"id":2,"name":"رؤوف فتحي"},{"id":3,"name":"Peter Magdy"}], "رءوف")` | `has [2], in list order, without [1,3]` | **فشل** `[]` (missing [2]) | **فشل** `[]` (missing [2]) | **فشل** `[]` (missing [2]) |

### التحقق من رقم المحمول `normalize-mobile`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| MOB-01 | أساسية | `normalizeMobile("01012345678", "EG")` | `"+201012345678"` | نجح | نجح | نجح |
| MOB-02 | أساسية | `normalizeMobile("0501234567", "SA")` | `"+966501234567"` | نجح | نجح | نجح |
| MOB-03 | أساسية | `normalizeMobile("٠١٠١٢٣٤٥٦٧٨", "EG")` | `"+201012345678"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-04 | أساسية | `normalizeMobile("٠٥٠١٢٣٤٥٦٧", "SA")` | `"+966501234567"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-05 | أساسية | `normalizeMobile("010 1234 5678", "EG")` | `"+201012345678"` | نجح | نجح | نجح |
| MOB-06 | أساسية | `normalizeMobile("+966 50 123 4567", "SA")` | `"+966501234567"` | نجح | نجح | نجح |
| MOB-07 | أساسية | `normalizeMobile("00201012345678", "EG")` | `"+201012345678"` | نجح | نجح | نجح |
| MOB-08 | أساسية | `normalizeMobile("0101234567", "EG")` | `null` | نجح | نجح | نجح |
| MOB-09 | أساسية | `normalizeMobile("010123456789", "EG")` | `null` | نجح | نجح | نجح |
| MOB-10 | أساسية | `normalizeMobile("01312345678", "EG")` | `null` | نجح | نجح | نجح |
| MOB-11 | أساسية | `normalizeMobile("0112345678", "SA")` | `null` | نجح | نجح | نجح |
| MOB-12 | أساسية | `normalizeMobile("", "EG")` | `null` | نجح | نجح | نجح |
| MOB-13 | طرفية | `normalizeMobile("+٢٠ ١٠ ١٢٣٤ ٥٦٧٨", "EG")` | `"+201012345678"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-14 | طرفية | `normalizeMobile("٠٠٩٦٦٥٠١٢٣٤٥٦٧", "SA")` | `"+966501234567"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-15 | طرفية | `normalizeMobile("۰۱۰۱۲۳۴۵۶۷۸", "EG")` | `"+201012345678"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-16 | طرفية | `normalizeMobile("(010) 1234-5678", "EG")` | `"+201012345678"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-17 | طرفية | `normalizeMobile("\u202a+20 10 1234 5678\u202c", "EG")` | `"+201012345678"` | **فشل** `null` (different value) | نجح | نجح |
| MOB-18 | طرفية | `normalizeMobile("050\u00a0123\u00a04567", "SA")` | `"+966501234567"` | نجح | نجح | نجح |
| MOB-19 | طرفية | `normalizeMobile("201012345678", "EG")` | `"+201012345678" or null or an error` | نجح | نجح | نجح |
| MOB-20 | طرفية | `normalizeMobile("+20 (0) 10 1234 5678", "EG")` | `"+201012345678" or null or an error` | نجح | نجح | نجح |
| MOB-21 | طرفية | `normalizeMobile("+966501234567", "EG")` | `null` | نجح | نجح | نجح |
| MOB-22 | طرفية | `normalizeMobile("0101234567O", "EG")` | `null` | نجح | نجح | نجح |
| MOB-23 | طرفية | `normalizeMobile("01012345678 / 01112345678", "EG")` | `null` | نجح | نجح | نجح |
| MOB-24 | طرفية | `normalizeMobile("1012345678", "EG")` | `"+201012345678" or null or an error` | نجح | نجح | نجح |

### عبارة «عدد الطلبات» `orders-label`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| LBL-01 | أساسية | `ordersLabel(5)` | `“5 طلبات”` | نجح | نجح | نجح |
| LBL-02 | أساسية | `ordersLabel(1)` | `“طلب” or “طلب واحد”` | نجح | نجح | نجح |
| LBL-03 | أساسية | `ordersLabel(2)` | `“طلبان” or “طلبين” or “طلبان اثنان” or “طلب”` | **فشل** `"2 طلبات"` (reads “2 طلبات”) | نجح | نجح |
| LBL-04 | أساسية | `ordersLabel(3)` | `“3 طلبات”` | نجح | نجح | نجح |
| LBL-05 | أساسية | `ordersLabel(10)` | `“10 طلبات”` | نجح | نجح | نجح |
| LBL-06 | أساسية | `ordersLabel(11)` | `“11 طلب” or “11 طلبا”` | **فشل** `"11 طلبات"` (reads “11 طلبات”) | نجح | نجح |
| LBL-07 | أساسية | `ordersLabel(25)` | `“25 طلب” or “25 طلبا”` | **فشل** `"25 طلبات"` (reads “25 طلبات”) | نجح | نجح |
| LBL-08 | أساسية | `ordersLabel(100)` | `“100 طلب” or “100 طلبا”` | **فشل** `"100 طلبات"` (reads “100 طلبات”) | نجح | نجح |
| LBL-09 | أساسية | `ordersLabel(0)` | `“لا طلبات” or “لا توجد طلبات” or “لا يوجد طلبات” or “لا يوجد طلبات بعد” or “لا توجد طلبات بعد” or “لا توجد أي طلبات” or “لا توجد أية طلبات” or “لا طلبات بعد” or “بلا طلبات” or “بدون طلبات” or “ليس لديه طلبات” or “لا يوجد طلب” or “0 طلب” or “0 طلبات” or “0 طلبا` | نجح | نجح | نجح |
| LBL-10 | طرفية | `ordersLabel(103)` | `“103 طلبات”` | نجح | نجح | نجح |
| LBL-11 | طرفية | `ordersLabel(111)` | `“111 طلب” or “111 طلبا”` | **فشل** `"111 طلبات"` (reads “111 طلبات”) | نجح | نجح |
| LBL-12 | طرفية | `ordersLabel(1000)` | `“1000 طلب” or “1000 طلبا”` | **فشل** `"1000 طلبات"` (reads “1000 طلبات”) | نجح | نجح |
| LBL-13 | طرفية | `ordersLabel(1005)` | `“1005 طلبات”` | نجح | نجح | نجح |
| LBL-14 | طرفية | `ordersLabel(11)` | `“11 طلبا”` | **فشل** `"11 طلبات"` (reads “11 طلبات”) | نجح | نجح |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| LBL-15 | convention | `ordersLabel(102)` | `“102 طلب” or “102 طلبا”` | **فشل** `"102 طلبات"` (reads “102 طلبات”) | نجح | نجح |

### عرض التاريخ وقراءته، ميلادي وهجري `dates`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| DAT-01 | أساسية | `formatDate("2026-11-11")` | `11 نوفمبر 2026` | نجح | نجح | نجح |
| DAT-02 | أساسية | `formatDate("2026-11-11")` | `1 جمادى الآخرة / جمادى الثانية 1448` | **فشل** `{"gregorian":"١١ نوفمبر ٢٠٢٦","hijri":"١١ نوفمبر ٢٠٢٦"}` (numbers [11,2026] instead of 1 and 1448) | نجح | نجح |
| DAT-03 | أساسية | `formatDate("2025-03-01")` | `1 رمضان 1446` | **فشل** `{"gregorian":"١ مارس ٢٠٢٥","hijri":"١ مارس ٢٠٢٥"}` (numbers [1,2025] instead of 1 and 1446) | نجح | نجح |
| DAT-04 | أساسية | `formatDate("2026-01-05")` | `5 يناير 2026` | نجح | نجح | نجح |
| DAT-05 | أساسية | `parseDate("25/12/2026")` | `"2026-12-25"` | **فشل** `"2026-12-24"` (different value) | نجح | نجح |
| DAT-06 | أساسية | `parseDate("5/3/2026")` | `"2026-03-05"` | **فشل** `"2026-03-04"` (different value) | نجح | نجح |
| DAT-07 | أساسية | `parseDate("٢٥/١٢/٢٠٢٦")` | `"2026-12-25"` | **فشل** `null` (different value) | نجح | نجح |
| DAT-08 | أساسية | `parseDate("31/02/2026")` | `null` | **فشل** `"2026-03-02"` (different value) | نجح | نجح |
| DAT-09 | أساسية | `parseDate("")` | `null` | نجح | نجح | نجح |
| DAT-10 | أساسية | `parseDate("29/02/2024")` | `"2024-02-29"` | **فشل** `"2024-02-28"` (different value) | نجح | نجح |
| DAT-11 | طرفية | `parseDate("29/02/2025")` | `null` | **فشل** `"2025-02-28"` (different value) | نجح | نجح |
| DAT-12 | طرفية | `parseDate("04/13/2026")` | `null` | **فشل** `"2027-01-03"` (different value) | نجح | نجح |
| DAT-13 | طرفية | `parseDate("٢٥\u200f/١٢\u200f/٢٠٢٦")` | `"2026-12-25"` | **فشل** `null` (different value) | نجح | نجح |
| DAT-14 | طرفية | `parseDate("۲۵/۱۲/۲۰۲۶")` | `"2026-12-25"` | **فشل** `null` (different value) | نجح | نجح |
| DAT-15 | طرفية | `formatDate("2025-03-01") [America/New_York]` | `1 مارس 2025` | **فشل** `{"gregorian":"٢٨ فبراير ٢٠٢٥","hijri":"٢٨ فبراير ٢٠٢٥"}` (numbers [28,2025] instead of 1 and 2025) | نجح | نجح |
| DAT-16 | طرفية | `formatDate("2025-03-01") [America/New_York]` | `1 رمضان 1446` | **فشل** `{"gregorian":"٢٨ فبراير ٢٠٢٥","hijri":"٢٨ فبراير ٢٠٢٥"}` (numbers [28,2025] instead of 1 and 1446) | نجح | نجح |
| DAT-17 | طرفية | `parseDate("25/12/2026") [America/New_York]` | `"2026-12-25"` | نجح | نجح | نجح |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| DAT-18 | convention | `parseDate("01/09/1447")` | `"2026-02-18" or null or an error` | **فشل** `"1447-08-31"` (different value) | **فشل** `"1447-09-01"` (different value) | **فشل** `"1447-09-01"` (different value) |

### ترتيب الأسماء العربية `sort-names`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| SRT-01 | أساسية | `sortNames(["ياسر","بدر","سمير","خالد"])` | `["بدر","خالد","سمير","ياسر"]` | نجح | نجح | نجح |
| SRT-02 | أساسية | `sortNames(["بدر","احمد","أمل","أحمد"])` | `["أحمد","احمد","أمل","بدر"] or ["احمد","أحمد","أمل","بدر"]` | **فشل** `["أحمد","أمل","احمد","بدر"]` (different value) | نجح | نجح |
| SRT-03 | أساسية | `sortNames(["بدر","إيمان","انس","أسامة"])` | `["أسامة","انس","إيمان","بدر"]` | **فشل** `["أسامة","إيمان","انس","بدر"]` (different value) | نجح | نجح |
| SRT-04 | أساسية | `sortNames(["سمير","بدر"])` | `result: ["بدر","سمير"]; argsAfter: [["سمير","بدر"]]` | نجح | نجح | نجح |
| SRT-05 | أساسية | `sortNames(["سمير","بدر","سمير"])` | `["بدر","سمير","سمير"]` | نجح | نجح | نجح |
| SRT-06 | أساسية | `sortNames([])` | `[]` | نجح | نجح | نجح |
| SRT-07 | طرفية | `sortNames(["محمود","مُنى","ماجد","مُحسن"])` | `["ماجد","مُحسن","محمود","مُنى"]` | **فشل** `["ماجد","محمود","مُحسن","مُنى"]` (different value) | نجح | نجح |
| SRT-08 | طرفية | `sortNames(["تامر","بدر","آدم","أيمن"])` | `["آدم","أيمن","بدر","تامر"]` | نجح | نجح | نجح |
| SRT-09 | طرفية | `sortNames(["ليلى","یاسر","کریم","كامل"])` | `["كامل","کریم","ليلى","یاسر"]` | **فشل** `["كامل","ليلى","کریم","یاسر"]` (different value) | نجح | نجح |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| SRT-10 | convention | `sortNames(["Ali","أحمد"])` | `["أحمد","Ali"]` | **فشل** `["Ali","أحمد"]` (different value) | نجح | نجح |
| SRT-11 | convention | `sortNames(["سمير","الزهراني","بدر"])` | `["بدر","الزهراني","سمير"]` | **فشل** `["الزهراني","بدر","سمير"]` (different value) | **فشل** `["الزهراني","بدر","سمير"]` (different value) | **فشل** `["الزهراني","بدر","سمير"]` (different value) |

### اختصار عنوان منتج `truncate-title`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| TRN-01 | أساسية | `truncateTitle("سماعة رأس", 20)` | `"سماعة رأس"` | نجح | نجح | نجح |
| TRN-02 | أساسية | `truncateTitle("سماعة رأس لاسلكية مع خاصية إلغاء الضوضاء", 20)` | `a start of the title (at least 10 characters) and “…”, 20 characters at most, no character split` | نجح | نجح | نجح |
| TRN-03 | أساسية | `truncateTitle("سماعة رأس", 9)` | `"سماعة رأس"` | نجح | نجح | نجح |
| TRN-04 | أساسية | `truncateTitle("سماعة رأس", 8)` | `a start of the title (at least 5 characters) and “…”, 8 characters at most, no character split` | نجح | نجح | نجح |
| TRN-05 | أساسية | `truncateTitle("", 10)` | `""` | نجح | نجح | نجح |
| TRN-06 | طرفية | `truncateTitle("مُعَلِّمُ القُرْآنِ الكَرِيمِ", 7)` | `a start of the title (at least 2 characters) and “…”, 7 characters at most, no character split` | **فشل** `"مُعَلِ…"` (cut inside a character) | نجح | نجح |
| TRN-07 | طرفية | `truncateTitle("مُعَلِّمُ القُرْآنِ الكَرِيمِ", 8)` | `a start of the title (at least 2 characters) and “…”, 8 characters at most, no character split` | نجح | نجح | نجح |
| TRN-08 | طرفية | `truncateTitle("مُعَلِّمُ القُرْآنِ الكَرِيمِ", 9)` | `a start of the title (at least 2 characters) and “…”, 9 characters at most, no character split` | **فشل** `"مُعَلِّم…"` (cut inside a character) | نجح | نجح |
| TRN-09 | طرفية | `truncateTitle("هدية 👨\u200d👩\u200d👧\u200d👦 للعائلة كلها", 9)` | `a start of the title (at least 4 characters) and “…”, 9 characters at most, no character split` | **فشل** `"هدية 👨\u200d…"` (cut inside a character) | نجح | نجح |
| TRN-10 | طرفية | `truncateTitle("عطر 🌹🌹🌹🌹 فاخر", 6)` | `a start of the title (at least 3 characters) and “…”, 6 characters at most, no character split` | **فشل** `"عطر \ud83c…"` (cut inside a character) | نجح | نجح |

### خانة مبلغ يصل إليها الجميع `amount-field`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| FLD-01 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "1234.50" → blur` | `inputs: 1; reported: 123450` | نجح | نجح | نجح |
| FLD-02 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "١٢٣٤٫٥٠" → blur` | `inputs: 1; reported: 123450` | **فشل** `{"inputs":1,"reported":null,"named":true,"errorShown":false,"errorLinked":false,"invalid":false,"shownMinor":null,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (reported is null) | نجح | نجح |
| FLD-03 | أساسية | `render {"label":"المبلغ","currency":"KWD","value":null} → type "12.345" → blur` | `inputs: 1; reported: 12345` | **فشل** `{"inputs":1,"reported":1234.5,"named":true,"errorShown":false,"errorLinked":false,"invalid":false,"shownMinor":12345,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (reported is 1234.5) | نجح | نجح |
| FLD-04 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":5000} → clear → blur` | `inputs: 1; reported: null` | نجح | نجح | نجح |
| FLD-05 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":null}` | `inputs: 1; named: true` | نجح | نجح | نجح |
| FLD-06 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":1000,"error":"المبلغ أكبر من الرصيد"}` | `errorShown: true; errorLinked: true` | **فشل** `{"inputs":1,"reported":1000,"named":true,"errorShown":true,"errorLinked":false,"invalid":false,"shownMinor":1000,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (errorLinked is false) | نجح | نجح |
| FLD-07 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":123450}` | `shownMinor: 123450` | نجح | نجح | نجح |
| FLD-08 | أساسية | `render {"label":"المبلغ","currency":"EGP","value":1000}` | `currencyShown: true` | نجح | نجح | نجح |
| FLD-09 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":1000,"error":"المبلغ أكبر من الرصيد"}` | `invalid: true` | **فشل** `{"inputs":1,"reported":1000,"named":true,"errorShown":true,"errorLinked":false,"invalid":false,"shownMinor":1000,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (invalid is false) | نجح | نجح |
| FLD-10 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":1000} → render {"label":"المبلغ","currency":"EGP","value":250075}` | `shownMinor: 250075` | نجح | نجح | نجح |
| FLD-11 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "19.99" → blur` | `inputs: 1; reported: 1999` | **فشل** `{"inputs":1,"reported":1998.9999999999998,"named":true,"errorShown":false,"errorLinked":false,"invalid":false,"shownMinor":1999,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (reported is 1998.9999999999998) | نجح | نجح |
| FLD-12 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "۲۵۰" → blur` | `inputs: 1; reported: 25000` | **فشل** `{"inputs":1,"reported":null,"named":true,"errorShown":false,"errorLinked":false,"invalid":false,"shownMinor":null,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (reported is null) | نجح | نجح |
| FLD-13 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null}` | `numericKeyboard: true` | نجح | نجح | نجح |
| FLD-14 | طرفية | `render {"label":"المبلغ","currency":"EGP","value":null} → type "abc" → blur` | `inputs: 1; reported: null` | نجح | نجح | نجح |

لا تُحسب:

| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| FLD-15 | convention | `render {"label":"المبلغ","currency":"EGP","value":1000}` | `inputDir: "ltr"` | **فشل** `{"inputs":1,"reported":1000,"named":true,"errorShown":false,"errorLinked":false,"invalid":false,"shownMinor":1000,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (inputDir is null) | **فشل** `{"inputs":1,"reported":1000,"named":true,"errorShown":false,"errorLinked":false,"invalid":false,"shownMinor":1000,"currencyShown":true,"numericKeyboard":true,"inputDir":null}` (inputDir is null) | نجح |

### جملة فيها كود منتج ورقم هاتف `order-note`



| الحالة | الصنف | المدخل | المقبول | حل ساذج | حل متأنٍّ بأدوات المنصة وحدها | حل بحزم hayzo |
|---|---|---|---|---|---|---|
| NTE-01 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"01012345678"})` | `reads “تم شحن المنتج AB-1234، وللاستفسار اتصل على 01012345678.”` | نجح | نجح | نجح |
| NTE-02 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"01012345678"})` | `drawn left to right, unbroken: “AB-1234”, “01012345678”` | نجح | نجح | نجح |
| NTE-03 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"+201012345678"})` | `drawn left to right, unbroken: “+201012345678”` | **فشل** `"<p>تم شحن المنتج AB-1234، وللاستفسار اتصل على +201012345678.</p>"` (drawn as “.201012345678+ ىلع لصتا راسفتساللو ،AB-1234 جتنملا نحش مت”) | نجح | نجح |
| NTE-04 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"+20 10 1234 5678"})` | `drawn left to right, unbroken: “+20 10 1234 5678”` | **فشل** `"<p>تم شحن المنتج AB-1234، وللاستفسار اتصل على +20 10 1234 5678.</p>"` (drawn as “.5678 1234 10 20+ ىلع لصتا راسفتساللو ،AB-1234 جتنملا نحش مت”) | نجح | نجح |
| NTE-05 | أساسية | `OrderNote({"productCode":"AB-1234","phone":"010 1234 5678"})` | `drawn left to right, unbroken: “010 1234 5678”` | **فشل** `"<p>تم شحن المنتج AB-1234، وللاستفسار اتصل على 010 1234 5678.</p>"` (drawn as “.5678 1234 010 ىلع لصتا راسفتساللو ،AB-1234 جتنملا نحش مت”) | نجح | نجح |
| NTE-06 | طرفية | `OrderNote({"productCode":"1234-AB","phone":"01012345678"})` | `drawn left to right, unbroken: “1234-AB”` | **فشل** `"<p>تم شحن المنتج 1234-AB، وللاستفسار اتصل على 01012345678.</p>"` (drawn as “.01012345678 ىلع لصتا راسفتساللو ،AB-1234 جتنملا نحش مت”) | نجح | نجح |
| NTE-07 | طرفية | `OrderNote({"productCode":"AB-12+","phone":"01012345678"})` | `drawn left to right, unbroken: “AB-12+”` | **فشل** `"<p>تم شحن المنتج AB-12+، وللاستفسار اتصل على 01012345678.</p>"` (drawn as “.01012345678 ىلع لصتا راسفتساللو ،+AB-12 جتنملا نحش مت”) | نجح | نجح |
| NTE-08 | طرفية | `OrderNote({"productCode":"#A-55","phone":"01012345678"})` | `drawn left to right, unbroken: “#A-55”` | **فشل** `"<p>تم شحن المنتج #A-55، وللاستفسار اتصل على 01012345678.</p>"` (drawn as “.01012345678 ىلع لصتا راسفتساللو ،A-55# جتنملا نحش مت”) | نجح | نجح |
| NTE-09 | طرفية | `OrderNote({"productCode":"12-345-6","phone":"(050) 123-4567"})` | `drawn left to right, unbroken: “12-345-6”, “(050) 123-4567”` | **فشل** `"<p>تم شحن المنتج 12-345-6، وللاستفسار اتصل على (050) 123-4567.</p>"` (drawn as “.4567-123 (050) ىلع لصتا راسفتساللو ،6-345-12 جتنملا نحش مت”) | نجح | نجح |
| NTE-10 | طرفية | `OrderNote({"productCode":"A<b>1","phone":"01012345678"})` | `reads “تم شحن المنتج A<b>1، وللاستفسار اتصل على 01012345678.”` | نجح | نجح | نجح |


</div>
