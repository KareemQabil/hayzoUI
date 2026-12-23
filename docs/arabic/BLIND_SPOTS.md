# ما لا يلاحظه المطوّرون في العربية / Arabic blind spots

88 بندًا و355 زوج «إدخال ← متوقع». النسخة الآلية: [`blind-spots.cases.json`](./blind-spots.cases.json).

**توزيع البنود:** E الترميز والتطبيع (11)، T التشكيل (5)، H الهمزة والألف وأل (6)، D الأرقام (11)، G العدد والمعدود (10)، W الصياغة (10)، B الاتجاه المختلط (7)، I الكتابة والإدخال (6)، S الترتيب (5)، Y الطباعة (5)، N الأسماء (8)، X الأمان والهوية (4).

## كيف تُقرأ هذه الوثيقة / How to read this

- **الحالة** واحدة من ثلاث: حقيقة ثابتة، أو عرف إقليمي (إعداد)، أو اختيار أسلوبي (خيار). وحين يجتمع في البند حقيقة وتوصية، تصف الحالة الحقيقة، ويصرّح النص بأن الباقي توصية.
- **`needs review by a specialist`**: لا نزعم صحة نهائية قبل مراجعة لغوي.
- أسماء الدوال مثل `nfc` و`visual` أسماء عمليات للاختبار، وليست واجهة برمجية قائمة.
- النصوص في الجداول قيم JSON تُلصق في اختبار. المحارف الخفية وأشكال العرض مكتوبة بصيغة `\uXXXX`.
- **`visual({text, base})`**: الناتج قائمة قطع كما تُرى **من يسار الشاشة إلى يمينها**، ونص كل قطعة بترتيبه المنطقي. مثال: `["23","-","12"]` تعني أن 23 في أقصى اليسار. *Chunks are listed left to right as seen on screen; text inside a chunk is in logical order.*

### ما الذي نُفّذ / What was verified

- البيئة: Node 22.24، ICU 78.3، CLDR 48، Unicode 17. مخرجات `Intl` المذكورة بعبارة «نُفّذ» من هذه البيئة، وقد تختلف في متصفح أو إصدار آخر.
- نُفّذ 305 زوجًا، و50 زوجًا من المعرفة (معاجم وصياغات نحوية وقرارات تصميم) لم تُنفّذ.
- «دالة مرجعية» تعني دالة قصيرة كتبها مؤلف هذه الوثيقة لفحص الاتساق. نجاحها يثبت أن القاعدة قابلة للتنفيذ، ولا يثبت صحتها اللغوية.
- الترتيب المرئي محسوب بمكتبة `bidi-js` خارج المستودع، لا بلقطات من متصفح.
- لم يُختبر شيء على هاتف أو لوحة مفاتيح فعلية أو قارئ شاشة. ولم يمكن فتح مواقع W3C وUnicode من البيئة، فالإحالة إليها من المعرفة وبلا أرقام فقرات.

```js
// Node 22.24 / CLDR 48
parseInt('12٥')                                                    // 12
new Intl.NumberFormat('ar').resolvedOptions().numberingSystem      // 'latn'
new Intl.NumberFormat('ar-EG').resolvedOptions().numberingSystem   // 'arab'
new Intl.NumberFormat('ar-EG').format(-5) === '-٥'                 // false: starts with U+061C
new Intl.Collator('ar', { sensitivity: 'base' }).compare('ة', 'ت') // 0
new Intl.Collator('ar', { sensitivity: 'base' }).compare('ة', 'ه') // -1
/^[ا-ي ]+$/.test('أحمد')                                           // false
'أحمد آمن مؤمن'.normalize('NFD').replace(/\p{Mn}/gu, '')           // 'احمد امن مومن'
```

### المقايضة الأساسية: الاسترجاع والدقة / Recall vs precision

كل طيّ يجد نتائج أكثر ويخلط كلمات مختلفة. الحل ليس «الطيّ أو عدمه»، بل الطيّ عند الاسترجاع ثم الترتيب: المطابق حرفيًا، ثم المختلف في التشكيل، ثم المطويّ، ثم المستوى الضعيف (إسقاط `ء` أو `ال`).

*Fold to retrieve, then rank: exact, marks-only difference, folded, weak tier.*

| الطيّ | يجد | يخلط أيضًا |
|---|---|---|
| `أ إ آ ٱ → ا` | `أحمد` = `احمد` | `سأل` (استفهم) و`سال` (جرى)؛ `فأر` و`فار`؛ `قرآن` و`قران`؛ `ألم` و`آلم` |
| `ؤ → و` | `مؤمن` = `مومن` | `لؤم` و`لوم`؛ `يؤم` و`يوم` |
| `ئ → ي` | `فائز` = `فايز` | `بئر` و`بير` (صورة عامية للكلمة نفسها) |
| إسقاط `ء` | `شيء` = `شي` | `علاء` و`علا`؛ `هناء` و`هنا`؛ `ماء` و`ما` |
| `ى → ي` | `على` = `علي` بالعادة المصرية | `على` و`علي`؛ `منى` و`مني` |
| `ة → ه` | `فاطمة` = `فاطمه` | `كرة` و`كره`؛ `مكتبة` و`مكتبه`؛ `قصة` و`قصه` |
| حذف كل المسافات | `عبد الله` = `عبدالله` | `آل سعود` و`السعود` (مع طيّ الألف) |


## E — الترميز والتطبيع / encoding

### E1 · الهمزة المركّبة والمفكوكة / Precomposed vs decomposed hamza

- **ما يحدث:** `أ` قد تكون U+0623 أو U+0627 ثم U+0654، والشكل واحد على الشاشة. مثلها `آ` (U+0627 U+0653) و`إ` (U+0627 U+0655) و`ؤ` (U+0648 U+0654) و`ئ` (U+064A U+0654). التركيبان متكافئان قانونيًا، لكن `===` يراهما نصين مختلفين.
- **لماذا يفوت المطوّر:** لوحات المفاتيح المعتادة تنتج المركّب، فلا يظهر المفكوك إلا مع نص قادم من أداة تستخدم NFD.
- **الأثر:** فهرس فريد يقبل `أحمد` مرتين، وبحث صارم لا يجد السجل. والأسوأ: حذف علامات `\p{Mn}` بعد NFD يمحو الهمزة نفسها (انظر T3).
- **القاعدة:** طبّق NFC قبل أي مقارنة أو حذف علامات.
- **Rule (EN):** Normalise to NFC before comparing, indexing or removing marks.

**اختبار / Test** `nfc(input)`

| input | expected | note |
|---|---|---|
| `"ا\u0654حمد"` | `"أحمد"` |  |
| `"مو\u0654من"` | `"مؤمن"` |  |
| `"فاي\u0654ز"` | `"فائز"` |  |
| `"ا\u0653من"` | `"آمن"` |  |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #15 · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### E2 · همزة لا يصلحها NFC / Hamza sequences NFC does not compose

- **ما يحدث:** `ى` + U+0654 (أي U+0649 U+0654) و`ی` + U+0654 (U+06CC U+0654) يشبهان `ئ` في خطوط كثيرة، لكن لا يوجد لهما تركيب قانوني إلى U+0626، فيبقيان كما هما بعد NFC.
- **لماذا يفوت المطوّر:** الاعتقاد السائد أن NFC «يوحّد كل شيء».
- **الأثر:** `فائز` المكتوبة بهذه الطريقة لا تطابق `فائز` العادية، ثم يحوّلها حذف العلامات إلى `فاىز`.
- **القاعدة:** في مفتاح المطابقة فقط: حوّل U+0649 U+0654 وU+06CC U+0654 إلى U+0626. لا تغيّر النص المخزّن؛ قد يكون التسلسل مقصودًا في لغة أخرى.
- **Rule (EN):** In the matching key only, map U+0649 U+0654 and U+06CC U+0654 to U+0626. Do not rewrite stored text.

**اختبار / Test** `repairHamza(input)`

| input | expected | note |
|---|---|---|
| `"فاى\u0654ز"` | `"فائز"` |  |
| `"فای\u0654ز"` | `"فائز"` |  |
| `"فاي\u0654ز"` | `"فائز"` | composed by NFC |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #15؛ سلوك NFC مُختبَر · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E3 · أشكال العرض من PDF والأنظمة القديمة / Presentation forms and the cost of NFKC

- **ما يحدث:** النص المنسوخ قد يحوي أشكالًا جاهزة مثل `ﻻ` (U+FEFB) أو `ﺳ` (U+FEB3) بدل الحروف. NFC لا يمسّها، وNFKC يفكّها، لكنه يغيّر أشياء أخرى: U+00A0 تصبح مسافة عادية، و`…` تصبح ثلاث نقاط، و`ﷺ` (U+FDFA) تصبح أربع كلمات (18 نقطة ترميز)، والشدة المنفصلة U+FE7C تصبح **مسافة** + شدة.
- **لماذا يفوت المطوّر:** الشكل على الشاشة سليم تمامًا.
- **الأثر:** كلمة منسوخة من فاتورة PDF لا تُعثر في البحث؛ أو NFKC على النص المخزّن يكسر المسافات غير الفاصلة وحدود الطول.
- **القاعدة:** فُكّ بـ NFKC محارف U+FB50–U+FDFF وU+FE70–U+FEFC وحدها، وفي المطابقة. لا تطبّق NFKC على النص المخزّن كله.
- **Rule (EN):** Apply NFKC only to characters in U+FB50–U+FDFF and U+FE70–U+FEFC, for matching. Never NFKC the whole stored string.

**اختبار / Test** `foldPresentation(input)`

| input | expected | note |
|---|---|---|
| `"\ufeb3\ufefcم"` | `"سلام"` |  |
| `"\ufef7حمد"` | `"لأحمد"` |  |
| `"\ufdf2"` | `"الله"` |  |
| `"أ\u00a0ب…"` | `"أ\u00a0ب…"` | other compatibility characters survive |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode core spec, Arabic Presentation Forms-A/B؛ UAX #15 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E4 · نص عربي مخزّن بالمقلوب / Visual-order (reversed) Arabic text

- **ما يحدث:** بعض أدوات استخراج PDF تعيد الحروف بترتيب الرسم من اليسار إلى اليمين. مع أشكال العرض يمكن كشف ذلك: في النص المنطقي تبدأ الكلمة بشكل ابتدائي وتنتهي بشكل نهائي؛ وفي المقلوب يحدث العكس.
- **لماذا يفوت المطوّر:** المحرر الذي لا يطبّق bidi يعرض النص المقلوب كأنه صحيح.
- **الأثر:** يُفهرس `ابحرم` بدل `مرحبا`، ولا تكفي E3 لإصلاحه.
- **القاعدة:** كلمة من أشكال العرض تبدأ بشكل نهائي أو وسطي = ترتيب مرئي مرجَّح. نبّه ولا تعكس تلقائيًا. نص الحروف العادية لا يمكن الحكم عليه بهذه الطريقة.
- **Rule (EN):** A presentation-form word that begins with a final or medial form is probably in visual order. Flag it; do not reverse it automatically. Ordinary letters are undecidable this way.

**اختبار / Test** `looksVisualOrder(input)`

| input | expected | note |
|---|---|---|
| `"\ufee3\ufeae\ufea3\ufe92\ufe8e"` | `false` | logical مرحبا |
| `"\ufe8e\ufe92\ufea3\ufeae\ufee3"` | `true` | reversed |
| `"مرحبا"` | `false` | no shape information |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode core spec: النص يُخزَّن بالترتيب المنطقي؛ الكشف نفسه استدلال تقريبي · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E5 · كاف وياء وهاء من لوحة فارسية أو أردية / Kaf/Keheh, Yeh/Farsi Yeh, Heh variants

- **ما يحدث:** `ك` U+0643 و`ک` U+06A9، و`ي` U+064A و`ی` U+06CC، و`ه` U+0647 و`ہ` U+06C1 و`ە` U+06D5. في أول الكلمة ووسطها تتطابق الياءان شكلًا في معظم الخطوط. لا يوحّدها NFC ولا NFKC.
- **لماذا يفوت المطوّر:** لا فرق مرئيًا، و`toLowerCase` لا علاقة له بها.
- **الأثر:** عميل أدخل `علی` من هاتف بلوحة فارسية لا يظهر عند البحث عن `علي`.
- **القاعدة:** اطوِها في مفتاح مطابقة المحتوى العربي. لا تطوِها في النص المخزّن؛ هي الحروف الصحيحة في الفارسية والأردية والكردية.
- **Rule (EN):** Fold them in the matching key for Arabic content. Keep stored text: they are the correct letters in Persian, Urdu and Kurdish.

**اختبار / Test** `foldForeignLetters(input)`

| input | expected | note |
|---|---|---|
| `"کریم"` | `"كريم"` |  |
| `"علی"` | `"علي"` |  |
| `"مہا"` | `"مها"` |  |
| `"فاطمە"` | `"فاطمه"` | U+06D5 folds to heh, not teh marbuta |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic security` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode character database: محارف مستقلة بلا تكافؤ قانوني · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E6 · ترتيب الشدة والحركة / Shadda + vowel order

- **ما يحدث:** المستخدم يكتب غالبًا شدة ثم فتحة: U+0651 U+064E. التطبيع يعيد ترتيبهما إلى U+064E U+0651 لأن فئة الفتحة 30 أصغر من فئة الشدة 33. الترتيبان متكافئان قانونيًا، ولا يعكس ترتيب التخزين ترتيب النطق. خوارزمية العرض في UAX #53 تعالج الرسم ولا تُطبَّق على المخزون.
- **لماذا يفوت المطوّر:** النصان متطابقان على الشاشة ومختلفان في الذاكرة.
- **الأثر:** تعبير نمطي يبحث عن «شدة ثم فتحة» ينجح قبل الحفظ ويفشل بعده؛ واختبار المساواة يفشل.
- **القاعدة:** قارن بعد NFC، ولا تكتب تعبيرًا يفترض أن الشدة تسبق الحركة.
- **Rule (EN):** Compare after NFC, and never write a pattern that assumes shadda precedes the vowel.

**اختبار / Test** `nfc(input)`

| input | expected | note |
|---|---|---|
| `"بَّ"` | `"بَّ"` |  |
| `"بَّ"` | `"بَّ"` |  |
| `"محمُّد"` | `"محمُّد"` |  |
| `"لّٰ"` | `"لّٰ"` | dagger alef (35) stays after shadda (33) |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #15 (الفئات: فتحة 30، شدة 33)؛ UAX #53 للرسم · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### E7 · التطويل حرف وليس زخرفة / Tatweel is a character

- **ما يحدث:** `محـمد` تحوي U+0640. فئته Lm وليس علامة، فلا يحذفه `\p{Mn}`، وليس من المحارف المتجاهَلة افتراضيًا. لكنه ضروري في `هـ` (هجري) حيث يبقي الهاء على شكلها الابتدائي.
- **لماذا يفوت المطوّر:** يُظن أنه تنسيق، أو يُحذف من كل نص بلا تمييز.
- **الأثر:** البحث عن `محمد` لا يجد `محـمد`؛ وحذفه من نص العرض يحوّل `١٤٤٨ هـ` إلى `١٤٤٨ ه`، والهاء المفردة تشبه الرقم ٥.
- **القاعدة:** احذفه في مفتاح المطابقة دائمًا. في تنظيف نص العرض (اختياري) أبقِه بعد هاء مفردة.
- **Rule (EN):** Always drop it in the matching key. In optional display clean-up, keep it after a standalone heh.

**اختبار / Test** `stripTatweel(input)`

| input | expected | note |
|---|---|---|
| `{"text":"محـــمد","for":"match"}` | `"محمد"` |  |
| `{"text":"١٤٤٨ هـ","for":"match"}` | `"١٤٤٨ ه"` |  |
| `{"text":"١٤٤٨ هـ","for":"display"}` | `"١٤٤٨ هـ"` |  |
| `{"text":"العـــربية","for":"display"}` | `"العربية"` |  |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode core spec (U+0640)؛ قاعدة هـ عرف كتابي · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E8 · محارف لا تُرى ولا يحذفها trim / Invisible characters trim() leaves behind

- **ما يحدث:** `trim()` و`\s` يشملان U+00A0 وU+202F وU+FEFF، ولا يشملان U+200B وU+200E وU+200F وU+061C وU+2066–U+2069. وU+061C ليست مرادفة لـ U+200F: الأولى فئتها AL فتجعل الأرقام الغربية بعدها AN، والثانية فئتها R ولا تفعل. أما ZWNJ (U+200C) فإملاء لازم في الفارسية (`می‌خواهم`) ونادر في العربية.
- **لماذا يفوت المطوّر:** لا أثر مرئيًا، ومخرجات `Intl` العربية نفسها تحويها (D6 وD8).
- **الأثر:** رقم منسوخ من جهات الاتصال يُرفض؛ اسم مكرر لا يُكتشف؛ مقارنة ناتج `Intl.NumberFormat` بنص مكتوب تفشل.
- **القاعدة:** في المطابقة: احذف محارف الاتجاه وU+200B–U+200D وU+FEFF، ووحّد المسافات. في التخزين: احذف محارف الاتجاه من طرفي القيمة فقط، ولا تحذف ZWNJ من داخل النص.
- **Rule (EN):** Matching: remove bidi controls, U+200B–U+200D and U+FEFF, and unify spaces. Storage: trim controls at the edges only; keep ZWNJ inside text.

**اختبار / Test** `cleanInvisible(input)`

| input | expected | note |
|---|---|---|
| `"\u202b محمد\u202c"` | `"محمد"` |  |
| `"مح\u200fمد"` | `"محمد"` |  |
| `"\u061cعبد\u00a0الله\u200b"` | `"عبد الله"` |  |
| `"م\u200cن"` | `"من"` |  |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9؛ Unicode core spec؛ ECMAScript WhiteSpace · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E9 · تعابير نمطية تظن أنها تغطي العربية / Regexes that look Arabic but are not

- **ما يحدث:** `\w` و`\b` لاتينيان: `/\bعلي\b/` لا يطابق `علي`. و`[ا-ي]` يبدأ من U+0627 فيستبعد `ء آ أ ؤ إ ئ` (U+0621–U+0626) والتشكيل، ويقبل التطويل. و`[\u0600-\u06FF]` يقبل الأرقام و`،` و`؟`.
- **لماذا يفوت المطوّر:** التعبير ينجح مع `محمد`، وهو أول ما يُجرَّب.
- **الأثر:** نموذج يرفض `أحمد` و`هناء` بحجة «أدخل حروفًا عربية فقط».
- **القاعدة:** استخدم `\p{L}` و`\p{M}` مع `Script_Extensions=Arabic`، بعد NFC، واسمح بالتطويل صراحة إن أردت.
- **Rule (EN):** Use \p{L}/\p{M} with Script_Extensions=Arabic instead of literal ranges.

**اختبار / Test** `isArabicWord(input)`

| input | expected | note |
|---|---|---|
| `"أحمد"` | `true` |  |
| `"هناء"` | `true` |  |
| `"مُحَمَّد"` | `true` |  |
| `"١٢٣"` | `false` |  |
| `"،؟"` | `false` |  |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** ECMAScript RegExp؛ Unicode Script property · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E10 · رسالة SMS العربية أقصر مما تظن / Arabic SMS capacity

- **ما يحدث:** حرف عربي واحد خارج أبجدية GSM 7-bit يحوّل الرسالة كلها إلى UCS-2: 70 وحدة بدل 160، و67 لكل جزء عند التقسيم بدل 153. والتشكيل يُحسب.
- **لماذا يفوت المطوّر:** العدّاد مبرمج على 160.
- **الأثر:** رسالة تحقق واحدة تُحاسَب كثلاث.
- **القاعدة:** احسب الوحدات بـ UTF-16 عند وجود أي محرف خارج GSM-7: جزء واحد حتى 70، وإلا فالسقف 67.
- **Rule (EN):** If any character is outside GSM-7, count UTF-16 units: one segment up to 70, otherwise ceil(n/67).

**اختبار / Test** `smsSegments(input)`

| input | expected | note |
|---|---|---|
| `{"repeat":"م","times":70}` | `1` |  |
| `{"repeat":"م","times":71}` | `2` |  |
| `{"repeat":"م","times":135}` | `3` |  |
| `{"repeat":"a","times":160}` | `1` |  |

**المالك / Owner:** `@hayzo/arabic text` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** 3GPP TS 23.038/23.040 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### E11 · ترميز خاطئ في CSV / Mojibake from CSV and legacy files

- **ما يحدث:** بايتات UTF-8 المقروءة كـ windows-1252 تُظهر `Ø£Ø­Ù…Ø¯` بدل `أحمد`، وبايتات windows-1256 المقروءة كذلك تُظهر `ãÍãÏ` بدل `محمد`.
- **لماذا يفوت المطوّر:** الملف سليم على جهاز المطوّر؛ والمشكلة في برنامج جداول فتحه بترميز النظام.
- **الأثر:** استيراد عملاء كامل بأسماء تالفة، ثم تصديرها فوق الأصل.
- **القاعدة:** نمط متكرر من `Ø` أو `Ù` يتبعه محرف غير ASCII = تلف مرجَّح من UTF-8. نبّه قبل الاستيراد ولا تصلح بصمت.
- **Rule (EN):** Repeated Ø/Ù followed by a non-ASCII character signals UTF-8 read as windows-1252. Warn before import.

**اختبار / Test** `detectMojibake(input)`

| input | expected | note |
|---|---|---|
| `"Ù…Ø­Ù…Ø¯"` | `true` |  |
| `"محمد"` | `false` |  |
| `"Søren Ødegård"` | `false` | legitimate Nordic text |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** WHATWG Encoding؛ الكشف استدلال تقريبي · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## T — التشكيل / tashkeel

### T1 · موضع تنوين الفتح / Fathatan before or after the alef

- **ما يحدث:** `كتابًا` = … U+0628 U+064B U+0627، و`كتاباً` = … U+0628 U+0627 U+064B. مدرستان مستعملتان: الأولى تضع التنوين على الحرف السابق للألف، والثانية على الألف. بيانات CLDR 48 تستخدم الأولى (`يومًا`). ولا يوحّدهما NFC لأن الألف حرف يفصل بين الموضعين.
- **لماذا يفوت المطوّر:** الفرق طفيف بصريًا.
- **الأثر:** واجهة تخلط الطريقتين، ومقارنة نصية تفشل.
- **القاعدة:** المطابقة تتجاهل الموضع. للعرض: خيار `tanwinPlacement`، والافتراضي المقترح «قبل الألف» لتوافقه مع CLDR، دون وصف الآخر بالخطأ.
- **Rule (EN):** Matching ignores placement. For display offer an option; suggested default is before the alef (as CLDR 48 data does), without calling the other wrong.

**اختبار / Test** `tanwinBeforeAlef(input)`

| input | expected | note |
|---|---|---|
| `"كتاباً"` | `"كتابًا"` |  |
| `"شكراً"` | `"شكرًا"` |  |
| `"كتابًا"` | `"كتابًا"` |  |
| `"مدرسةً"` | `"مدرسةً"` | no alef: unchanged |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/arabic search` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · needs review by a specialist · **المصدر / Source:** خلاف إملائي معروف؛ needs review by a specialist للجهة المستهدفة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### T2 · الألف الخنجرية تُحذف فتغيّر الكلمة / Dagger alef is sometimes a missing letter

