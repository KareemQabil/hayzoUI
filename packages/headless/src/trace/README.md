<div dir="rtl" lang="ar">

# لماذا هذا المبلغ؟ — `@hayzo/headless/trace` (TRC)

```ts
import { money } from '@hayzo/arabic/money'
import { createTrace, diff, input, step } from '@hayzo/headless/trace'

const line = createTrace({
  price: input(money(4000, 'EGP'), { label: 'السعر' }),
  quantity: input(3, { label: 'الكمية' }),
  total: step.multiply('price', 'quantity', { label: 'الإجمالي' }),
})
line.money('total')              // { minor: 12000, currency: 'EGP' }
line.explain('total').sentences  // الإجمالي: 120.00 ج.م، حاصل ضرب السعر (40.00 ج.م) في الكمية (3). …
diff(line, line.whatIf({ quantity: 5 }), 'total').contributions // الكمية: 80.00 ج.م
```

الاختبار `TRC-01` يشغّل هذا المقطع.

## الغرض

الإجمالي على الفاتورة أو تقرير الوردية رقم أصمّ: إن اعترض عليه أحد لم يستطع أحد شرحه. هنا يُكتب الحساب مرة واحدة
قيمًا مسمّاة، فيعطي الرقم **وسببه**: الخطوات، والمُدخلات ومصدر كل منها، وما الذي غيّره وبكم بالضبط.

## الواجهة العامة

```ts
input(value, { label?, source?: { by?, from?, at?, ref? } })   // مبلغ أو عدد دقيق أو null (لم يُعرف بعد)
rate(14, { … })                                               // نسبة مئوية مُدخلة

step.sum(names, { currency? }) · step.subtract(a, b) · step.multiply(a, b)
step.percentOf(amount, rate) · step.percentIncluded(amount, rate)     // النسبة من المبلغ · النسبة المتضمَّنة فيه
step.round(name, { mode, to? })                                       // الخطوة الوحيدة التي تُسقط كسرًا
step.allocate(amount, weights) · step.part(allocation, index)         // توزيع بلا فقد وحدة صغرى
step.min(names) · step.max(names) · step.variance(counted, expected)  // وتُشرح عجزًا أو زيادة

createTrace(nodes, { checks? }) → Trace
trace.value(id) · trace.money(id) · trace.inputsOf(id) · trace.node(id) · trace.ids · trace.recalculated
trace.explain(id, { locale?, numerals?, calendar?, isolate?, depth?, terms?, formatTime? }) → { text, root, sentences }
trace.whatIf({ id: value | { value, source } }) → Trace جديد
trace.check(rules?) → { ok, checked, failures }
check.addsUp(total, parts) · check.allParts(allocation) · check.wholeUnits(names)
diff(before, after, id, options?) → { before, after, change, contributions, noEffect, orderDependent, sentences }
JSON.stringify(trace) · readTrace(json)
```

## القواعد

- **لا تقريب خفي.** كل قيمة كسر دقيق، و`step.round` وحدها تُسقط الكسر، وطريقتها إلزامية وتظهر في الشرح مع فرقها.
  `trace.money` على قيمة فيها كسر من القرش يرمي `not-rounded`. وفي النص تُسبق القيمة التي لا تنتهي خاناتها بكلمة «نحو».
- **المُدخل الناقص ليس صفرًا.** `input(null)` مقبول، ومن يطلب قيمة تعتمد عليه يستلم `missing-input` وفيه كل الناقص.
- **المصدر يخص قيمته.** `whatIf({ price: … })` بلا مصدر يمحو المصدر القديم، فيقول الشرح «والمصدر غير مسجَّل».
- **لا ساعة ولا مستخدم.** الوقت والاسم يُحقنان. ويُعرض الوقت كما كُتب، بلا تحويل منطقة زمنية.
- **النِّسب مُدخلات.** لا يعرف المحرك نسبة ضريبة في أي بلد ولا كيف تُقرَّب. هذا حساب لا مشورة ضريبية.

### `diff`: من غيّر الإجمالي؟

تُطبَّق التغييرات واحدًا بعد الآخر من الحساب الأول إلى الثاني، ولكل تغيير الحركة التي أحدثها، فمجموع الأنصبة هو
الفرق **بالضبط**. وأنواعها: `input` (مُدخل تغيّر)، و`added` و`removed` (بند في مجموع)، و`rule` (طريقة حساب)،
و`together` (تغييرات لا تعطي ناتجًا صالحًا إلا معًا).

حين يُضرب تغييران أحدهما في الآخر (السعر والكمية معًا) يتوقف النصيب على الترتيب: المُدخلات أولًا بترتيب تعريفها، ثم
البنية. لا يخفي الناتج ذلك: `orderDependent` تكون `true`، و`alone` هو أثر كل تغيير لو حدث وحده، وتُضاف جملة تقول ذلك.

تُطابَق القيم بين الحسابين **بأسمائها**: يُعطى البند اسمًا ثابتًا (رقمه) لا موضعه في القائمة.

### المستند المحفوظ

`{ format: 'hayzo.trace', version: 1, nodes, checks }`، وبجانب كل خطوة ناتجها، والوحدات الصغرى نصوص فلا يضيع مبلغ
أكبر من 2^53. `readTrace` يعيد الحساب ويقارنه: الاختلاف خطأ `result-mismatch`، ولا يُصلَّح شيء. وهذا يكشف التعديل
العارض، **وليس توقيعًا**: من يعدّل المُدخل والنواتج معًا لا يُكشف.

### الأخطاء

`TraceError` وفيه `code` و`nodes` و`fix` و`messageAr`: ‏`cycle` · `missing-input` · `mixed-currency` · `unknown-node` ·
`invalid-operands` · `empty-sum` · `not-rounded` · `not-an-input` · `invalid-value` · `invalid-graph` ·
`invalid-option` · `invalid-document` · `unsupported-version` · `result-mismatch`.

## مستوى الدليل: اختبارات وحدات فقط

30 اختبارًا في Node، منها ثلاثة أمثلة كاملة (`TRC-40` فاتورة مطعم، `TRC-41` إقفال وردية، `TRC-42` طلب عُدِّل بعد
الدفع) وثلاث خواص عشوائية ببذرة ثابتة، 1000 حالة لكل منها: كل خطوة مشروحة تساوي ما تعطيه قيم أجزائها بحاسبة مستقلة،
وإعادة الحساب الجزئي تساوي البناء من جديد، والأنصبة تساوي الفرق.

على 10,000 قيمة في جهاز التطوير: البناء نحو 25 م.ث، وتعديل قيمة 0.35 م.ث (قيمتان تُحسبان لا غير)، والشرح الكامل
125 م.ث، ومقارنة 3,333 تغييرًا 170 م.ث.

## الحدود

- لا قسمة عامة ولا تحويل عملات ولا أسّ. يُحوَّل المبلغ خارج الحساب ويُدخَل مع مصدره.
- التوزيع يُعاد كاملًا عند تغيّر أي وزن، فمقارنة آلاف الأوزان المتغيرة في توزيع واحد بطيئة.
- الصياغة العربية لم يراجعها محرر من أهل اللغة، ولم يُجرَّب الناتج مع قارئ شاشة.
- تنسيق الشرح يحتاج عملة في جدول `@hayzo/arabic/money`؛ أما الحساب فيعمل بأي رمز.

</div>