- **ما يحدث:** في `هٰذا` و`الرحمٰن` حذف U+0670 يعطي الإملاء الحديث الصحيح. لكن في الرسم القرآني `الكتٰب` تقابل `الكتاب`، والحذف يعطي `الكتب` وهي كلمة أخرى.
- **لماذا يفوت المطوّر:** قائمة «احذف التشكيل» تعاملها كالفتحة.
- **الأثر:** بحث في نص قرآني عن `الكتاب` لا يجد الآية، ويجدها من يبحث عن `الكتب`.
- **القاعدة:** الافتراضي: احذفها. للنصوص القرآنية: فهرس بصيغتين (حذف، وإبدال ألف)، فلا توجد قاعدة واحدة تصح للكل.
- **Rule (EN):** Default: remove. For Quranic text index both variants (removed, replaced by alef); neither is right for every word.

**اختبار / Test** `foldDagger(input)`

| input | expected | note |
|---|---|---|
| `{"text":"هٰذا","daggerAlef":"drop"}` | `"هذا"` |  |
| `{"text":"الرحمٰن","daggerAlef":"drop"}` | `"الرحمن"` |  |
| `{"text":"الكتٰب","daggerAlef":"drop"}` | `"الكتب"` | a different word: known loss |
| `{"text":"الكتٰب","daggerAlef":"alef"}` | `"الكتاب"` |  |
| `{"text":"هٰذا","daggerAlef":"alef"}` | `"هاذا"` | not the modern spelling |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic text` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode core spec (U+0670)؛ الرسم العثماني · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### T3 · حذف التشكيل: ناقص أو زائد / Diacritic stripping that removes too little or too much

- **ما يحدث:** المدى الشائع U+064B–U+0652 يترك علامات القرآن: U+0610–U+061A، U+06D6–U+06DC، U+06DF–U+06E4، U+06E7–U+06E8، U+06EA–U+06ED، ومدى U+08D3–U+08FF. سكون المصحف قد يكون U+06E1 لا U+0652. وفي الاتجاه الآخر: NFD ثم حذف `\p{Mn}` يحوّل `أحمد آمن مؤمن` إلى `احمد امن مومن` (نُفّذ).
- **لماذا يفوت المطوّر:** الاختبار يجري على فتحة وضمة وكسرة فقط.
- **الأثر:** بحث `الحمد` لا يجد `ٱلۡحَمۡدُ`؛ أو طيّ الهمزات في وضع «مطابقة صارمة».
- **القاعدة:** NFC أولًا، ثم احذف كل `\p{Mn}` في الكتل العربية. لا تحذف بعد NFD.
- **Rule (EN):** NFC first, then remove every \p{Mn} in the Arabic blocks. Never strip after NFD.

**اختبار / Test** `stripMarks(input)`

| input | expected | note |
|---|---|---|
| `"قَالَ"` | `"قال"` |  |
| `"ا\u0654َحمد"` | `"أحمد"` | decomposed hamza survives |
| `"لۡحَمۡد"` | `"لحمد"` | U+06E1 as sukun |
| `"قاؕل"` | `"قال"` | U+0615 |
| `"كتابࣰ"` | `"كتاب"` | U+08F0 |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic text` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode character database (General_Category=Mn)؛ UAX #15 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### T4 · التشكيل الجزئي في الاستعلام / Partially vocalised queries

- **ما يحدث:** `دَرَسَ` (تعلّم) و`دَرَّسَ` (علّم) كلمتان. من يكتب الشدة يقصدها، ومن لا يكتبها لم ينفِها. الصواب مطابقة **توافق** لا مساواة.
- **لماذا يفوت المطوّر:** الخيار يُطرح ثنائيًا: احذف الكل أو أبقِ الكل.
- **الأثر:** استعلام `حمّام` يخلط النتائج مع `حمام` بلا تمييز.
- **القاعدة:** الحروف متطابقة، ولا تعارض في أي حرف. التعارض: حركتان مكتوبتان مختلفتان، أو حرف محرّك في الطرفين والشدة في أحدهما فقط. المتوافق مقدَّم في الترتيب، وغيره لا يُحذف من النتائج.
- **Rule (EN):** Letters must match. A letter conflicts when both sides wrote a vowel and the vowels differ, or both wrote a vowel and only one has shadda. Use compatibility for ranking, not exclusion.

**اختبار / Test** `marksCompatible(input)`

| input | expected | note |
|---|---|---|
| `["درس","دَرَّسَ"]` | `true` |  |
| `["دَرَسَ","دَرَّسَ"]` | `false` |  |
| `["دَرّس","دَرَّس"]` | `true` | shadda without a vowel is compatible with shadda + fatha |
| `["كَتب","كُتب"]` | `false` |  |

**المالك / Owner:** `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** نحو وصرف: الحركات تميّز المعنى · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### T5 · الطول والقصّ والمؤشر / Length, truncation and caret with marks

- **ما يحدث:** `مُحَمَّد`: `length` = 8 وعدد العناقيد 4. `maxlength` في HTML يعدّ وحدات UTF-16. أما `لا` فعنقودان رغم رسمها كوحدة. والحذف الخلفي يمحو غالبًا آخر علامة لا الحرف كله، والأسهم تتحرك بالعنقود؛ هذا سلوك منصة يُراجع على الأجهزة.
- **لماذا يفوت المطوّر:** `slice` يعمل مع الإنجليزية.
- **الأثر:** اسم مشكول يُرفض لأنه «أطول من 20»، أو شدة تنتقل إلى علامة الحذف `…`.
- **القاعدة:** عدّ واقصص بعناقيد UAX #29 ولا تضع المؤشر داخل عنقود. إن كان حد قاعدة البيانات بالبايت فأعلنه حدًا منفصلًا.
- **Rule (EN):** Count and cut by UAX #29 grapheme clusters; never place a caret inside one. Treat byte limits as a separate limit.

**اختبار / Test** `truncateGraphemes(input)`

| input | expected | note |
|---|---|---|
| `{"text":"مُحَمَّد","max":3}` | `"مُحَمَّ"` |  |
| `{"text":"مُحَمَّد","max":4}` | `"مُحَمَّد"` |  |
| `{"text":"لا","max":1}` | `"ل"` | lam-alef is two clusters |
| `{"text":"سلام","max":10}` | `"سلام"` |  |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/headless numeric-input` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #29؛ HTML maxlength بوحدات UTF-16 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## H — الهمزة والألف وأل / hamza-alef

### H1 · طيّ همزة الألف: مكسب وخسارة / Folding alef hamza: recall vs precision

- **ما يحدث:** المستخدمون يكتبون `احمد` و`اضافة` بلا همزة، فالطيّ ضروري. لكنه يدمج `سأل/سال`، `فأر/فار`، `كأس/كاس`، `بدأ/بدا`، `قرآن/قران`، `ألم/آلم`، `أن/إن`.
- **لماذا يفوت المطوّر:** يُقدَّم الطيّ كتحسين بلا ثمن.
- **الأثر:** بلا طيّ: لا نتائج. ومع طيّ بلا ترتيب: النتيجة الدقيقة تضيع بين الشبيهات.
- **القاعدة:** اطوِ `أ إ آ ٱ` إلى `ا` عند الاسترجاع، ثم رتّب المطابق حرفيًا أولًا. لا تستخدم الطيّ في معرّف أو قيد تفرّد.
- **Rule (EN):** Fold أ إ آ ٱ to ا for retrieval, then rank exact spelling first. Never fold for identifiers or unique constraints.

**اختبار / Test** `foldInitialHamza(input)`

| input | expected | note |
|---|---|---|
| `"أحمد"` | `"احمد"` |  |
| `"إبراهيم"` | `"ابراهيم"` |  |
| `"آدم"` | `"ادم"` |  |
| `"سأل"` | `"سال"` | collides with سال (flowed) |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** الأزواج الدلالية حقيقة لغوية؛ قرار الطيّ توصية قابلة للضبط · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### H2 · همزة الوصل والقطع في نصوص الأزرار / Hamzat al-wasl vs al-qatʿ in UI copy

- **ما يحدث:** مصادر الخماسي والسداسي همزتها وصل بلا علامة: `استخدام، اختيار، اشتراك`، وكذلك `اسم` و`ابن`. ومصادر الرباعي (إفعال) همزتها قطع: `إضافة، إلغاء، إرسال، إنشاء، إعدادات`.
- **لماذا يفوت المطوّر:** التصحيح التلقائي يقبل الاثنين، والمطوّر ينقل النص كما وصله.
- **الأثر:** `إستخدام` و`الغاء` في زر رئيسي يهزّان ثقة القارئ العربي بالمنتج.
- **القاعدة:** معجم مغلق لكلمات الواجهة: أبلغ واقترح في نصوصنا فقط. لا تصحّح إدخال المستخدم.
- **Rule (EN):** Closed lexicon of UI words; report and suggest in product copy only. Never correct user input.

**اختبار / Test** `fixInitialHamza(input)`

| input | expected | note |
|---|---|---|
| `"إستخدام"` | `"استخدام"` |  |
| `"الإشتراك"` | `"الاشتراك"` |  |
| `"الإسم"` | `"الاسم"` |  |
| `"الغاء"` | `"إلغاء"` |  |
| `"اضافة"` | `"إضافة"` |  |
| `"ارسال"` | `"إرسال"` |  |

**المالك / Owner:** `@hayzo/audit`، `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قاعدة همزة الوصل والقطع في كتب الإملاء · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### H3 · كرسي الهمزة المتوسطة / Medial hamza seat varies by school

- **ما يحدث:** `مسؤول` (U+0624) و`مسئول` (U+0626) كلمة واحدة بإملاءين. الطيّ المعتاد `ؤ→و` و`ئ→ي` يعطي `مسوول` و`مسيول`، أي **يباعد** بينهما.
- **لماذا يفوت المطوّر:** الطيّ مصمَّم لحذف الهمزة لا لاختلاف كرسيها.
- **الأثر:** `شؤون الطلاب` لا تظهر لمن يكتب `شئون الطلاب`. الكود الحالي يفشل فيها (نُفّذ).
- **القاعدة:** مفتاحان: مفتاح الكرسي (`ؤ→و`، `ئ→ي`) ومفتاح الصنف (كل همزة → `ء`). المطابقة إن اتفق أحدهما.
- **Rule (EN):** Use two keys: seat-fold (ؤ→و, ئ→ي) and hamza-class (every hamza form → ء). Match if either agrees.

**اختبار / Test** `hamzaSeatEqual(input)`

| input | expected | note |
|---|---|---|
| `["مسؤول","مسئول"]` | `true` |  |
| `["شؤون","شئون"]` | `true` |  |
| `["فائز","فايز"]` | `true` |  |
| `["مسؤول","مسوول"]` | `true` |  |
| `["سماء","سمك"]` | `false` |  |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic names` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** اختلاف مدارس الإملاء؛ `شئون/مسئول` شائعة في مصر و`شؤون/مسؤول` في غيرها، مع تداخل · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### H4 · إسقاط الهمزة المفردة يدمج أسماء / Dropping ء merges different names

- **ما يحدث:** تجاهل `ء` (U+0621) يساوي بين `علاء` و`علا`، وبين `هناء` و`هنا`، و`ماء` و`ما`. الأول والثاني اسما شخصين مختلفين.
- **لماذا يفوت المطوّر:** `ء` تبدو كعلامة صغيرة قابلة للإهمال.
- **الأثر:** تحذير «سجل مكرر» بين علاء وعلا، أو بحث `ماء` يعيد كل ما فيه `ما`. الكود الحالي يفعل ذلك (نُفّذ).
- **القاعدة:** أبقِ `ء` في مفتاح التكرار. في البحث يجوز إسقاطها كمستوى أدنى رتبة فقط.
- **Rule (EN):** Keep ء in the duplicate key. In search, dropping it is allowed only as a lower-ranked tier.

**اختبار / Test** `finalHamzaPolicy(input)`

| input | expected | note |
|---|---|---|
| `["علاء","علا"]` | `"weak"` |  |
| `["هناء","هنا"]` | `"weak"` |  |
| `["علاء","علاء"]` | `"exact"` |  |
| `["علاء","سناء"]` | `"none"` |  |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** أزواج دلالية حقيقية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### H5 · ألف المدة وألف الوصل / Alef madda and alef wasla

- **ما يحدث:** `آ` U+0622 تتفكك قانونيًا إلى U+0627 U+0653، أما `ٱ` U+0671 فلا تفكيك لها إطلاقًا حتى في NFKC. و`Intl.Collator` بحساسية `base` يفصلهما عن `ا` رغم أنه يساوي `أ` بـ `ا` (نُفّذ).
- **لماذا يفوت المطوّر:** الاعتماد على التطبيع أو Collator وحدهما.
- **الأثر:** نص قرآني يبدأ كل اسم معرّف فيه بـ `ٱل` لا يُعثر عليه؛ و`آدم` لا يطابق `ادم`.
- **القاعدة:** اطوِ `آ` و`ٱ` صراحة إلى `ا` في مفتاح المطابقة، بصورتيهما المركبة والمفكوكة.
- **Rule (EN):** Explicitly fold آ (both encodings) and ٱ to ا in the matching key.

**اختبار / Test** `foldAlefForms(input)`

| input | expected | note |
|---|---|---|
| `"آمن"` | `"امن"` |  |
| `"ا\u0653من"` | `"امن"` |  |
| `"ٱلله"` | `"الله"` |  |
| `"القرآن"` | `"القران"` |  |

**المالك / Owner:** `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #15؛ Unicode core spec · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### H6 · «الكتاب» ليست داخل «للكتاب» / ل + ال = لل, and attached particles

- **ما يحدث:** تدخل اللام على `ال` فتسقط الألف: `ل` + `الكتاب` = `للكتاب`. لذلك لا يجد البحث بالسلسلة الجزئية `الكتاب` داخل `للكتاب`. و`و، ف، ب، ك` تلتصق بما بعدها، و`Intl.Segmenter` يعيد `والكتاب` كلمة واحدة (نُفّذ). وليست كل `ال` أداة تعريف: `التزام`، `ألمانيا`، `إلياس`. أما الحروف الشمسية والقمرية فتغيّر النطق والنقل اللاتيني (Ash-Shams) لا الإملاء العربي.
- **لماذا يفوت المطوّر:** في الإنجليزية الأداة كلمة منفصلة.
- **الأثر:** بحث عن `المدرسة` يفوّت `للمدرسة`؛ وحذف `ال` الأعمى يحوّل `التزام` إلى `تزام`.
- **القاعدة:** أضف للاستعلام المبدوء بـ `ال` بديلًا يبدأ بـ `لل`. لا تحذف `ال` من النص؛ جرّب الحذف كبديل أدنى رتبة.
- **Rule (EN):** For a query starting with ال also try the لل form. Never delete ال from text; use the stripped form only as a lower-ranked alternative.

**اختبار / Test** `articleVariants(input)`

| input | expected | note |
|---|---|---|
| `"الكتاب"` | `["الكتاب","للكتاب"]` |  |
| `"المدرسة"` | `["المدرسة","للمدرسة"]` |  |
| `"اللغة"` | `["اللغة","للغة"]` | only two lams are written |
| `"كتاب"` | `["كتاب"]` |  |

**المالك / Owner:** `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قاعدة دخول لام الجر على أل؛ الاختيار بين المطابقات توصية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## D — الأرقام / digits

### D1 · JavaScript لا يعرف ٣ / JavaScript number parsing is ASCII-only

- **ما يحدث:** `/\d/.test("٥")` = false، و`Number("٥")` = NaN. والأخطر `parseInt("12٥")` = 12 بلا خطأ (نُفّذ). الأرقام ثلاث مجموعات: U+0030–39 وU+0660–69 وU+06F0–F9.
- **لماذا يفوت المطوّر:** الإدخال يُجرَّب بلوحة إنجليزية.
- **الأثر:** كمية تُقطع بصمت، أو رمز تحقق صحيح يُرفض.
- **القاعدة:** حوّل المجموعات الثلاث إلى ASCII قبل أي تحليل؛ ثم ارفض ما بقي ولا تقتطعه.
- **Rule (EN):** Convert all three sets to ASCII before parsing, then reject leftovers instead of truncating.

**اختبار / Test** `toAsciiDigits(input)`

| input | expected | note |
|---|---|---|
| `"١٢٥"` | `"125"` |  |
| `"۱۲۵"` | `"125"` |  |
| `"12٥"` | `"125"` |  |
| `"٠١٠"` | `"010"` | leading zero kept: string, not number |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/arabic phone`، `@hayzo/headless numeric-input` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** ECMAScript؛ Unicode Nd · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### D2 · ٤٥٦ ليست ۴۵۶ / Two Eastern digit sets

- **ما يحدث:** `٤٥٦` (U+0664–66) و`۴۵۶` (U+06F4–F6) متساويان قيمةً ومختلفان رسمًا وفئةً: الأولى AN والثانية EN في UAX #9. والأردية تشترك مع الفارسية في الترميز وقد تختلف في الشكل، فيعتمد الشكل على `lang` والخط. وبعض الخطوط أو الإعدادات تعرض أرقام ASCII برسم شرقي، فلا يدل الشكل على الترميز.
- **لماذا يفوت المطوّر:** `٠١٢٣٧٨٩` متشابهة في المجموعتين، فيمر الاختبار على ١٢٣.
- **الأثر:** `۴` في واجهة عربية تبدو غريبة لقارئها، أو ترتيب bidi مختلف لنص يبدو مماثلًا.
- **القاعدة:** حدّد المجموعة من نقطة الترميز. اعرض U+066x للعربية وU+06Fx للفارسية والأردية عند اختيار الأرقام الشرقية، مع `lang` صحيح.
- **Rule (EN):** Identify the set by code point. Use U+066x for Arabic and U+06Fx for Persian/Urdu, with a correct lang attribute.

**اختبار / Test** `digitSet(input)`

| input | expected | note |
|---|---|---|
| `"٤٥٦"` | `"arab"` |  |
| `"۴۵۶"` | `"arabext"` |  |
| `"456"` | `"latn"` |  |
| `"٤۵6"` | `"mixed"` |  |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/styles` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode core spec، فصل العربية، جدول أشكال الأرقام · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### D3 · الفاصلة العربية ليست فاصلة أرقام / Arabic comma is not a number separator

- **ما يحدث:** العشرية `٫` U+066B، والآلاف `٬` U+066C، وعلامة الترقيم `،` U+060C. كثير من لوحات المفاتيح لا يعرض الأوليين بسهولة، فيكتب الناس `.` أو `,` أو `،`.
- **لماذا يفوت المطوّر:** الثلاث تتشابه في أحجام صغيرة.
- **الأثر:** `١٢،٥` تُقرأ 125 أو تُرفض بلا شرح.
- **القاعدة:** اقبل `٫` عشرية و`٬` للآلاف بمجموعات صحيحة. `،` و`,` ملتبستان: أعد خطأ مع اقتراحات.
- **Rule (EN):** Accept ٫ as decimal and ٬ as valid grouping. Treat ، and , as ambiguous: return an error with suggestions.

**اختبار / Test** `parseDecimal(input)`

| input | expected | note |
|---|---|---|
| `"١٢٫٥"` | `"12.5"` |  |
| `"١٬٢٣٤٫٥"` | `"1234.5"` |  |
| `"١٢،٥"` | `"error:ambiguous-comma"` |  |
| `"١٬٢٣"` | `"error:invalid-grouping"` |  |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/arabic money` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode character names؛ CLDR ar · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### D4 · الفاصلة عشرية في المغرب / Comma decimal in the Maghreb

- **ما يحدث:** `Intl.NumberFormat("ar-MA")` يعطي `1.234.567,5`، و`ar-EG` يعطي `١٬٢٣٤٬٥٦٧٫٥` (نُفّذ). فالنص `1.234` ألف ومئتان في منطقة، وواحد وكسر في أخرى.
- **لماذا يفوت المطوّر:** «العربية» تُعامل كإعداد واحد.
- **الأثر:** خطأ بألف ضعف في مبلغ.
- **القاعدة:** اقرأ الفواصل من منطقة صريحة؛ وبلا منطقة أعد خطأ التباس. لا يجوز أن يرمي المحلل استثناء.
- **Rule (EN):** Take separators from an explicit region; without one report ambiguity. The parser must never throw.

**اختبار / Test** `parseDecimalRegion(input)`

| input | expected | note |
|---|---|---|
| `{"text":"1.234,56","region":"MA"}` | `"1234.56"` |  |
| `{"text":"1.234","region":"MA"}` | `"1234"` |  |
| `{"text":"1.234,56","region":null}` | `"error:ambiguous-comma"` |  |
| `{"text":"12,34","region":null}` | `"error:ambiguous-comma"` |  |

**المالك / Owner:** `@hayzo/arabic money`، `@hayzo/arabic number` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** CLDR 48: ar-MA يستخدم `1.234.567,5` · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### D5 · علامة النسبة تقفز حسب ما قبلها / Percent sign placement depends on context

- **ما يحدث:** `25%` وحدها في فقرة RTL تظهر `25%`، وبعد كلمة عربية تظهر `%25`: الحرف العربي يحوّل الرقم إلى AN فتنفصل عنه العلامة. والعلامة العربية U+066A مع `٢٥` تظهر على يسار الرقم في RTL وعلى يمينه في حقل LTR.
- **لماذا يفوت المطوّر:** النص نفسه يصح في مكان ويختلف في آخر.
- **الأثر:** عمود نسب نصفه بعلامة يمينًا ونصفه يسارًا.
- **القاعدة:** اعزل الرقم وعلامته معًا باتجاه واحد مختار. لا تعتمد على السياق. أي الجهتين أفضل: خيار، needs review by a specialist.
- **Rule (EN):** Isolate number and sign together in one chosen direction. Which side is preferred is a setting.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"25%","base":"rtl"}` | `["25","%"]` |  |
| `{"text":"خصم 25%","base":"rtl"}` | `["%","25"," ","خصم"]` |  |
| `{"text":"خصم \u206625%\u2069","base":"rtl"}` | `["25%"," ","خصم"]` |  |
| `{"text":"خصم ٢٥٪","base":"rtl"}` | `["٪","٢٥"," ","خصم"]` |  |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** UAX #9 (W2, W4, W5, W7)؛ جهة العلامة نفسها عرف · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### D6 · السالب يظهر بعد الرقم / The minus sign moves

- **ما يحدث:** `الرصيد -5` تظهر `5-` في فقرة RTL. مخرجات CLDR تضيف U+200E قبل السالب مع الأرقام اللاتينية، وU+061C مع `٥`، فيظهر الأول `-5` والثاني `٥-` (نُفّذ).
- **لماذا يفوت المطوّر:** الحقل LTR يعرضه صحيحًا.
- **الأثر:** رصيد مدين يُقرأ كشرطة أو يُفهم موجبًا.
- **القاعدة:** اعزل المبلغ كله. للأرقام اللاتينية LTR. لموضع السالب مع الأرقام المشرقية اجعل الجهة إعدادًا: needs review by a specialist. اقبل U+002D وU+2212 في الإدخال.
- **Rule (EN):** Isolate the whole amount; LTR for Latin digits. Side of the minus with Arabic-Indic digits is a setting. Accept U+002D and U+2212 on input.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"الرصيد -5","base":"rtl"}` | `["5","-"," ","الرصيد"]` |  |
| `{"text":"الرصيد \u2066-5\u2069","base":"rtl"}` | `["-5"," ","الرصيد"]` |  |
| `{"text":"\u061c-٥","base":"rtl"}` | `["٥","-"]` |  |
| `{"text":"-٥","base":"ltr"}` | `["-","٥"]` |  |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/arabic money`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** UAX #9؛ CLDR 48؛ جهة السالب عرف · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### D7 · الشرطة تقلب التاريخ والمدى / Hyphens reverse ISO dates and ranges

- **ما يحدث:** الشرطة فئتها ES ولا تلصق إلا رقمين من فئة EN. فـ `التاريخ 2026-12-23` يظهر `23-12-2026`، و`٢٠٢٦-١٢-٢٣` ينقلب حتى داخل حقل LTR. و`10-20` وحدها تبقى، وبعد كلمة عربية تصبح `20-10`.
- **لماذا يفوت المطوّر:** المكوّن يُختبر وحده لا داخل جملة.
- **الأثر:** تاريخ `2026-02-03` يصير `03-02-2026`، ومدى أسعار مقلوب.
- **القاعدة:** قيم ISO والمعرّفات دائمًا داخل عزل LTR وبأرقام ASCII. للمدى اكتب `من ١٠ إلى ٢٠` أو اعزله باتجاه مختار؛ واختيارنا أن يبدأ من اليمين (ADR 0013).
- **Rule (EN):** ISO values and identifiers: ASCII digits inside an LTR isolate. For ranges write "من ١٠ إلى ٢٠" or isolate in a chosen direction.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"التاريخ 2026-12-23","base":"rtl"}` | `["23","-","12","-","2026"," ","التاريخ"]` |  |
| `{"text":"التاريخ \u20662026-12-23\u2069","base":"rtl"}` | `["2026-12-23"," ","التاريخ"]` |  |
| `{"text":"٢٠٢٦-١٢-٢٣","base":"ltr"}` | `["٢٣","-","١٢","-","٢٠٢٦"]` |  |
| `{"text":"10-20","base":"rtl"}` | `["10-20"]` |  |
| `{"text":"من 10-20","base":"rtl"}` | `["20","-","10"," ","من"]` |  |

**المالك / Owner:** `@hayzo/arabic date`، `@hayzo/arabic bidi`، `@hayzo/arabic number` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9 (W2, W4) · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### D8 · الشرطة المائلة تلصق والعلامة الخفية تفصل / Slash dates and hidden RLM

- **ما يحدث:** `/` و`:` و`.` فئتها CS فتلصق الأرقام: `٢٠٢٦/١٢/٢٣` يبقى يسارًا إلى يمين. أما `Intl` فيكتب `٢٣` U+200F `/١٢` U+200F `/٢٠٢٦`، أي يومًا أولًا منطقيًا، والعلامة تفصل القطع فيظهر **الرسم نفسه تمامًا** لنصين ترتيبهما المنطقي معكوس.
- **لماذا يفوت المطوّر:** التطابق البصري يخفي اختلاف البيانات.
- **الأثر:** نسخ التاريخ من الشاشة ولصقه يعطي ترتيبًا آخر، ومقارنة `=== "١/١/١٩٧٠"` تفشل.
- **القاعدة:** لا تحلّل نصًا معروضًا بلا إزالة المحارف الخفية ومعرفة الترتيب. خزّن ISO فقط.
- **Rule (EN):** Never parse displayed dates without removing controls and knowing field order. Store ISO only.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"٢٠٢٦/١٢/٢٣","base":"rtl"}` | `["٢٠٢٦","/","١٢","/","٢٣"]` |  |
| `{"text":"٢٣\u200f/١٢\u200f/٢٠٢٦","base":"rtl"}` | `["٢٠٢٦","/","١٢","/","٢٣"]` | opposite logical order, same picture |
| `{"text":"الساعة 15:05","base":"rtl"}` | `["15:05"," ","الساعة"]` |  |

**المالك / Owner:** `@hayzo/arabic date` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9 (W4)؛ CLDR 48 · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### D9 · أي أرقام في أي بلد / Digit set by country

- **ما يحدث:** CLDR 48: `ar` وحدها → لاتينية؛ `ar-EG, ar-SA, ar-KW, ar-QA, ar-IQ, ar-JO` → مشرقية؛ `ar-AE, ar-MA, ar-DZ, ar-TN, ar-LY` → لاتينية. الواقع مختلط: المغرب العربي لاتيني عمومًا، ومصر والخليج يستعملان المجموعتين معًا حسب المجال.
- **لماذا يفوت المطوّر:** `ar` تُستخدم بدل `ar-EG`، فتتغير الأرقام دون قصد.
- **الأثر:** تطبيق يعرض أرقامًا مختلفة على الخادم والمتصفح.
- **القاعدة:** مرّر نظام الترقيم صراحة (`-u-nu-`)، واجعله تفضيلًا للمستخدم مستقلًا عن المنطقة.
- **Rule (EN):** Always pass the numbering system explicitly and make it a user preference independent of region.

**اختبار / Test** `cldrNumbering(input)`

| input | expected | note |
|---|---|---|
| `"ar"` | `"latn"` |  |
| `"ar-EG"` | `"arab"` |  |
| `"ar-SA"` | `"arab"` |  |
| `"ar-AE"` | `"latn"` |  |
| `"ar-MA"` | `"latn"` |  |

**المالك / Owner:** `@hayzo/arabic number` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** CLDR 48 (نُفّذ)؛ الممارسة أوسع من CLDR · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### D10 · أرقام معرّبة تتسرب إلى الكود / Localised digits leaking into machine strings

- **ما يحدث:** `(12.5).toLocaleString("ar-EG")` = `١٢٫٥`. فـ `width: ${x.toLocaleString()}%` أو معرّف أو رابط أو CSV يفسد حين تتغير لغة الجهاز.
- **لماذا يفوت المطوّر:** يعمل مع `en-US`.
- **الأثر:** شريط تقدم لا يظهر، أو رابط 404.
- **القاعدة:** نسّق للعرض فقط. القيم الآلية بـ `String(n)`؛ وفي التدقيق أبلغ عن رقم غير ASCII داخل CSS أو URL.
- **Rule (EN):** Format only for display; machine strings use String(n). Audit flags non-ASCII digits in CSS and URLs.

**اختبار / Test** `machineNumber(input)`

| input | expected | note |
|---|---|---|
| `"width: ١٢٫٥%"` | `false` |  |
| `"width: 12.5%"` | `true` |  |
| `"/orders/٤٥"` | `false` |  |
| `"/orders/45"` | `true` |  |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** صيغ CSS/URL/JSON تقبل أرقام ASCII فقط · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### D11 · المسافة العادية تقلب مجموعات الرقم / Plain spaces reverse digit groups

- **ما يحدث:** المسافة U+0020 فئتها WS فتنقلب `٠١٠ ١٢٣٤` إلى `١٢٣٤ ٠١٠` حتى في LTR. أما U+00A0 وU+202F ففئتهما CS وتحفظان الترتيب. وU+2009 (الضيقة) فئتها WS فلا تصلح. والشرطة لا تصلح أيضًا مع الأرقام المشرقية.
- **لماذا يفوت المطوّر:** `&nbsp;` تُعرف كمانعة لكسر السطر فقط.
- **الأثر:** رقم هاتف أو IBAN مقروء بالمقلوب.
- **القاعدة:** بين مجموعات الأرقام استخدم U+00A0 أو U+202F واحدة فقط، لا U+0020 ولا U+2009.
- **Rule (EN):** Join digit groups with exactly one U+00A0 or U+202F; not U+0020 or U+2009.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"٠١٠ ١٢٣٤","base":"ltr"}` | `["١٢٣٤"," ","٠١٠"]` |  |
| `{"text":"٠١٠\u00a0١٢٣٤","base":"ltr"}` | `["٠١٠\u00a0١٢٣٤"]` |  |
| `{"text":"٠١٠\u202f١٢٣٤","base":"rtl"}` | `["٠١٠\u202f١٢٣٤"]` |  |
| `{"text":"٠١٠\u2009١٢٣٤","base":"ltr"}` | `["١٢٣٤","\u2009","٠١٠"]` |  |

**المالك / Owner:** `@hayzo/arabic number`، `@hayzo/arabic phone`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9 (W4) · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

## G — العدد والمعدود / number-grammar

### G1 · ست صيغ لا اثنتان / Six plural categories

- **ما يحدث:** `zero, one, two, few, many, other`. وتعتمد `few` و`many` على آخر رقمين: 103 → few و111 → many و100 → other.
- **لماذا يفوت المطوّر:** `n === 1 ? a : b` نمط راسخ.
- **الأثر:** `5 دقيقة` و`3 يوم`.
- **القاعدة:** استخدم `Intl.PluralRules("ar")` أو جدولًا مطابقًا له، واطلب الصيغ الست في الرسائل.
- **Rule (EN):** Use CLDR cardinal rules and require all six forms in messages.

**اختبار / Test** `pluralCategory(input)`

| input | expected | note |
|---|---|---|
| `0` | `"zero"` |  |
| `1` | `"one"` |  |
| `2` | `"two"` |  |
| `10` | `"few"` |  |
| `11` | `"many"` |  |
| `100` | `"other"` |  |
| `103` | `"few"` |  |
| `111` | `"many"` |  |
| `1.5` | `"other"` |  |

**المالك / Owner:** `@hayzo/arabic plural`، `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** CLDR plural rules (cardinal, ar) · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### G2 · الواحد والاثنان بلا رقم / No numeral with one and two

- **ما يحدث:** العربية تقول `دقيقة` أو `دقيقة واحدة` و`دقيقتان`، لا `1 دقيقة` ولا `2 دقيقتان`. ناتج `Intl` لوحدة الدقيقة عند 2 هو `دقيقتان` بلا رقم، لكنه للعملة يعطي `2 جنيهان مصريان` (نُفّذ).
- **لماذا يفوت المطوّر:** القالب `{n} {unit}` يفرض الرقم.
- **الأثر:** `2 رسالتان جديدتان`.
- **القاعدة:** صيغتا one وtwo نص كامل لا يُلصق به الرقم. في الجداول والمبالغ يجوز إظهار الرقم: خيار.
- **Rule (EN):** Forms one and two are complete strings with no numeral prefixed. Showing the numeral in tables and amounts is an option.

**اختبار / Test** `countUnit(input)`

| input | expected | note |
|---|---|---|
| `{"n":1,"unit":"minute"}` | `"دقيقة"` |  |
| `{"n":2,"unit":"minute"}` | `"دقيقتان"` |  |
| `{"n":3,"unit":"minute"}` | `"3 دقائق"` |  |
| `{"n":11,"unit":"minute"}` | `"11 دقيقة"` |  |
| `{"n":100,"unit":"minute"}` | `"100 دقيقة"` |  |

**المالك / Owner:** `@hayzo/arabic plural`، `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو؛ CLDR 48 يفعل ذلك في وحدات الزمن · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### G3 · تمييز 11–99 منصوب مفرد / Tamyiz: accusative singular for 11–99

- **ما يحدث:** 3–10: جمع مجرور (`٣ أيام`). 11–99: مفرد منصوب (`١١ يومًا`). 100 و1000: مفرد مجرور (`١٠٠ يوم`). مع المذكر يظهر الفرق كتابةً بألف التنوين، ومع `دقيقة` لا يظهر.
- **لماذا يفوت المطوّر:** الاختبار بكلمة مؤنثة يخفي الفرق بين many وother.
- **الأثر:** `11 يوم` أو `100 يومًا`.
- **القاعدة:** خزّن many منفصلة عن other لكل اسم، ولا تشتق إحداهما من الأخرى آليًا.
- **Rule (EN):** Store many separately from other for each noun.

**اختبار / Test** `countUnit(input)`

| input | expected | note |
|---|---|---|
| `{"n":3,"unit":"day"}` | `"3 أيام"` |  |
| `{"n":11,"unit":"day"}` | `"11 يومًا"` |  |
| `{"n":99,"unit":"day"}` | `"99 يومًا"` |  |
| `{"n":100,"unit":"day"}` | `"100 يوم"` |  |
| `{"n":111,"unit":"day"}` | `"111 يومًا"` |  |

**المالك / Owner:** `@hayzo/arabic plural` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### G4 · 101 و102 حالة لا يحلها CLDR / 101 and 102

- **ما يحدث:** CLDR يصنّفهما other فينتج `١٠١ يوم`. الصياغة النحوية الكاملة بالعطف: `مئة يوم ويوم`، `مئة يوم ويومان`. في الواجهات تُستعمل الصيغة الرقمية المختصرة.
- **لماذا يفوت المطوّر:** التصنيف يبدو كأنه نحو كامل.
- **الأثر:** مراجع لغوي يعترض، أو مطوّر يعامل 101 كـ one.
- **القاعدة:** اتبع CLDR في الواجهة ولا تصف الناتج بأنه الصيغة النحوية التامة: needs review by a specialist.
- **Rule (EN):** Follow CLDR in UI; do not claim the result is the full grammatical phrasing.

**اختبار / Test** `pluralCategory(input)`

| input | expected | note |
|---|---|---|
| `101` | `"other"` |  |
| `102` | `"other"` |  |
| `201` | `"other"` |  |
| `1001` | `"other"` |  |

**المالك / Owner:** `@hayzo/arabic plural` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** CLDR؛ النحو يصوغ 101 و102 بالعطف · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### G5 · تأنيث العدد وتذكيره عند كتابته بالحروف / Gender polarity when numbers are spelled out

- **ما يحدث:** 3–10 تخالف جنس المفرد: `ثلاثة أيام` و`ثلاث دقائق`. و1–2 توافقان. و11–12 يوافق جزآها، و13–19 يخالف أولها ويوافق ثانيها. والعبرة بالمفرد لا بالجمع.
- **لماذا يفوت المطوّر:** الرقم المكتوب بالأرقام يخفي المشكلة، فتظهر في التفقيط والقراءة الصوتية.
- **الأثر:** شيك أو قارئ شاشة يقول `ثلاثة دقائق`.
- **القاعدة:** أي دالة تحوّل العدد إلى كلمات تطلب جنس المفرد إلزاميًا.
- **Rule (EN):** Any number-to-words function must require the singular noun's gender.

**اختبار / Test** `spellCount(input)`

| input | expected | note |
|---|---|---|
| `{"n":3,"unit":"day"}` | `"ثلاثة أيام"` |  |
| `{"n":3,"unit":"minute"}` | `"ثلاث دقائق"` |  |
| `{"n":8,"unit":"minute"}` | `"ثماني دقائق"` |  |
| `{"n":11,"unit":"day"}` | `"أحد عشر يومًا"` |  |
| `{"n":11,"unit":"minute"}` | `"إحدى عشرة دقيقة"` |  |
| `{"n":15,"unit":"day"}` | `"خمسة عشر يومًا"` |  |
| `{"n":15,"unit":"minute"}` | `"خمس عشرة دقيقة"` |  |

**المالك / Owner:** `@hayzo/arabic plural`، `@hayzo/arabic number` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### G6 · المثنى يتغير بعد حرف الجر والظرف / The dual changes case

- **ما يحدث:** `دقيقتان` مرفوعة، وبعد `خلال` أو `منذ` أو `قبل` تصبح `دقيقتين`. لذلك لا تُركَّب الجملة من `قبل` + ناتج دالة العد. `Intl.RelativeTimeFormat` يعطي `قبل دقيقتين` (نُفّذ).
- **لماذا يفوت المطوّر:** التركيب بالقطع يعمل في بقية الصيغ.
- **الأثر:** `خلال دقيقتان` و`تم حذف ملفان` بدل `ملفين`.
- **القاعدة:** لكل اسم صيغتان للمثنى. الرسالة الكاملة هي وحدة الترجمة لا أجزاؤها.
- **Rule (EN):** Store both dual cases per noun; translate whole messages, never fragments.

**اختبار / Test** `relativeMinutes(input)`

| input | expected | note |
|---|---|---|
| `-2` | `"قبل دقيقتين"` |  |
| `2` | `"خلال دقيقتين"` |  |
| `-3` | `"قبل 3 دقائق"` |  |
| `-11` | `"قبل 11 دقيقة"` |  |

**المالك / Owner:** `@hayzo/arabic plural`، `@hayzo/arabic date`، `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو؛ CLDR relative time · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### G7 · جمع التكسير لا يُشتق / Broken plurals cannot be generated

- **ما يحدث:** `ملف → ملفات` لكن `رسالة → رسائل` و`شهر → أشهر` (ومثلها `شهور`) و`عميل → عملاء`. إلصاق `ات` بكل اسم خطأ.
- **لماذا يفوت المطوّر:** الإنجليزية تكتفي بـ s.
- **الأثر:** `رسالات` و`عميلات` (وهي جمع المؤنث، بمعنى مختلف).
- **القاعدة:** ابحث في معجم مراجَع. الاسم الناقص خطأ صريح وقت البناء، لا تخمين.
- **Rule (EN):** Look up a reviewed lexicon; a missing noun is an explicit error, not a guess.

**اختبار / Test** `lookupPlural(input)`

| input | expected | note |
|---|---|---|
| `"رسالة"` | `"رسائل"` |  |
| `"ملف"` | `"ملفات"` |  |
| `"عميل"` | `"عملاء"` |  |
| `"زرزور"` | `"error:missing-plural"` |  |

**المالك / Owner:** `@hayzo/arabic plural` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** جمع التكسير سماعي في معظمه · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### G8 · اسم العملة بعد المليون وفي CLDR / Currency nouns after million, and uneven CLDR data

- **ما يحدث:** بعد مئة وألف ومليون يأتي الاسم مفردًا مجرورًا: `٣ ملايين جنيه` لا `جنيهات`. وبيانات CLDR 48 غير متساوية: EGP يعطي `3 جنيهات مصرية`، وSAR يعطي `3 ريال سعودي` بلا تصريف، والمختصر القصير يعطي `٣ مليون` والطويل `٣ ملايين` (نُفّذ).
- **لماذا يفوت المطوّر:** يُختار الجمع من الرقم الظاهر 3 لا من القيمة.
- **الأثر:** `٣ ملايين جنيهات`، وواجهة سعودية تعرض `٣ ريال`.
- **القاعدة:** بعد ألف/مليون: صيغة other. ولأسماء العملات معجم خاص بدل الاعتماد على CLDR.
- **Rule (EN):** After thousand/million use the "other" form. Keep our own currency-noun lexicon.

**اختبار / Test** `compactMoney(input)`

| input | expected | note |
|---|---|---|
| `{"n":3000000,"noun":"جنيه"}` | `"3 ملايين جنيه"` |  |
| `{"n":3,"noun":"جنيه"}` | `"3 جنيهات"` |  |
| `{"n":3,"noun":"ريال"}` | `"3 ريالات"` |  |
| `{"n":11,"noun":"ريال"}` | `"11 ريالًا"` |  |
| `{"n":11000000,"noun":"جنيه"}` | `"11 مليون جنيه"` |  |

**المالك / Owner:** `@hayzo/arabic money`، `@hayzo/arabic number`، `@hayzo/arabic plural` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو؛ بيانات CLDR 48 · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### G9 · الترتيب له جنس وليس له لاحقة / Ordinals carry gender

- **ما يحدث:** لا يوجد مقابل لـ 1st. `Intl.PluralRules("ar",{type:"ordinal"})` يعيد other دائمًا. والصيغة تطابق المعدود: `اليوم الأول` و`المرة الأولى`، وفي المركب يتطابق الجزآن: `الثانية عشرة`.
- **لماذا يفوت المطوّر:** فئة واحدة توحي بأن لا مشكلة.
- **الأثر:** `المرحلة الثالث`.
- **القاعدة:** اطلب الجنس. بلا جنس استخدم رقمًا مجردًا: `المرحلة ٣`.
- **Rule (EN):** Require gender; without it use a plain numeral ("المرحلة ٣").

**اختبار / Test** `ordinal(input)`

| input | expected | note |
|---|---|---|
| `{"n":1,"gender":"m"}` | `"الأول"` |  |
| `{"n":1,"gender":"f"}` | `"الأولى"` |  |
| `{"n":3,"gender":"f"}` | `"الثالثة"` |  |
| `{"n":11,"gender":"m"}` | `"الحادي عشر"` |  |
| `{"n":12,"gender":"f"}` | `"الثانية عشرة"` |  |

**المالك / Owner:** `@hayzo/arabic plural`، `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو؛ CLDR ordinal (ar) فئة واحدة · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### G10 · الصفة والفعل يتبعان المعدود / Adjectives agree too

- **ما يحدث:** جمع غير العاقل يوصف بالمفرد المؤنث: `٣ عناصر محددة`، والمثنى `عنصران محددان`، ومع many `١١ عنصرًا محددًا`. لا يكفي تصريف الاسم وحده.
- **لماذا يفوت المطوّر:** القالب يصرّف الاسم ويثبّت الصفة.
- **الأثر:** `٣ عناصر محدد`.
- **القاعدة:** الرسالة كلها داخل كل فئة، بما فيها الصفة.
- **Rule (EN):** Put the whole phrase, adjective included, inside each plural form.

**اختبار / Test** `selectedItems(input)`

| input | expected | note |
|---|---|---|
| `1` | `"عنصر واحد محدد"` |  |
| `2` | `"عنصران محددان"` |  |
| `3` | `"3 عناصر محددة"` |  |
| `11` | `"11 عنصرًا محددًا"` |  |
| `100` | `"100 عنصر محدد"` |  |

**المالك / Owner:** `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · needs review by a specialist · **المصدر / Source:** قواعد العدد والمعدود في كتب النحو · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

## W — الصياغة / wording

### W1 · صيغة الأمر تفترض مذكرًا / Gendered imperatives

- **ما يحدث:** `اختر` و`أدخل` للمذكر، و`اختاري` للمؤنث. البدائل: مصدر (`اختيار`، `حفظ`)، أو `يُرجى الاختيار`، أو صيغة مبنية للمجهول. لكل بديل نبرة مختلفة، وبعضها رسمي.
- **لماذا يفوت المطوّر:** You محايدة في الإنجليزية.
- **الأثر:** نصف المستخدمين يُخاطَبون بصيغة غيرهم.
- **القاعدة:** ادعم `m`/`f`/`neutral` لكل رسالة، والافتراضي neutral عند جهل المخاطَب. لا تستنتج الجنس من الاسم.
- **Rule (EN):** Support m/f/neutral message variants; default to neutral. Never infer gender from a name.

**اختبار / Test** `genderedText(input)`

| input | expected | note |
|---|---|---|
| `{"key":"choose","gender":null}` | `"اختيار"` |  |
| `{"key":"choose","gender":"m"}` | `"اختر"` |  |
| `{"key":"choose","gender":"f"}` | `"اختاري"` |  |

**المالك / Owner:** `@hayzo/arabic messages`، `@hayzo/audit` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · **المصدر / Source:** اختيار أسلوبي · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### W2 · ترقيم لاتيني داخل جملة عربية / Latin punctuation in Arabic copy

- **ما يحدث:** الفاصلة `،` U+060C والمنقوطة `؛` U+061B والاستفهام `؟` U+061F. علامة `?` لا تنعكس تلقائيًا في RTL لأنها ليست Bidi_Mirrored. ولا مسافة قبل العلامة.
- **لماذا يفوت المطوّر:** لوحة المفاتيح الإنجليزية، أو توقع أن المتصفح يقلبها.
- **الأثر:** `هل أنت متأكد?`
- **القاعدة:** في نصوصنا: أبلغ عن `, ; ?` بعد حرف عربي، ولا تمسّ الأرقام والروابط والكود.
- **Rule (EN):** In product copy flag , ; ? following an Arabic letter; leave numbers, URLs and code alone.

**اختبار / Test** `arabicPunctuation(input)`

| input | expected | note |
|---|---|---|
| `"هل أنت متأكد?"` | `"هل أنت متأكد؟"` |  |
| `"الاسم, العنوان"` | `"الاسم، العنوان"` |  |
| `"1,234 ريال"` | `"1,234 ريال"` |  |
| `"https://a.co/?q=1"` | `"https://a.co/?q=1"` |  |

**المالك / Owner:** `@hayzo/audit`، `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode: U+060C, U+061B, U+061F؛ عرف طباعي عام في العربية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### W3 · علامات الاقتباس: بعضها ينعكس وبعضها لا / Quotation marks: some mirror, some do not

- **ما يحدث:** `«»` و`()` تنعكس في RTL، أما `“”` وU+0022 و`/` و`→` فلا. لذلك تُكتب `«` أولًا دائمًا منطقيًا، بينما `“…”` قد تظهر بانحناء معكوس.
- **لماذا يفوت المطوّر:** تُختار العلامة بالنظر لا بالمنطق.
- **الأثر:** أقواس معكوسة بعد «إصلاح» يدوي، وسهم يشير إلى الجهة الخطأ.
- **القاعدة:** اكتب علامة الفتح أولًا ولا تبدّل يدويًا. نوع العلامة خيار في الأسلوب.
- **Rule (EN):** Write the opening mark first logically and never swap by hand. The mark style is an option.

**اختبار / Test** `mirrors(input)`

| input | expected | note |
|---|---|---|
| `"«"` | `true` |  |
| `"("` | `true` |  |
| `"“"` | `false` |  |
| `"→"` | `false` |  |
| `"؟"` | `false` |  |

**المالك / Owner:** `@hayzo/arabic messages`، `@hayzo/arabic bidi` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · **المصدر / Source:** Bidi_Mirrored حقيقة؛ اختيار الشكل أسلوب · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### W4 · الاختصارات القليلة ملتبسة / The few abbreviations are ambiguous

- **ما يحدث:** `م` قد تعني مساءً أو ميلاديًا أو مترًا. و`هـ` تُكتب بتطويل (U+0647 U+0640)؛ فالهاء وحدها تشبه ٥. وتُكتب `إلخ` بهمزة تحت الألف.
- **لماذا يفوت المطوّر:** الاختصار يبدو توفيرًا للمساحة كما في الإنجليزية.
- **الأثر:** `٥ م`: خمسة أمتار أم الخامسة مساءً؟
- **القاعدة:** حدّد المعنى في الكود واكتب الكلمة كاملة حين يتسع المكان.
- **Rule (EN):** Model the meaning explicitly and prefer the full word where space allows.

**اختبار / Test** `expandAbbreviation(input)`

| input | expected | note |
|---|---|---|
| `{"text":"م","meaning":"pm"}` | `"مساءً"` |  |
| `{"text":"م","meaning":"gregorian"}` | `"ميلادي"` |  |
| `{"text":"م","meaning":"metre"}` | `"متر"` |  |
| `{"text":"هـ","meaning":"hijri"}` | `"هجري"` |  |

**المالك / Owner:** `@hayzo/arabic messages`، `@hayzo/arabic date` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · **المصدر / Source:** عرف كتابي؛ CLDR يستخدم `هـ` و`ص` و`م` · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### W5 · يناير أم كانون الثاني أم جانفي / Gregorian month names by region

- **ما يحدث:** يناير في مصر والخليج، و`كانون الثاني` في الشام والعراق، و`جانفي` في تونس والجزائر، وفي المغرب `يناير` لكن `غشت` و`دجنبر`.
- **لماذا يفوت المطوّر:** `ar` تُعامل كلغة موحّدة.
- **الأثر:** مستخدم تونسي يرى `أغسطس`، أو `تشرين` غامضة لمصري.
- **القاعدة:** اسم الشهر من المنطقة لا من اللغة. منطقة بلا بيانات = غير مدعومة.
- **Rule (EN):** Month names come from region, not language. No data means unsupported.

**اختبار / Test** `monthName(input)`

| input | expected | note |
|---|---|---|
| `{"region":"EG","month":8}` | `"أغسطس"` |  |
| `{"region":"LB","month":1}` | `"كانون الثاني"` |  |
| `{"region":"TN","month":1}` | `"جانفي"` |  |
| `{"region":"MA","month":8}` | `"غشت"` |  |
| `{"region":"MA","month":12}` | `"دجنبر"` |  |

**المالك / Owner:** `@hayzo/arabic date` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** CLDR 48 (نُفّذ) · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### W6 · ص/م و24 ساعة / ص/م vs 24-hour clock

- **ما يحدث:** `ar-EG` يعطي `٣:٠٥ م` وبعد منتصف الليل `١٢:٠٥ ص`. و`ar-MA` يعطي `15:05`.
- **لماذا يفوت المطوّر:** يُنقل AM/PM حرفيًا.
- **الأثر:** موعد `12:05 ص` يُفهم ظهرًا.
- **القاعدة:** نظام الساعة إعداد مستقل؛ وللأوقات قرب منتصف الليل أضف اليوم.
- **Rule (EN):** Hour cycle is its own setting; near midnight also show the day.

**اختبار / Test** `shortTime(input)`

| input | expected | note |
|---|---|---|
| `{"region":"EG","time":"15:05"}` | `"٣:٠٥ م"` |  |
| `{"region":"EG","time":"00:05"}` | `"١٢:٠٥ ص"` |  |
| `{"region":"MA","time":"15:05"}` | `"15:05"` |  |

**المالك / Owner:** `@hayzo/arabic date` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** CLDR 48 (نُفّذ) · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### W7 · بداية الأسبوع ونهايته / Week start and weekend

- **ما يحدث:** حسب CLDR 48: مصر تبدأ السبت وعطلتها الجمعة والسبت، والسعودية تبدأ الأحد، والإمارات تبدأ الاثنين وعطلتها السبت والأحد، ومثلها لبنان وتونس والمغرب.
- **لماذا يفوت المطوّر:** «التقويم العربي يبدأ السبت».
- **الأثر:** موعد تسليم يقع في عطلة.
- **القاعدة:** خذها من المنطقة، واسمح بتجاوزها؛ العطلات الرسمية ليست من هذه البيانات.
- **Rule (EN):** Take from region data, overridable. Public holidays are not covered.

**اختبار / Test** `weekInfo(input)`

| input | expected | note |
|---|---|---|
| `"EG"` | `{"firstDay":6,"weekend":[5,6]}` |  |
| `"SA"` | `{"firstDay":7,"weekend":[5,6]}` |  |
| `"AE"` | `{"firstDay":1,"weekend":[6,7]}` |  |
| `"MA"` | `{"firstDay":1,"weekend":[6,7]}` |  |

**المالك / Owner:** `@hayzo/arabic date` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** CLDR 48 week data (نُفّذ) · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### W8 · الواو لا تُفصل / Conjunction و attaches to the next word

- **ما يحدث:** `أحمد وسارة` لا `أحمد و سارة`. و`Intl.ListFormat("ar")` يلتزم بذلك ويكرر الواو: `أحمد وسارة وعلي`، لكنه يلصقها باللاتيني أيضًا: `React وVue` (نُفّذ).
- **لماذا يفوت المطوّر:** تُركَّب القوائم بـ `join(" و ")`.
- **الأثر:** واو معلّقة في آخر السطر، وقائمة بفواصل على النمط الإنجليزي.
- **القاعدة:** استخدم `Intl.ListFormat`. قبل اللاتيني يجوز فصلها بمسافة أو تطويل: خيار أسلوبي.
- **Rule (EN):** Use Intl.ListFormat. Separating و before Latin text is a style option.

**اختبار / Test** `joinList(input)`

| input | expected | note |
|---|---|---|
| `["أحمد","سارة"]` | `"أحمد وسارة"` |  |
| `["أحمد","سارة","علي"]` | `"أحمد وسارة وعلي"` |  |
| `["React","Vue"]` | `"React وVue"` |  |

**المالك / Owner:** `@hayzo/arabic messages`، `@hayzo/arabic text` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قاعدة إملائية: الواو تتصل بما بعدها · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### W9 · إدراج متغير بعد حرف الجر / Interpolating after an attached preposition

- **ما يحدث:** `لـ{name}` مع `الشركة` يجب أن تصبح `للشركة`، ومع `اللجنة` تصبح `للجنة`، ومع `أحمد` تصبح `لأحمد`. ولا يكفي النص وحده: `ال` في `التزام` أصلية.
- **لماذا يفوت المطوّر:** القالب يبدو صالحًا مع الأسماء بلا `ال`.
- **الأثر:** `لـالشركة` في عنوان فاتورة.
- **القاعدة:** دالة تأخذ الكلمة وهل هي معرّفة بأل؛ أو أعد الصياغة: `إلى {name}`.
- **Rule (EN):** A helper that takes the word and whether it carries the article; or rephrase with a detached preposition ("إلى {name}").

**اختبار / Test** `attachLam(input)`

| input | expected | note |
|---|---|---|
| `{"word":"الشركة","definite":true}` | `"للشركة"` |  |
| `{"word":"اللجنة","definite":true}` | `"للجنة"` |  |
| `{"word":"أحمد","definite":false}` | `"لأحمد"` |  |
| `{"word":"التزام","definite":false}` | `"لالتزام"` |  |

**المالك / Owner:** `@hayzo/arabic messages` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قاعدة إملائية: اللام مع أل · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### W10 · «جارٍ التحميل» و«جاري التحميل» / جارٍ vs جاري

- **ما يحدث:** `جارٍ` اسم منقوص نكرة تُحذف ياؤه ويُنوَّن، و`جاري التحميل` شائعة جدًا في الواجهات ولها من يوجّهها على الإضافة. نفضّل عدم الجزم.
- **لماذا يفوت المطوّر:** يُنسخ النص من تطبيق آخر.
- **الأثر:** صيغتان في منتج واحد.
- **القاعدة:** اختر صيغة واحدة في معجم المنتج ونبّه إلى الخلط فقط. ويمكن تجنبها بـ `يتم التحميل…` أو `تحميل…`.
- **Rule (EN):** Pick one form in the product glossary and flag only inconsistency.

**اختبار / Test** `loadingLabel(input)`

| input | expected | note |
|---|---|---|
| `["جارٍ التحميل","جارٍ الحفظ"]` | `"consistent"` |  |
| `["جاري التحميل","جاري الحفظ"]` | `"consistent"` |  |
| `["جارٍ التحميل","جاري الحفظ"]` | `"mixed"` |  |

**المالك / Owner:** `@hayzo/arabic messages`، `@hayzo/audit` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · needs review by a specialist · **المصدر / Source:** مسألة الاسم المنقوص؛ الاستعمال متباين: needs review by a specialist · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## B — الاتجاه المختلط / bidi

### B1 · C++ تصبح ++C / Trailing symbols jump

- **ما يحدث:** المحارف المحايدة في آخر الكلمة اللاتينية تأخذ اتجاه الفقرة: `لغة C++` تظهر `++C`، و`#5` بعد عربي تظهر `5#`، و`@hayzo شكرا` تظهر `hayzo@`.
- **لماذا يفوت المطوّر:** داخل كلمة لاتينية وحدها يبدو كل شيء سليمًا.
- **الأثر:** اسم مستخدم أو لغة أو رقم طلب خاطئ الشكل.
- **القاعدة:** اعزل الوحدة كاملة مع رموزها، واترك ترقيم الجملة خارج العزل.
- **Rule (EN):** Isolate the whole token with its symbols; keep sentence punctuation outside.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"لغة C++","base":"rtl"}` | `["+","+","C"," ","لغة"]` |  |
| `{"text":"لغة \u2066C++\u2069","base":"rtl"}` | `["C++"," ","لغة"]` |  |
| `{"text":"طلب #5","base":"rtl"}` | `["5","#"," ","طلب"]` |  |
| `{"text":"\u2066@hayzo\u2069 شكرا","base":"rtl"}` | `["شكرا"," ","@hayzo"]` |  |

**المالك / Owner:** `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9؛ الترتيب محسوب بـ bidi-js · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### B2 · علامة + تذهب إلى آخر الهاتف / Phone numbers in Arabic sentences

- **ما يحدث:** `هاتف +20 10 1234 5678` في فقرة RTL تظهر `5678 1234 10 20+`.
- **لماذا يفوت المطوّر:** الرقم وحده في خانة `dir=ltr` سليم.
- **الأثر:** عميل يطلب رقمًا مقلوبًا من رسالة أو فاتورة.
- **القاعدة:** كل هاتف داخل نص حر يُكتشف ويُعزل LTR كقطعة واحدة.
- **Rule (EN):** Detect phones in free text and isolate each as one LTR unit.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"هاتف +20 10 1234","base":"rtl"}` | `["1234"," ","10"," ","20","+"," ","هاتف"]` |  |
| `{"text":"هاتف \u2066+20 10 1234\u2069","base":"rtl"}` | `["+20 10 1234"," ","هاتف"]` |  |
| `{"text":"هاتف +201012","base":"rtl"}` | `["201012","+"," ","هاتف"]` |  |

**المالك / Owner:** `@hayzo/arabic phone`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9؛ الترتيب محسوب بـ bidi-js · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### B3 · فخ أول حرف قوي / First-strong trap

- **ما يحدث:** `dir="auto"` يحكم بأول حرف قوي: `React مكتبة رائعة` تصبح فقرة LTR رغم أنها عربية.
- **لماذا يفوت المطوّر:** auto يبدو حلًا عامًا.
- **الأثر:** تعليقات تتبادل المحاذاة، ونقطة النهاية في الجهة الخطأ.
- **القاعدة:** للمحتوى الحر: الاتجاه من غالب الكلمات، ودون كلمات قوية يورث من السياق.
- **Rule (EN):** For free text use the dominant script by words; with no strong characters, inherit.

**اختبار / Test** `dominantDir(input)`

| input | expected | note |
|---|---|---|
| `"React مكتبة رائعة"` | `"rtl"` |  |
| `"Hello يا world"` | `"ltr"` |  |
| `"12345"` | `null` |  |
| `"أحمد Khaled"` | `"rtl"` |  |

**المالك / Owner:** `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9 (P2, P3)؛ HTML dir=auto. قاعدة الأغلبية اختيار تصميمي · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### B4 · حقل أرقام مع dir=auto / dir=auto with digits only

- **ما يحدث:** الأرقام ليست قوية، لذلك تعود القيمة الرقمية أو الفارغة مع `dir="auto"` إلى LTR حتى في صفحة عربية، ثم يقفز الحقل عند أول حرف عربي.
- **لماذا يفوت المطوّر:** يُختبر الحقل ممتلئًا بنص.
- **الأثر:** مؤشر يبدأ يسارًا ثم ينتقل يمينًا.
- **القاعدة:** إن لم يوجد حرف قوي فاستخدم اتجاه الواجهة لا LTR الثابتة. وحقول المعرّفات LTR صراحة.
- **Rule (EN):** With no strong character use the interface direction. Identifier fields are explicitly LTR.

**اختبار / Test** `firstStrong(input)`

| input | expected | note |
|---|---|---|
| `"١٢٣"` | `null` |  |
| `""` | `null` |  |
| `"٣ ملفات"` | `"rtl"` |  |
| `"+20 A"` | `"ltr"` |  |

**المالك / Owner:** `@hayzo/arabic bidi`، `@hayzo/headless numeric-input` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** HTML dir=auto؛ UAX #9 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### B5 · الروابط والمسارات العربية تتبعثر / URLs and file paths

- **ما يحدث:** `/home/صور/ملف.txt` في LTR تظهر `/home/ملف/صور.txt` لأن المقطعين العربيين يندمجان في مجرى واحد. والعزل حول المسار كله لا يكفي.
- **لماذا يفوت المطوّر:** المسارات تُجرَّب لاتينية.
- **الأثر:** مستخدم يقرأ مجلدًا مكان آخر.
- **القاعدة:** للعرض: LTR للمسار كله، وعزل مستقل لكل مقطع. للنسخ: القيمة الأصلية بلا محارف عزل.
- **Rule (EN):** Display: LTR container plus an isolate per segment. Copy: the raw value without isolates.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"/home/صور/ملف.txt","base":"ltr"}` | `["/home/","ملف","/","صور",".txt"]` |  |
| `{"text":"/home/\u2068صور\u2069/\u2068ملف\u2069.txt","base":"ltr"}` | `["/home/","صور","/","ملف",".txt"]` |  |
| `{"text":"C:\\\u2068ملفات\u2069\\\u2068صور\u2069","base":"ltr"}` | `["C:\\","ملفات","\\","صور"]` |  |

**المالك / Owner:** `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9؛ الترتيب محسوب بـ bidi-js · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

### B6 · قيمة مجهولة الاتجاه داخل رسالة / Interpolated values need isolation

- **ما يحدث:** اسم مستخدم لاتيني أو عربي داخل قالب يؤثر في ترتيب ما حوله. في HTML استخدم `<bdi>`، وفي النص الصرف (إشعار، عنوان نافذة) FSI/PDI. ولا تُدرجهما في قيمة مخزّنة أو CSV.
- **لماذا يفوت المطوّر:** القالب يُختبر بأسماء بلغة الواجهة.
- **الأثر:** إشعار: `!مرحبا said Ali`.
- **القاعدة:** كل قيمة نصية متغيرة تُعزل مرة واحدة عند العرض، وتُزال محارف العزل عند النسخ والتخزين.
- **Rule (EN):** Isolate every interpolated string once at render time; strip isolates on copy and storage.

**اختبار / Test** `isolateValue(input)`

| input | expected | note |
|---|---|---|
| `"Ali"` | `"\u2068Ali\u2069"` |  |
| `"علي"` | `"\u2068علي\u2069"` |  |
| `""` | `""` | empty stays empty |
| `"\u2068Ali\u2069"` | `"\u2068Ali\u2069"` | idempotent |

**المالك / Owner:** `@hayzo/arabic messages`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9 (FSI U+2068, PDI U+2069) · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### B7 · IBAN: العزل الجزئي أسوأ من لا شيء / Partially isolated codes

- **ما يحدث:** `رقم EG38 0019 0005` بلا عزل تظهر صحيحة، لأن الأرقام تتبع الحرف اللاتيني. لكن عزل `EG38` وحدها يفصلها عن بقية الأرقام فتظهر `0005 0019 EG38`.
- **لماذا يفوت المطوّر:** عزل «الكلمة اللاتينية» يبدو دائمًا آمنًا.
- **الأثر:** رقم حساب مقلوب داخل نص. `scriptRuns` الحالية تقع فيه.
- **القاعدة:** يمتد العزل إلى مجموعات الأرقام التالية للرمز، أو يُكتشف المعرّف كقطعة واحدة.
- **Rule (EN):** Extend the isolate over digit groups that continue the code.

**اختبار / Test** `visual(input)`

| input | expected | note |
|---|---|---|
| `{"text":"رقم EG38 0019 0005","base":"rtl"}` | `["EG38 0019 0005"," ","رقم"]` |  |
| `{"text":"رقم \u2066EG38\u2069 0019 0005","base":"rtl"}` | `["0005"," ","0019"," ","EG38"," ","رقم"]` | the failure |
| `{"text":"رقم \u2066EG38 0019 0005\u2069","base":"rtl"}` | `["EG38 0019 0005"," ","رقم"]` |  |

**المالك / Owner:** `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9؛ الترتيب محسوب بـ bidi-js · **التحقق / Checked:** حُسب بـ bidi-js / computed with bidi-js

## I — الكتابة والإدخال / input

### I1 · مفتاح «لا» يكتب محرفين / The lam-alef key

- **ما يحدث:** مفتاح `لا` (موضع B في التخطيط العربي 101) يدرج U+0644 U+0627. فشرط `event.key.length === 1` قد يتجاهله، وقد يتجاوز الإدخال حدًا بقي منه محرف واحد.
- **لماذا يفوت المطوّر:** مفتاح = حرف.
- **الأثر:** القفز بالكتابة لا يعمل مع `لا`.
- **القاعدة:** اقبل `key` نصًا مطبوعًا إن كان كله حروفًا أو أرقامًا أو علامات، لا بطوله. الأسماء مثل `Enter` تُستبعد بقائمة.
- **Rule (EN):** Treat a key as text by content, not length: exclude named keys, accept multi-character Arabic strings.

**اختبار / Test** `keyToText(input)`

| input | expected | note |
|---|---|---|
| `"لا"` | `"لا"` |  |
| `"ب"` | `"ب"` |  |
| `"Enter"` | `null` |  |
| `"a"` | `"a"` |  |
| `"لأ"` | `"لأ"` |  |

**المالك / Owner:** `@hayzo/headless typeahead`، `@hayzo/headless combobox` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode: لام ألف محرفان؛ قيمة `key` من المعرفة وتحتاج تجربة أجهزة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### I2 · ى/ي وة/ه في آخر الكلمة / Final ى/ي and ة/ه habits

- **ما يحدث:** في مصر تُكتب الياء النهائية كثيرًا بلا نقط: `على` تعني الاسم `علي`. وتُكتب `فاطمه` بدل `فاطمة` في بلدان عدة. لكن الطيّ يدمج `على/علي`، و`منى/مني`، و`كرة/كره`، و`مكتبة/مكتبه` (مكتبه = مكتب + ضمير).
- **لماذا يفوت المطوّر:** المطوّر يراه خطأ إملائيًا نادرًا.
- **الأثر:** مصدر شائع للسجلات المكررة وللبحث الفارغ في أسماء العملاء. والافتراضي الحالي لا يطوي أيًا منهما.
- **القاعدة:** للأسماء والمنتجات: اطوِ `ى→ي` و`ة→ه` عند الاسترجاع مع تقديم المطابق حرفيًا. للحقول الدقيقة: لا طيّ.
- **Rule (EN):** For names and products fold ى→ي and ة→ه at retrieval, ranking exact spelling first. No folding for exact fields.

**اختبار / Test** `foldEgyptian(input)`

| input | expected | note |
|---|---|---|
| `"على"` | `"علي"` |  |
| `"فاطمة"` | `"فاطمه"` |  |
| `"مصطفى"` | `"مصطفي"` |  |
| `"كرة"` | `"كره"` | collides with كره (hated) |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic names` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** عادة كتابية شائعة في مصر؛ الأزواج الدلالية حقيقة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### I3 · حقول الأرقام ترفض أرقام المستخدم / Numeric fields that reject Arabic digits

- **ما يحدث:** `<input type="number">` قيمته الصالحة أرقام ASCII، و`pattern="[0-9]*"` يرفض `١٢٣`. و`inputmode` يختار لوحة ولا يضمن مجموعة الأرقام: قد تعطي أرقامًا مشرقية فقط بحسب إعداد الجهاز ولغته.
- **لماذا يفوت المطوّر:** المحاكي على الإنجليزية.
- **الأثر:** رمز تحقق صحيح والزر معطّل.
- **القاعدة:** استخدم `type="text"` مع `inputmode="numeric"` أو `decimal`، واقبل المجموعات الثلاث.
- **Rule (EN):** Use type="text" with inputmode and accept all three digit sets.

**اختبار / Test** `acceptsNumericInput(input)`

| input | expected | note |
|---|---|---|
| `"١٢٣٤٥٦"` | `true` |  |
| `"۱۲۳"` | `true` |  |
| `"123"` | `true` |  |
| `"12a"` | `false` |  |

**المالك / Owner:** `@hayzo/headless numeric-input`، `@hayzo/react`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** HTML: قيمة type=number رقم عشري ASCII؛ سلوك لوحات الهاتف من المعرفة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### I4 · اختصارات لا تعمل مع لوحة عربية / Shortcuts under an Arabic layout

- **ما يحدث:** مع التخطيط العربي 101 يعطي موضع K الحرف `ن`، فلا ينجح `event.key === "k"`. أما `event.code` فيبقى `KeyK`.
- **لماذا يفوت المطوّر:** اللوحة الإنجليزية مفعّلة أثناء التطوير.
- **الأثر:** `Ctrl+K` لا يعمل لأغلب المستخدمين العرب أثناء الكتابة.
- **القاعدة:** طابق `key` إن كان لاتينيًا، وإلا فارجع إلى `code`. لا تعتمد `code` وحده؛ فهو يخطئ مع AZERTY.
- **Rule (EN):** Match key when it is Latin, otherwise fall back to code. Do not use code alone (AZERTY).

**اختبار / Test** `matchShortcut(input)`

| input | expected | note |
|---|---|---|
| `{"key":"k","code":"KeyK","want":"k"}` | `true` |  |
| `{"key":"ن","code":"KeyK","want":"k"}` | `true` |  |
| `{"key":"ن","code":"KeyJ","want":"k"}` | `false` |  |
| `{"key":"a","code":"KeyQ","want":"q"}` | `false` | AZERTY |

**المالك / Owner:** `@hayzo/headless keyboard`، `@hayzo/react` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UI Events: `key` يتبع التخطيط و`code` الموضع؛ التخطيط 101 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### I5 · كتابة بلوحة خاطئة / Wrong-layout typing

- **ما يحدث:** من نسي تبديل اللوحة يكتب `lpl]` وهو يقصد `محمد`، أو `اثممخ` ويقصد `hello`. التحويل يعتمد على التخطيط، ويختلف Mac و102 في بعض المواضع.
- **لماذا يفوت المطوّر:** الظاهرة غير معروفة لمن يكتب بلغة واحدة.
- **الأثر:** بحث بلا نتائج ثم مغادرة.
- **القاعدة:** عند غياب النتائج فقط اقترح التحويل، ولا تطبّقه تلقائيًا.
- **Rule (EN):** Only when there are no results, suggest the converted query; never apply it silently.

**اختبار / Test** `swapLayout(input)`

| input | expected | note |
|---|---|---|
| `"lpl]"` | `"محمد"` |  |
| `"sghl"` | `"سلام"` |  |
| `"اثممخ"` | `"hello"` |  |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/headless combobox` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · **المصدر / Source:** تخطيط Windows العربي 101؛ ميزة اختيارية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### I6 · التركيب ليس لليابانية وحدها / Composition events with Arabic

- **ما يحدث:** لوحات Android تستخدم أحداث التركيب أثناء كتابة العربية أيضًا، وكثيرًا ما يصل `keydown` بلا مفتاح مفيد. إعادة كتابة القيمة أثناء التركيب تكرر الحروف أو تنقل المؤشر.
- **لماذا يفوت المطوّر:** العربية لا تحتاج IME على سطح المكتب.
- **الأثر:** `محمممد` على الهاتف فقط.
- **القاعدة:** أثناء `isComposing` أبقِ النص خامًا؛ طبّع عند انتهاء التركيب أو فقدان التركيز. لا تعتمد على `keydown` للترشيح.
- **Rule (EN):** While composing keep the raw value; normalise at compositionend or blur. Do not filter via keydown.

**اختبار / Test** `nextValue(input)`

| input | expected | note |
|---|---|---|
| `{"raw":"١٢","composing":true}` | `"١٢"` |  |
| `{"raw":"١٢","composing":false}` | `"12"` |  |
| `{"raw":"مح","composing":true}` | `"مح"` |  |

**المالك / Owner:** `@hayzo/headless numeric-input`، `@hayzo/headless combobox`، `@hayzo/react` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UI Events / Input Events؛ سلوك Android من المعرفة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## S — الترتيب / collation

### S1 · ترتيب الترميز ليس ترتيب الأبجدية / Code point order is not alphabetical

- **ما يحدث:** `sort()` يضع `آدم، أحمد، أمل، إبراهيم` قبل كل ما يبدأ بـ `ا`، و`گ` و`ک` بعد `ي`.
- **لماذا يفوت المطوّر:** النتيجة تبدو مرتبة تقريبًا.
- **الأثر:** `احمد` يبعد صفحات عن `أحمد`.
- **القاعدة:** استخدم `Intl.Collator("ar")` لكل قائمة معروضة.
- **Rule (EN):** Use Intl.Collator("ar") for every displayed list.

**اختبار / Test** `sortAr(input)`

| input | expected | note |
|---|---|---|
| `["بدر","احمد","أمل","أحمد"]` | `["أحمد","احمد","أمل","بدر"]` |  |
| `["ي","ک","ل"]` | `["ک","ل","ي"]` |  |
| `["ت","ة","ب"]` | `["ب","ة","ت"]` |  |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/headless` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** Unicode collation (CLDR ar) — نُفّذ · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### S2 · Collator بحساسية base ليس بحثًا متسامحًا / sensitivity:"base" is not tolerant search

- **ما يحدث:** يساوي `سأل` بـ `سئل`، و`ى` بـ `ي`، و`ة` بـ **`ت`** لا `ه`. ولا يساوي `آ` بـ `ا`، ولا `فائز` بـ `فايز`، ولا `ک` بـ `ك`.
- **لماذا يفوت المطوّر:** يُنصح به كحل جاهز للبحث.
- **الأثر:** `فاطمة` لا تطابق `فاطمه`، و`آدم` لا يطابق `ادم`.
- **القاعدة:** للترتيب فقط. المطابقة بمفتاح طيّ صريح.
- **Rule (EN):** Use it for sorting only; match with an explicit folding key.

**اختبار / Test** `baseEqual(input)`

| input | expected | note |
|---|---|---|
| `["مُحَمَّد","محمد"]` | `true` |  |
| `["مكتبة","مكتبه"]` | `false` |  |
| `["ة","ت"]` | `true` |  |
| `["آمن","أمن"]` | `false` |  |
| `["مسؤول","مسئول"]` | `true` |  |

**المالك / Owner:** `@hayzo/arabic search` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** CLDR 48 / ICU 78 — نُفّذ · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### S3 · الزهراني تحت الألف أم الزاي / Ignoring ال in sorting and section headers

- **ما يحدث:** `Intl.Collator("ar")` لا يتجاهل `ال`: `الزهراني` يأتي بين `أحمد` و`أمل` (نُفّذ). وعناوين الأقسام يجب أن تجمع `أ إ آ ا` تحت `ا`.
- **لماذا يفوت المطوّر:** القائمة تُختبر بأسماء بلا `ال`.
- **الأثر:** نصف جهات الاتصال تحت حرف الألف.
- **القاعدة:** خيار `ignoreArticle` لأسماء معلومة التعريف؛ والافتراضي عدم التجاهل مع إعلان ذلك. `ال` الأصلية لا تُحذف.
- **Rule (EN):** Offer ignoreArticle as an option, default off; never strip a root ال.

**اختبار / Test** `indexLetter(input)`

| input | expected | note |
|---|---|---|
| `{"name":"إبراهيم","ignoreArticle":false}` | `"ا"` |  |
| `{"name":"الزهراني","ignoreArticle":false}` | `"ا"` |  |
| `{"name":"الزهراني","ignoreArticle":true}` | `"ز"` |  |
| `{"name":"آدم","ignoreArticle":true}` | `"ا"` |  |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/arabic names`، `@hayzo/headless` · **الحالة / Status:** اختيار أسلوبي: خيار غير مُلزم / style choice · **المصدر / Source:** عرف فهرسة: كثير من الفهارس العربية يتجاهل أل، وليس كلها · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### S4 · أرقام داخل النص وقوائم مختلطة / Digits inside strings, mixed scripts

- **ما يحدث:** Collator يساوي `١` و`1` و`۱` قيمةً. لكن دون `numeric:true` يأتي `ملف ١٠` قبل `ملف 2`. ومع `ar` تسبق الأسماء العربية اللاتينية، ومع `en` العكس.
- **لماذا يفوت المطوّر:** تُختبر القائمة بأقل من عشرة عناصر.
- **الأثر:** ترتيب ملفات خاطئ، وترتيب يتغير بتغير لغة الواجهة.
- **القاعدة:** `numeric: true` لأسماء الملفات والعناوين، ولغة الترتيب صريحة.
- **Rule (EN):** Use numeric:true for titles and file names, with an explicit locale.

**اختبار / Test** `sortNumericAr(input)`

| input | expected | note |
|---|---|---|
| `["ملف ١٠","ملف 2","ملف ١"]` | `["ملف ١","ملف 2","ملف ١٠"]` |  |
| `["Ali","أحمد"]` | `["أحمد","Ali"]` |  |
| `["بند ۳","بند ٢","بند 1"]` | `["بند 1","بند ٢","بند ۳"]` |  |

**المالك / Owner:** `@hayzo/arabic search`، `@hayzo/headless` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** CLDR 48 — نُفّذ · **التحقق / Checked:** نُفّذ على Node 22 مباشرة / run on Node 22

### S5 · تعداد البنود: أ ب ج د / List markers use abjad order

- **ما يحدث:** تعداد البنود بالعربية يتبع عادةً ترتيب أبجد `أ ب ج د هـ و`، لا الهجائي `أ ب ت ث`. وللمغرب العربي ترتيب أبجدي مختلف في بعض الحروف.
- **لماذا يفوت المطوّر:** يُترجم a, b, c بترتيب لوحة الحروف.
- **الأثر:** `البند ج` يشير إلى الثالث عند القانوني وإلى الخامس في الكود.
- **القاعدة:** الترتيب إعداد، والافتراضي abjad المشرقي للبنود القصيرة، والهجائي للفهارس.
- **Rule (EN):** Make the order a setting; default Mashriqi abjad for short outlines, alphabetical for indexes.

**اختبار / Test** `abjadMarker(input)`

| input | expected | note |
|---|---|---|
| `1` | `"أ"` |  |
| `2` | `"ب"` |  |
| `3` | `"ج"` |  |
| `4` | `"د"` |  |
| `5` | `"هـ"` |  |

**المالك / Owner:** `@hayzo/arabic text`، `@hayzo/styles` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · needs review by a specialist · **المصدر / Source:** CSS Counter Styles / W3C Ready-made Counter Styles: arabic-abjad وmaghrebi-abjad · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## Y — الطباعة / typography

### Y1 · تباعد الحروف يكسر الاتصال / letter-spacing breaks joining

- **ما يحدث:** العربية متصلة؛ وأي `letter-spacing` غير صفري يفصل الحروف أو يترك فجوات، بحسب المتصفح. و`text-transform: uppercase` بلا أثر.
- **لماذا يفوت المطوّر:** قيمة تصميم موروثة للعناوين اللاتينية.
- **الأثر:** عنوان مقطّع الحروف.
- **القاعدة:** `letter-spacing: 0` لكل نص عربي، وأبلغ عن غير ذلك.
- **Rule (EN):** letter-spacing must be 0/normal for Arabic text; report anything else.

**اختبار / Test** `lintCss(input)`

| input | expected | note |
|---|---|---|
| `"letter-spacing: 0.05em"` | `["letter-spacing"]` |  |
| `"letter-spacing: normal"` | `[]` |  |
| `"letter-spacing: 0"` | `[]` |  |
| `"word-break: break-all"` | `["word-break"]` |  |

**المالك / Owner:** `@hayzo/styles`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** W3C Arabic & Persian Layout Requirements (من المعرفة؛ تعذّر فتحها من البيئة)؛ CSS Text · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### Y2 · لا كسر داخل الكلمة ولا واصلة / No breaks or hyphenation inside a word

- **ما يحدث:** لا تُقسَّم الكلمة العربية آخر السطر بواصلة، و`و، ب، ل، ك` جزء مما بعدها. و`break-all` يقطعها فيتغير شكل الحروف. وللضبط: توزيع المسافات هو الأبسط، والكشيدة اختيار طباعي لا يُنفَّذ بإدراج U+0640 في النص.
- **لماذا يفوت المطوّر:** `overflow-wrap: anywhere` يُضاف لإصلاح الروابط الطويلة.
- **الأثر:** `مستش` في سطر و`فى` في التالي.
- **القاعدة:** للنص العربي: الكسر عند المسافات والواصلات القائمة فقط، و`anywhere` للروابط والرموز وحدها.
- **Rule (EN):** Break Arabic only at spaces (and existing break characters); reserve anywhere for URLs and codes.

**اختبار / Test** `breakOpportunities(input)`

| input | expected | note |
|---|---|---|
| `"وبالكتاب الجديد"` | `[9]` |  |
| `"مستشفى"` | `[]` |  |
| `"من\u00a0هنا الآن"` | `[7]` | NBSP is not a break |

**المالك / Owner:** `@hayzo/styles`، `@hayzo/arabic text` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #14؛ W3C Arabic & Persian Layout Requirements (من المعرفة؛ تعذّر فتحها من البيئة) · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### Y3 · التشكيل يُقصّ من فوق وتحت / Clipped stacked marks

- **ما يحدث:** شدة + فتحة فوق `أ` وكسرتان تحت الحرف تحتاج ارتفاعًا أكبر من اللاتيني. `line-height: 1` مع `overflow: hidden` يقصّها. المقدار يعتمد على الخط ويُقاس.
- **لماذا يفوت المطوّر:** النص التجريبي بلا تشكيل.
- **الأثر:** `إنْ` و`أنّ` بلا علامات ظاهرة.
- **القاعدة:** نبّه إلى `line-height` أقل من 1.5 بلا وحدة لنص عربي؛ العتبة قابلة للضبط، والحكم النهائي بالقياس.
- **Rule (EN):** Warn on unitless line-height below 1.5 (configurable) for Arabic; final proof is measurement.

**اختبار / Test** `lintCss(input)`

| input | expected | note |
|---|---|---|
| `"line-height: 1"` | `["line-height"]` |  |
| `"line-height: 1.2"` | `["line-height"]` |  |
| `"line-height: 1.7"` | `[]` |  |

**المالك / Owner:** `@hayzo/styles`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** الحاجة إلى مساحة حقيقة؛ القيمة 1.5 عتبة تصميمية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### Y4 · خط ناقص حرفًا يكسر الكلمة / Font subsets missing letters or marks

- **ما يحدث:** إن نقص من الملف `ڤ` أو `پ` أو `چ` أو U+0640 أو علامة، يؤخذ المحرف من خط بديل فينكسر الاتصال أو يخرج التشكيل عن موضعه.
- **لماذا يفوت المطوّر:** أداة التقليص تأخذ محارف النص الحالي فقط.
- **الأثر:** `ڤيلا` بحرف من خط آخر، وشدة طائرة.
- **القاعدة:** اختبر تغطية: U+0621–U+063A، U+0640–U+0655، U+0670–U+0671، الأرقام `٠-٩ ۰-۹`، `پ چ ڤ گ ک ی`، و`، ؛ ؟ ٪ ٫ ٬`.
- **Rule (EN):** Check subset coverage against a required list of letters, marks, digits and punctuation.

**اختبار / Test** `missingFromSubset(input)`

| input | expected | note |
|---|---|---|
| `{"text":"ڤيلا","subset":"اأبتلي"}` | `["ڤ"]` |  |
| `{"text":"محمّد","subset":"محد"}` | `["ّ"]` |  |
| `{"text":"سلام","subset":"سلام"}` | `[]` |  |

**المالك / Owner:** `@hayzo/styles`، `@hayzo/audit` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** التشكيل عبر OpenType يجري داخل خط واحد · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### Y5 · تحريك الحروف واحدًا واحدًا / Per-letter spans

- **ما يحدث:** وضع كل حرف في `inline-block` أو رسمه منفردًا على Canvas يعطيه شكله المنفصل: `م ر ح ب ا`. وتمييز نتيجة البحث داخل الكلمة يحتاج عنصرًا inline بلا هامش أو حشو.
- **لماذا يفوت المطوّر:** تأثير جاهز بُني للاتينية.
- **الأثر:** عنوان رئيسي غير مقروء.
- **القاعدة:** قسّم العربية بالكلمات فقط.
- **Rule (EN):** Split Arabic by words only; Latin may split by grapheme.

**اختبار / Test** `splitForAnimation(input)`

| input | expected | note |
|---|---|---|
| `"مرحبا بكم"` | `["مرحبا"," ","بكم"]` |  |
| `"سلام"` | `["سلام"]` |  |
| `"Hi"` | `["H","i"]` |  |

**المالك / Owner:** `@hayzo/react`، `@hayzo/styles` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** اتصال الحروف يحتاج مجرى نصيًا واحدًا · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## N — الأسماء / names

### N1 · عبد الله وعبدالله / Compound names with and without a space

- **ما يحدث:** `عبد الله` و`عبدالله` و`عبد الله` اسم واحد. وتجاهل **كل** المسافات يخلط أسماء أخرى (N4).
- **لماذا يفوت المطوّر:** المسافة فاصل حقول في الإنجليزية.
- **الأثر:** سجلان لعميل واحد.
- **القاعدة:** في المفتاح: ألصق `عبد` بما بعدها وحدها، وعامل `نور الدين` ونحوها بقائمة.
- **Rule (EN):** In the key join only known compounds (عبد + next word; listed ones such as نور الدين), not all spaces.

**اختبار / Test** `compoundKey(input)`

| input | expected | note |
|---|---|---|
| `"عبد الله"` | `"عبدالله"` |  |
| `"عبدالرحمن علي"` | `"عبدالرحمن علي"` |  |
| `"محمد عبد الرحمن"` | `"محمد عبدالرحمن"` |  |
| `"نور الدين"` | `"نورالدين"` |  |

**المالك / Owner:** `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** أسماء مركبة إضافية؛ الكتابة المتصلة شائعة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### N2 · أبو وأبي وأبا / أبو/أبي/أبا case forms

- **ما يحدث:** الكنية تتغير بالإعراب: `أبو بكر`، `أبي بكر`، `أبا بكر`. وفي الأسماء الرسمية تثبت غالبًا على صورة واحدة. ومثلها `أبو ظبي/أبوظبي`.
- **لماذا يفوت المطوّر:** تُحسب خطأ إملائيًا.
- **الأثر:** `علي بن أبي طالب` لا يطابق `أبو طالب`.
- **القاعدة:** في البحث: وحّد `أبو/أبي/أبا` حين تتبعها كلمة. لا توحّد في التخزين، ولا كلمة `أبي` منفردة.
- **Rule (EN):** In search unify أبو/أبي/أبا only when another word follows. Never in storage.

**اختبار / Test** `kunyaKey(input)`

| input | expected | note |
|---|---|---|
| `"أبي بكر"` | `"أبو بكر"` |  |
| `"أبا بكر"` | `"أبو بكر"` |  |
| `"أبو بكر"` | `"أبو بكر"` |  |
| `"أبي"` | `"أبي"` | alone: "my father" |

**المالك / Owner:** `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** الأسماء الخمسة في النحو · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### N3 · ابن وبن وبنت / ابن / بن / بنت

- **ما يحدث:** تُحذف ألف `ابن` بين علمين في مواضع معروفة: `خالد بن الوليد`. والاستعمال الإداري متفاوت، وفي بلدان كثيرة لا يُكتب الرابط أصلًا.
- **لماذا يفوت المطوّر:** تُعامل ككلمة اسم.
- **الأثر:** `محمد بن سلمان` لا يطابق `محمد سلمان`، فتفشل مطابقة وثيقة.
- **القاعدة:** في البحث أسقط `بن/ابن/بنت` بين اسمين كمستوى أدنى رتبة. لا تُسقطها أول الاسم (`ابن سينا`)، ولا في الهوية الرسمية.
- **Rule (EN):** In search drop بن/ابن/بنت between names as a lower-ranked tier; not at the start, not for legal identity.

**اختبار / Test** `dropConnectives(input)`

| input | expected | note |
|---|---|---|
| `"محمد بن سلمان"` | `"محمد سلمان"` |  |
| `"خالد ابن الوليد"` | `"خالد الوليد"` |  |
| `"ابن سينا"` | `"ابن سينا"` |  |
| `"نورة بنت سعد"` | `"نورة سعد"` |  |

**المالك / Owner:** `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** قاعدة حذف ألف ابن بين علمين؛ إسقاط الرابط توصية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### N4 · آل سعود ليست السعود / آل vs ال

- **ما يحدث:** `آل` (U+0622 U+0644) كلمة تعني الأسرة وتُفصل، و`ال` أداة تعريف متصلة. طيّ `آ→ا` مع حذف المسافات يساوي بينهما.
- **لماذا يفوت المطوّر:** الطيّ وحذف المسافات آمنان كلٌّ على حدة.
- **الأثر:** تحذير تكرار بين عائلتين مختلفتين؛ `DUPLICATE_CHECK` الحالي يفعله (نُفّذ).
- **القاعدة:** افحص `آل` كلمة مستقلة قبل الطيّ، ولا تلصقها بما بعدها.
- **Rule (EN):** Recognise standalone آل before folding and never join it to the next word.

**اختبار / Test** `alFamily(input)`

| input | expected | note |
|---|---|---|
| `["آل سعود","السعود"]` | `false` |  |
| `["آل سعود","آل سعود"]` | `true` |  |
| `["السعود","السعود"]` | `true` |  |

**المالك / Owner:** `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** `آل` بمعنى أسرة كلمة مستقلة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### N5 · Mohamed وMuhammad / Transliteration variance

- **ما يحدث:** `محمد` تُكتب Mohamed وMuhammad وMohammed وMohamad، وغيرها. ومن اللاتينية لا يُستعاد الأصل العربي يقينًا.
- **لماذا يفوت المطوّر:** يُظن أن طيّ العربية يغطيه.
- **الأثر:** لا تطابق بين جواز وحجز.
- **القاعدة:** مشكلة منفصلة: قائمة بدائل تعيد «مرشحًا» لا «مطابقًا»، والإملاء في الوثيقة لا يُغيَّر.
- **Rule (EN):** Separate problem: a variant table returns "candidate", never "match"; never alter the document spelling.

**اختبار / Test** `latinNameMatch(input)`

| input | expected | note |
|---|---|---|
| `["Mohamed","Muhammad"]` | `"candidate"` |  |
| `["Mohamed","mohamed"]` | `"match"` |  |
| `["Mohamed","Mahmoud"]` | `"none"` |  |

**المالك / Owner:** `@hayzo/arabic names` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** لا يوجد نقل لاتيني واحد ملزم للأفراد · **التحقق / Checked:** من المعرفة، لم يُنفّذ / from knowledge

### N6 · الاسم الأول والأخير لا يكفيان / First/last name forms

- **ما يحدث:** اسم رباعي في مصر، وفي غيرها اسم + `بن` + أب + عائلة، ولبعض الناس اسم واحد. والقص عند أول مسافة يجعل `عبد الرحمن` اسمه `عبد`.
- **لماذا يفوت المطوّر:** النموذج منسوخ من منتج غربي.
- **الأثر:** `مرحبًا عبد`، وهي مخاطبة غير لائقة.
- **القاعدة:** حقل «الاسم الكامل» واحد افتراضيًا، وحقل منفصل لاسم المخاطبة. إن لزم التقسيم فاحترم المركبات.
- **Rule (EN):** One full-name field by default plus an optional preferred name. If you must split, respect compounds.

**اختبار / Test** `splitGiven(input)`

| input | expected | note |
|---|---|---|
| `"عبد الرحمن محمد علي"` | `"عبد الرحمن"` |  |
| `"محمد أحمد علي حسن"` | `"محمد"` |  |
| `"شيماء"` | `"شيماء"` |  |

**المالك / Owner:** `@hayzo/arabic names`، `@hayzo/react` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** بنية الاسم تختلف بين البلدان · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### N7 · الأحرف الأولى تتصل فتصير كلمة / Avatar initials join up

- **ما يحدث:** `محمد أحمد` بالأحرف الأولى الملتصقة `مأ`، و`سمير مراد` تصبح `سم` متصلة وتُقرأ كلمة. ولا تقليد عربيًا مقابلًا لـ JD.
- **لماذا يفوت المطوّر:** منطق الصورة الرمزية منقول.
- **الأثر:** صورة رمزية تُقرأ كلمة غير مقصودة.
- **القاعدة:** حرف واحد افتراضيًا؛ وإن اختير حرفان فافصلهما بمسافة. تجاوز `ال`، وأعد الحرف مع همزته.
- **Rule (EN):** Default to one letter; if two, separate with a space. Skip ال and keep the hamza.

**اختبار / Test** `initials(input)`

| input | expected | note |
|---|---|---|
| `{"name":"سمير مراد","count":1}` | `"س"` |  |
| `{"name":"سمير مراد","count":2}` | `"س م"` |  |
| `{"name":"أحمد الزهراني","count":2}` | `"أ ز"` |  |

**المالك / Owner:** `@hayzo/arabic names`، `@hayzo/react` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** سلوك اتصال الحروف؛ شكل الاختصار أسلوب · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### N8 · د. وم. وأ. ليست جزءًا من الاسم / Honorifics inside the name field

- **ما يحدث:** `د.` دكتور، `م.` مهندس، `أ.` أستاذ، و`الحاج` و`الشيخ`. واستعمالها في حقل الاسم شائع، والأخيرة قد تكون جزءًا من اسم عائلة.
- **لماذا يفوت المطوّر:** Mr/Mrs لها حقل منفصل.
- **الأثر:** `د. أحمد` و`أحمد` سجلان.
- **القاعدة:** في المفتاح أسقط الاختصار المنقوط في أول النص فقط. لا تُسقط الكلمات الكاملة تلقائيًا.
- **Rule (EN):** In the key drop only dotted abbreviations at the start; never full words automatically.

**اختبار / Test** `stripHonorific(input)`

| input | expected | note |
|---|---|---|
| `"د. أحمد علي"` | `"أحمد علي"` |  |
| `"م/ سارة"` | `"سارة"` |  |
| `"الشيخ زايد"` | `"الشيخ زايد"` |  |
| `"أ.د. منى"` | `"منى"` |  |

**المالك / Owner:** `@hayzo/arabic names` · **الحالة / Status:** عرف إقليمي: إعداد / regional convention · **المصدر / Source:** الألقاب تختلف بالبلد والمهنة · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

## X — الأمان والهوية / security

### X1 · حروف متطابقة شكلًا في الهوية / Confusable letters in usernames and domains

- **ما يحدث:** `كريم` (U+0643, U+064A) و`کریم` (U+06A9, U+06CC) اسمان مختلفان للخادم متقاربان للعين. وطيّهما للبحث لا يكفي للأمان.
- **لماذا يفوت المطوّر:** الانتباه منصرف إلى Latin/Cyrillic.
- **الأثر:** انتحال حساب موثوق.
- **القاعدة:** امنع تسجيل اسم يساوي هيكله (skeleton) اسمًا قائمًا، ونبّه إلى خلط ي/ی أو ك/ک في اسم واحد. لا تمنع الفارسية نفسها.
- **Rule (EN):** Reject registrations whose skeleton equals an existing name; flag mixing of yeh or kaf variants in one label. Do not ban Persian.

**اختبار / Test** `mixedArabicOrthography(input)`

| input | expected | note |
|---|---|---|
| `"كریم"` | `true` | Arabic kaf + Farsi yeh |
| `"كريم"` | `false` |  |
| `"کریم"` | `false` | consistently Persian |

**المالك / Owner:** `@hayzo/arabic security` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UTS #39؛ RFC 5564 للنطاقات العربية · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### X2 · اسم ملف يخفي امتداده / Bidi overrides in file names and code

- **ما يحدث:** `invoice` + U+202E + `fdp.exe` يظهر `invoiceexe.pdf` (نُفّذ). وتُستعمل محارف التضمين والعزل كذلك لإخفاء معنى الكود.
- **لماذا يفوت المطوّر:** المحرف لا يُرى.
- **الأثر:** تنزيل ملف تنفيذي على أنه PDF.
- **القاعدة:** ارفض U+202A–U+202E وU+2066–U+2069 في أسماء الملفات والمعرّفات، أو اعرضها رمزًا ظاهرًا. لا تطبّق المنع على النص الحر؛ قد تكون مشروعة فيه.
- **Rule (EN):** Reject or visibly render U+202A–U+202E and U+2066–U+2069 in file names and identifiers; not in free prose.

**اختبار / Test** `hasBidiOverride(input)`

| input | expected | note |
|---|---|---|
| `"invoice\u202efdp.exe"` | `true` |  |
| `"invoice.pdf"` | `false` |  |
| `"a\u2067b"` | `true` |  |
| `"فاتورة.pdf"` | `false` |  |

**المالك / Owner:** `@hayzo/arabic security`، `@hayzo/arabic bidi` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UAX #9؛ UTR #36؛ CVE-2021-42574 (Trojan Source) · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### X3 · مجموعتا أرقام في عدد واحد / Mixed digit sets in one number

- **ما يحدث:** `١2٣` صالحة للتحويل لكنها غير معتادة، وتشابه `٥`/`0` و`٠`/`.` و`١`/`ا` يجعلها وسيلة خداع.
- **لماذا يفوت المطوّر:** التحويل إلى ASCII يمحو الدليل.
- **الأثر:** رقم حساب يُقرأ بخلاف قيمته.
- **القاعدة:** اقبلها في الحقول العامة مع إشارة في النتيجة، وارفضها في المعرّفات والمبالغ الحساسة. افحص قبل التحويل.
- **Rule (EN):** Detect before conversion. Expose a flag everywhere; reject in identifiers and high-risk amounts.

**اختبار / Test** `mixedDigits(input)`

| input | expected | note |
|---|---|---|
| `"١2٣"` | `true` |  |
| `"١٢٣"` | `false` |  |
| `"123"` | `false` |  |
| `"٤۵"` | `true` |  |
| `"٥ من 10"` | `false` | two separate numbers |

**المالك / Owner:** `@hayzo/arabic security`، `@hayzo/arabic number` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** UTS #39 mixed-number detection · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run

### X4 · كلمة مرور بلوحة عربية / Passwords typed with Arabic digits

- **ما يحدث:** `١٢٣` و`123` بايتات مختلفة. طيّهما بصمت يغيّر كلمة المرور ويضعفها، وتركهما بلا تنبيه يغلق الحساب. و`أ` المركبة والمفكوكة يجب أن تتساويا.
- **لماذا يفوت المطوّر:** الحقل مخفي فلا يرى المستخدم اللوحة.
- **الأثر:** «كلمة المرور خاطئة» وهي صحيحة بلوحة أخرى.
- **القاعدة:** طبّق NFC وحوّل المسافات غير ASCII إلى U+0020 فقط، ولا تطوِ الأرقام أو الهمزات. نبّه إلى لوحة عربية، وأتح إظهار النص.
- **Rule (EN):** Apply NFC and map non-ASCII spaces to U+0020 only. Do not fold digits or hamza; show a layout hint and a reveal toggle.

**اختبار / Test** `passwordCanonical(input)`

| input | expected | note |
|---|---|---|
| `"ا\u0654مل١"` | `"أمل١"` |  |
| `"١٢٣"` | `"١٢٣"` |  |
| `"a\u00a0b"` | `"a b"` |  |
| `"مُ"` | `"مُ"` | marks kept |

**المالك / Owner:** `@hayzo/arabic security` · **الحالة / Status:** حقيقة لغوية أو ترميزية ثابتة / fixed fact · **المصدر / Source:** RFC 8265 (OpaqueString)؛ UAX #15 · **التحقق / Checked:** دالة مرجعية صغيرة نُفّذت / small reference function run


## جدول أسماء الواجهة / Worked UI nouns

الأعمدة حسب فئات CLDR. الجمع `few` بصيغة الجر كما يأتي بعد 3–10. عمود المثنى: مرفوع / منصوب ومجرور. **كل الصفوف تنتظر مراجعة لغوية قبل اعتمادها.** صيغة `zero` جملة نفي عادةً (`لا توجد رسائل`)، وهي قرار صياغة.

| الاسم | one | two | few | many | other | مراجعة لغوية |
|---|---|---|---|---|---|---|
| دقيقة (مؤنث) | دقيقة | دقيقتان / دقيقتين | دقائق | دقيقة | دقيقة | نعم |
| ساعة (مؤنث) | ساعة | ساعتان / ساعتين | ساعات | ساعة | ساعة | نعم |
| يوم (مذكر) | يوم | يومان / يومين | أيام | يومًا | يوم | نعم |
| أسبوع (مذكر) | أسبوع | أسبوعان / أسبوعين | أسابيع | أسبوعًا | أسبوع | نعم |
| شهر (مذكر) | شهر | شهران / شهرين | أشهر (أو شهور) | شهرًا | شهر | نعم |
| سنة (مؤنث) | سنة | سنتان / سنتين | سنوات | سنة | سنة | نعم |
| عنصر (مذكر) | عنصر | عنصران / عنصرين | عناصر | عنصرًا | عنصر | نعم |
| ملف (مذكر) | ملف | ملفان / ملفين | ملفات | ملفًا | ملف | نعم |
| رسالة (مؤنث) | رسالة | رسالتان / رسالتين | رسائل | رسالة | رسالة | نعم |
| نتيجة (مؤنث) | نتيجة | نتيجتان / نتيجتين | نتائج | نتيجة | نتيجة | نعم |
| صفحة (مؤنث) | صفحة | صفحتان / صفحتين | صفحات | صفحة | صفحة | نعم |
| طلب (مذكر) | طلب | طلبان / طلبين | طلبات | طلبًا | طلب | نعم |
| منتج (مذكر) | منتج | منتجان / منتجين | منتجات | منتجًا | منتج | نعم |
| إشعار (مذكر) | إشعار | إشعاران / إشعارين | إشعارات | إشعارًا | إشعار | نعم |
| تعليق (مذكر) | تعليق | تعليقان / تعليقين | تعليقات | تعليقًا | تعليق | نعم |
| مستخدم (مذكر) | مستخدم | مستخدمان / مستخدمين | مستخدمين | مستخدمًا | مستخدم | نعم |
| عميل (مذكر) | عميل | عميلان / عميلين | عملاء | عميلًا | عميل | نعم |
| جنيه (مذكر) | جنيه | جنيهان / جنيهين | جنيهات | جنيهًا | جنيه | نعم |
| ريال (مذكر) | ريال | ريالان / ريالين | ريالات | ريالًا | ريال | نعم |
| دينار (مذكر) | دينار | ديناران / دينارين | دنانير | دينارًا | دينار | نعم |
| درهم (مذكر) | درهم | درهمان / درهمين | دراهم | درهمًا | درهم | نعم |

ما يمكن أتمتته: اختيار الفئة. ما لا يمكن: اشتقاق جمع التكسير، والجنس، والإعراب بعد حروف الجر، ومطابقة الصفة.

## (أ) جدول الأولويات / Priority

الترتيب حسب التكرار ثم رخص الإصلاح. **هذا تقدير خبرة، وليس قياسًا.** *Expert judgement, not measured data.*

| # | البند | التكرار | كلفة الإصلاح |
|---|---|---|---|
| 1 | E8 محارف لا تُرى ولا يحذفها trim | متكرر | رخيص |
| 2 | E9 تعابير نمطية تظن أنها تغطي العربية | متكرر | رخيص |
| 3 | H1 طيّ همزة الألف: مكسب وخسارة | متكرر | رخيص |
| 4 | H2 همزة الوصل والقطع في نصوص الأزرار | متكرر | رخيص |
| 5 | D1 JavaScript لا يعرف ٣ | متكرر | رخيص |
| 6 | D5 علامة النسبة تقفز حسب ما قبلها | متكرر | رخيص |
| 7 | D7 الشرطة تقلب التاريخ والمدى | متكرر | رخيص |
| 8 | D9 أي أرقام في أي بلد | متكرر | رخيص |
| 9 | G1 ست صيغ لا اثنتان | متكرر | رخيص |
| 10 | G2 الواحد والاثنان بلا رقم | متكرر | رخيص |
| 11 | W2 ترقيم لاتيني داخل جملة عربية | متكرر | رخيص |
| 12 | B2 علامة + تذهب إلى آخر الهاتف | متكرر | رخيص |
| 13 | B3 فخ أول حرف قوي | متكرر | رخيص |
| 14 | B6 قيمة مجهولة الاتجاه داخل رسالة | متكرر | رخيص |
| 15 | I2 ى/ي وة/ه في آخر الكلمة | متكرر | رخيص |
| 16 | I3 حقول الأرقام ترفض أرقام المستخدم | متكرر | رخيص |
| 17 | I4 اختصارات لا تعمل مع لوحة عربية | متكرر | رخيص |
| 18 | Y1 تباعد الحروف يكسر الاتصال | متكرر | رخيص |
| 19 | Y3 التشكيل يُقصّ من فوق وتحت | متكرر | رخيص |
| 20 | N1 عبد الله وعبدالله | متكرر | رخيص |
| 21 | H6 «الكتاب» ليست داخل «للكتاب» | متكرر | متوسط |
| 22 | G3 تمييز 11–99 منصوب مفرد | متكرر | متوسط |
| 23 | N6 الاسم الأول والأخير لا يكفيان | متكرر | متوسط |
| 24 | W1 صيغة الأمر تفترض مذكرًا | متكرر | مكلف |
| 25 | E1 الهمزة المركّبة والمفكوكة | متوسط | رخيص |
| 26 | E3 أشكال العرض من PDF والأنظمة القديمة | متوسط | رخيص |
| 27 | E5 كاف وياء وهاء من لوحة فارسية أو أردية | متوسط | رخيص |
| 28 | E6 ترتيب الشدة والحركة | متوسط | رخيص |
| 29 | E7 التطويل حرف وليس زخرفة | متوسط | رخيص |
| 30 | E10 رسالة SMS العربية أقصر مما تظن | متوسط | رخيص |
| 31 | E11 ترميز خاطئ في CSV | متوسط | رخيص |
| 32 | T1 موضع تنوين الفتح | متوسط | رخيص |
| 33 | T3 حذف التشكيل: ناقص أو زائد | متوسط | رخيص |
| 34 | T5 الطول والقصّ والمؤشر | متوسط | رخيص |
| 35 | H3 كرسي الهمزة المتوسطة | متوسط | رخيص |
| 36 | H4 إسقاط الهمزة المفردة يدمج أسماء | متوسط | رخيص |
| 37 | H5 ألف المدة وألف الوصل | متوسط | رخيص |
| 38 | D3 الفاصلة العربية ليست فاصلة أرقام | متوسط | رخيص |
| 39 | D6 السالب يظهر بعد الرقم | متوسط | رخيص |
| 40 | D8 الشرطة المائلة تلصق والعلامة الخفية تفصل | متوسط | رخيص |
| 41 | D10 أرقام معرّبة تتسرب إلى الكود | متوسط | رخيص |
| 42 | D11 المسافة العادية تقلب مجموعات الرقم | متوسط | رخيص |
| 43 | W3 علامات الاقتباس: بعضها ينعكس وبعضها لا | متوسط | رخيص |
| 44 | W5 يناير أم كانون الثاني أم جانفي | متوسط | رخيص |
| 45 | W6 ص/م و24 ساعة | متوسط | رخيص |
| 46 | W7 بداية الأسبوع ونهايته | متوسط | رخيص |
| 47 | W8 الواو لا تُفصل | متوسط | رخيص |
| 48 | W10 «جارٍ التحميل» و«جاري التحميل» | متوسط | رخيص |
| 49 | B1 C++ تصبح ++C | متوسط | رخيص |
| 50 | B4 حقل أرقام مع dir=auto | متوسط | رخيص |
| 51 | I5 كتابة بلوحة خاطئة | متوسط | رخيص |
| 52 | S1 ترتيب الترميز ليس ترتيب الأبجدية | متوسط | رخيص |
| 53 | S2 Collator بحساسية base ليس بحثًا متسامحًا | متوسط | رخيص |
| 54 | S4 أرقام داخل النص وقوائم مختلطة | متوسط | رخيص |
| 55 | Y2 لا كسر داخل الكلمة ولا واصلة | متوسط | رخيص |
| 56 | Y4 خط ناقص حرفًا يكسر الكلمة | متوسط | رخيص |
| 57 | Y5 تحريك الحروف واحدًا واحدًا | متوسط | رخيص |
| 58 | N7 الأحرف الأولى تتصل فتصير كلمة | متوسط | رخيص |
| 59 | G6 المثنى يتغير بعد حرف الجر والظرف | متوسط | متوسط |
| 60 | G7 جمع التكسير لا يُشتق | متوسط | متوسط |
| 61 | G8 اسم العملة بعد المليون وفي CLDR | متوسط | متوسط |
| 62 | W9 إدراج متغير بعد حرف الجر | متوسط | متوسط |
| 63 | B7 IBAN: العزل الجزئي أسوأ من لا شيء | متوسط | متوسط |
| 64 | I6 التركيب ليس لليابانية وحدها | متوسط | متوسط |
| 65 | S3 الزهراني تحت الألف أم الزاي | متوسط | متوسط |
| 66 | N3 ابن وبن وبنت | متوسط | متوسط |
| 67 | G10 الصفة والفعل يتبعان المعدود | متوسط | مكلف |
| 68 | N5 Mohamed وMuhammad | متوسط | مكلف |
| 69 | E2 همزة لا يصلحها NFC | نادر | رخيص |
| 70 | D2 ٤٥٦ ليست ۴۵۶ | نادر | رخيص |
| 71 | G4 101 و102 حالة لا يحلها CLDR | نادر | رخيص |
| 72 | W4 الاختصارات القليلة ملتبسة | نادر | رخيص |
| 73 | I1 مفتاح «لا» يكتب محرفين | نادر | رخيص |
| 74 | S5 تعداد البنود: أ ب ج د | نادر | رخيص |
| 75 | N2 أبو وأبي وأبا | نادر | رخيص |
| 76 | N4 آل سعود ليست السعود | نادر | رخيص |
| 77 | N8 د. وم. وأ. ليست جزءًا من الاسم | نادر | رخيص |
| 78 | X2 اسم ملف يخفي امتداده | نادر | رخيص |
| 79 | X3 مجموعتا أرقام في عدد واحد | نادر | رخيص |
| 80 | X4 كلمة مرور بلوحة عربية | نادر | رخيص |
| 81 | E4 نص عربي مخزّن بالمقلوب | نادر | متوسط |
| 82 | T2 الألف الخنجرية تُحذف فتغيّر الكلمة | نادر | متوسط |
| 83 | T4 التشكيل الجزئي في الاستعلام | نادر | متوسط |
| 84 | D4 الفاصلة عشرية في المغرب | نادر | متوسط |
| 85 | G5 تأنيث العدد وتذكيره عند كتابته بالحروف | نادر | متوسط |
| 86 | G9 الترتيب له جنس وليس له لاحقة | نادر | متوسط |
| 87 | B5 الروابط والمسارات العربية تتبعثر | نادر | متوسط |
| 88 | X1 حروف متطابقة شكلًا في الهوية | نادر | متوسط |


## (ب) الافتراضيات المقترحة / Recommended defaults

| القرار | الافتراضي | النوع |
|---|---|---|
| التخزين | النص الأصلي بعد NFC، مع إزالة محارف الاتجاه من الطرفين فقط | NFC حقيقة؛ السياسة اختيار |
| مفتاح المطابقة | NFC ← فك أشكال العرض ← إصلاح `ىٔ` ← حذف `\p{Mn}` والتطويل والخفي ← أرقام ASCII ← كاف وياء وهاء | الترتيب حقيقة تقنية؛ التفعيل اختيار |
| بحث الأسماء | كل طيّ الهمزة + `ى/ي` + `ة/ه` + مركبات `عبد`؛ مفتاح ثانٍ لصنف الهمزة؛ ترتيب بالدقة | اختيار |
| كشف التكرار | كبحث الأسماء، مع **إبقاء** `ء` وتمييز `آل`؛ تنبيه فقط بلا دمج | اختيار |
| بحث المنتجات | كبحث الأسماء بلا قواعد الأسماء؛ بديل `لل`؛ `ال` و`ء` في المستوى الضعيف | اختيار |
| المعرّفات والأكواد | أرقام ASCII وحذف الخفي؛ ثم مساواة تامة بلا أي طيّ للحروف | اختيار |
| كلمات المرور | NFC فقط مع توحيد المسافات | RFC 8265 |
| قبول الأرقام | المجموعات الثلاث دائمًا؛ إشارة عند الخلط | اختيار |
| عرض الأرقام | إعداد صريح؛ والقيمة الأولية من المنطقة | عرف إقليمي |
| الفاصلة `,` و`،` | خطأ التباس مع اقتراح | اختيار |
| الجمع | فئات CLDR الست + معجم مراجَع؛ الناقص خطأ بناء | الفئات من CLDR؛ الباقي اختيار |
| الواحد والاثنان | بلا رقم في الجمل، وبرقم في الجداول | النحو حقيقة؛ الجداول اختيار |
| أسماء الشهور وبداية الأسبوع | من المنطقة | عرف إقليمي |
| مخاطبة المستخدم | محايدة | اختيار أسلوبي |
| تنوين الفتح | قبل الألف في نصوصنا؛ متجاهَل في المطابقة | اختيار أسلوبي |
| ترتيب القوائم | `Intl.Collator("ar", {numeric: true})`، دون تجاهل `ال` | اختيار |

## (ج) فحص الفجوات في الكود الحالي / Gap check

فُحصت `packages/arabic/src/{digits,amount,phone,search,bidi-runs}.ts` في 2026-12-23. **نُفّذت** الدوال على نسخة خارج المستودع (بتعديل مسار استيراد `./digits` فقط) بـ Node 22 مباشرة، لأن `tsx` غير مثبّت. الملفات تتغير الآن، فأرقام الأسطر صالحة لوقت الفحص.

### يُعالَج بشكل صحيح / Handled

| البند | الموضع | الدليل |
|---|---|---|
| D1 المجموعات الثلاث | `digits.ts:17` | `٠` و`۰` تُحوَّلان |
| D11 مسافات آمنة | `digits.ts:58-64` | U+00A0 وU+202F |
| D3 الفاصلة الملتبسة | `amount.ts:158` | `١٢،٥` خطأ مع اقتراح |
| D6 قبول U+2212 وU+061C | `amount.ts:91,123` | U+061C ثم `-٥` ينتج القيمة 5.00 سالبة |
| E8 محارف الاتجاه في الهاتف والمبلغ | `phone.ts:18`، `amount.ts:123` | رقم محاط بـ U+202A/U+202C صالح |
| H1 وH5 طيّ الألف | `search.ts:43` | `ٱ` و`آ` تُطويان؛ والمفكوكة تنجح مع خيار `hamza` فقط |
| B3 فخ أول حرف قوي | `bidi-runs.ts:46` | `React مكتبة رائعة` ← rtl |

### يُعالَج خطأً / Handled incorrectly

| البند | الموضع | ما يحدث (نُفّذ) |
|---|---|---|
| B7 | `bidi-runs.ts:103-110` | `رقم EG38 0019 0005`: يُعزل `EG38` وحده فيظهر `0005 0019 EG38`، والنص بلا عزل كان سليمًا |
| B1 | `bidi-runs.ts:103-110` | `ملف report (1).pdf جديد`: يُقسم إلى `report` و`1).pdf` فيتبعثر الاسم |
| B1 | `bidi-runs.ts:110` | نقطة أو `،` بعد بريد أو `@hayzo_ui` تدخل داخل العزل، فتظهر في الجهة اليمنى |
| H4، N4 | `search.ts:46`، `search.ts:19` | `similarNames` يساوي `علاء` بـ `علا`، و`آل سعود` بـ `السعود` |
| H4 | `search.ts:46` مع `search.ts:71` | الاستعلام `ء` أو `ـ` يصبح فارغًا فيطابق **كل** السجلات |
| H3 | `search.ts:44-45` | `مسؤول` لا تطابق `مسئول`، و`شؤون` لا تطابق `شئون` |
| E1 | `search.ts:21,38` | في `STRICT_SEARCH` المفكوكة تفقد همزتها فلا تطابق `أحمد` المركبة |
| D7 | `digits.ts:84-103` | `localizeNumbers("2026-12-23","arab")` ← `٢٠٢٦-١٢-٢٣`، ويُعرض مقلوبًا حتى في LTR |
| D10 | `digits.ts:99-103` | عنوان IP `192.168.1.1` ← `١٩٢٫١٦٨٫١٫١`، والإصدار `2.1.0` ← `٢٫١٫٠`: النقطة تصبح فاصلة عشرية |

### غير مُعالَج / Not handled

| البند | الموضع | ما يحدث (نُفّذ) |
|---|---|---|
| I2 | `search.ts:17` | الافتراضي لا يطوي `ى/ي` ولا `ة/ه`: `فاطمه` لا تجد `فاطمة`. قد يكون قرارًا مقصودًا؛ نوصي بمراجعته للأسماء |
| E5 | `search.ts:42-49` | `کریم` لا تطابق `كريم`، و`علی` لا تطابق `علي` |
| E3 | `search.ts:29` | أشكال العرض لا تُفك |
| E8 | `search.ts:21` | U+200C وU+200F وU+061C داخل النص أو الاستعلام تُفشل المطابقة |
| T3 | `search.ts:21` | U+06E1 وU+0615 لا تُحذفان. (U+08F0 في آخر الكلمة تمر لأن المطابقة جزئية) |
| E2 | `search.ts:21,45` | U+0649 U+0654 لا تصبح `ئ` |
| H6 | `search.ts:73` | `الكتاب` لا تجد `للكتاب` |
| D3 | `search.ts:69` | `1234` لا تجد `1,234` في المطابقة النصية |
| B2 | `bidi-runs.ts:87` | `اتصل +20 10 1234` لا يُعزل فيه الهاتف، فيظهر مقلوبًا |
| X3 | `digits.ts:10-34`، `amount.ts:127` | `١2٣` مبلغ صالح (123.00) بلا إشارة. العدادان `arab` و`arabext` يكشفان جزءًا، ولا يوجد عداد للاتينية |
| E8 | `phone.ts:18-20` | U+200B في البداية، والشرطات U+2011 وU+2013 وU+2212، تُرفض بـ `invalid-character` |
| D4 | `amount.ts:183` | `1.234,56` خطأ بلا اقتراح. كان المحلل ينهار (`Maximum call stack size exceeded`) في أول فحص، ثم أصلحه عمل متزامن أثناء كتابة هذه الوثيقة، وأُعيد الاختبار: لا انهيار |

### الحالات التي يجب أن تجتازها الوحدات قيد الكتابة / Cases for modules in progress

لم تُراجَع هذه الوحدات لأنها قيد الكتابة. القيم الدقيقة في ملف JSON حسب `id`.

| الوحدة | البنود |
|---|---|
| number | D1، D2، D3، D4، D5، D6، D7، D9، D10، D11، G5، X3 |
| money | D3، D4، D6، G8 |
| phone | D1، D11، B2، E8 |
| plural | G1–G9 |
| messages | G1، G2، G6، G9، G10، H2، W1–W4، W8–W10، B6 |
| date | D7، D8، G6، W4–W7 |
| bidi | B1–B7، D5–D8، D11، E8، W3، X2 |
| text | E1–E4، E6–E11، T1–T3، T5، S5، W8، Y2 |
| search | E1–E3، E5–E8، T1–T4، H1، H3–H6، I2، I5، S1–S4 |
| names | E9، H1، H3، H4، I2، S3، N1–N8 |
| security | E5، X1–X4 |
| shaping | E3، T5، E7؛ وسلوك الاتصال وراء Y1 وY5 وN7 |

## (د) الملحق الآلي / Machine-readable appendix

[`blind-spots.cases.json`](./blind-spots.cases.json): مصفوفة من `{ id, family, owner, status, name_ar, name_en, op, needs_review, verified, rule_en, cases }`، وكل حالة `{ input, expected, note?, codepoints? }`. المدخلات محارف حقيقية، و`codepoints` يربط كل نص ملتبس بنقاط ترميزه. لا تُنشئ اختبارًا مُلزِمًا من بند `needs_review: true` قبل مراجعته.

## المراجع / References

Unicode Core Specification (فصل العربية)؛ UAX #9 (Bidi)؛ UAX #14 (Line Breaking)؛ UAX #15 (Normalization)؛ UAX #29 (Text Segmentation)؛ UAX #31 (Identifiers)؛ UAX #53 (Arabic Mark Rendering، سابقًا UTR #53)؛ UTR #36 وUTS #39 (Security)؛ CLDR 48؛ W3C *Arabic & Persian Layout Requirements*؛ CSS Text وCSS Counter Styles؛ HTML؛ UI Events؛ RFC 5564؛ RFC 8265؛ 3GPP TS 23.038. الأحكام النحوية والإملائية من المعرفة العامة بكتب النحو والإملاء، ولم يُرجع فيها إلى طبعة محددة.
