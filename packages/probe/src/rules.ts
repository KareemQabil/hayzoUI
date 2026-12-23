import type { Area, Localized } from './types.ts'

export interface Rule {
  id: string
  area: Area
  title: Localized
  /** The remedy, in terms of the page: no hayzo package is assumed. */
  fix: Localized
}

const rule = (id: string, titleEn: string, titleAr: string, fixEn: string, fixAr: string): Rule => ({
  id,
  area: id.split('-')[1] as Area,
  title: { en: titleEn, ar: titleAr },
  fix: { en: fixEn, ar: fixAr },
})

export const RULES: readonly Rule[] = [
  rule(
    'HZP-REN-001',
    'Arabic letters are cut by their box',
    'حروف عربية يقصّها صندوقها',
    'Raise line-height (1.6 or more for most Arabic fonts) or the height/padding of the clipping box; or drop overflow: hidden where nothing has to be hidden.',
    'ارفع line-height (1.6 فأكثر لمعظم الخطوط العربية) أو ارتفاع الصندوق القاصّ أو حشوته، أو احذف overflow: hidden حيث لا شيء يجب إخفاؤه.',
  ),
  rule(
    'HZP-REN-002',
    'Arabic letters are cut by background-clip: text',
    'حروف عربية يقصّها background-clip: text',
    'The gradient is only painted inside the box. Add padding-block (about 0.25em) with an equal negative margin, or raise line-height.',
    'التدرّج يُرسم داخل الصندوق فقط. أضف padding-block بنحو 0.25em مع هامش سالب مساوٍ، أو ارفع line-height.',
  ),
  rule(
    'HZP-REN-003',
    'letter-spacing on joined Arabic letters',
    'تباعد حروف على كلمات عربية متصلة',
    'Set letter-spacing: normal for Arabic text, for example :lang(ar) { letter-spacing: normal }.',
    'اجعل letter-spacing: normal للنص العربي، مثل: ‎:lang(ar) { letter-spacing: normal }',
  ),
  rule(
    'HZP-REN-004',
    'A word is split into separate letters',
    'كلمة مقطّعة إلى حروف منفصلة',
    'Split animated Arabic text by word, never by letter: each inline-block letter is shaped alone.',
    'قسّم النص العربي المتحرك بالكلمة لا بالحرف: كل حرف في inline-block يُرسم وحده.',
  ),
  rule(
    'HZP-REN-005',
    'Text does not fit its control',
    'النص أكبر من عنصره',
    'Let the control grow with its text (min-height and padding instead of height, no fixed width), or shorten the text.',
    'دع العنصر يكبر مع نصه (min-height وحشوة بدل height، وبلا عرض ثابت) أو اختصر النص.',
  ),
  rule(
    'HZP-REN-006',
    'The page font has no Arabic letters',
    'خط الصفحة بلا حروف عربية',
    'Add a font that has Arabic to the stack, right after the Latin one, and load it with the page.',
    'أضف خطًا فيه العربية إلى القائمة بعد الخط اللاتيني مباشرة، وحمّله مع الصفحة.',
  ),
  rule(
    'HZP-BID-001',
    'The groups of one number are drawn in reverse',
    'مجموعات الرقم الواحد مرسومة معكوسة',
    'Isolate the number left to right (<bdi dir="ltr">, or direction: ltr with unicode-bidi: isolate) and join its groups with U+00A0 instead of a plain space.',
    'اعزل الرقم من اليسار إلى اليمين (‎<bdi dir="ltr">‎ أو direction: ltr مع unicode-bidi: isolate) واربط مجموعاته بالمحرف U+00A0 بدل المسافة العادية.',
  ),
  rule(
    'HZP-BID-002',
    'A sign is drawn on the wrong side of its number or word',
    'علامة في الجهة الخطأ من رقمها أو كلمتها',
    'Isolate the whole token with its sign: <bdi dir="ltr">+20…</bdi>, <bdi dir="ltr">C++</bdi>.',
    'اعزل الوحدة كلها مع علامتها: ‎<bdi dir="ltr">+20…</bdi>‎ أو ‎<bdi dir="ltr">C++</bdi>',
  ),
  rule(
    'HZP-BID-003',
    'Closing punctuation is drawn at the start of the line',
    'علامة الترقيم الأخيرة مرسومة في أول السطر',
    'Give the text its own direction: dir="rtl" for Arabic text, dir="ltr" for a Latin sentence, dir="auto" for text you do not know.',
    'أعط النص اتجاهه: ‎dir="rtl"‎ للعربي، و‎dir="ltr"‎ لجملة لاتينية، و‎dir="auto"‎ لنص لا تعرفه مسبقًا.',
  ),
  rule(
    'HZP-BID-004',
    'An Arabic line starts from the left',
    'سطر عربي يبدأ من اليسار',
    'Set dir="rtl" on the text or on a parent. dir="auto" is not enough when the text starts with a Latin word or a number.',
    'ضع ‎dir="rtl"‎ على النص أو على أبٍ له. ولا يكفي ‎dir="auto"‎ حين يبدأ النص بكلمة لاتينية أو رقم.',
  ),
  rule('HZP-DOC-001', 'Arabic content in a left-to-right page', 'محتوى عربي في صفحة اتجاهها من اليسار', 'Put dir="rtl" on <html>.', 'ضع ‎dir="rtl"‎ على ‎<html>‎.'),
  rule(
    'HZP-DOC-002',
    'Arabic content without lang="ar"',
    'محتوى عربي بلا ‎lang="ar"‎',
    'Put lang="ar" on <html>, or on the Arabic part. Screen readers choose the voice from it, and browsers the font and hyphenation.',
    'ضع ‎lang="ar"‎ على ‎<html>‎ أو على الجزء العربي. منه يختار قارئ الشاشة الصوت، ويختار المتصفح الخط.',
  ),
  rule(
    'HZP-INP-001',
    'Digits typed on an Arabic keyboard are lost or changed',
    'أرقام تُكتب بلوحة عربية فتضيع أو تتغير',
    'Use <input type="text" inputmode="decimal|numeric"> and convert ٠–٩, ۰–۹, ٫ and ٬ before parsing. Do not filter keys with [0-9] or \\d.',
    'استخدم ‎<input type="text" inputmode="decimal|numeric">‎ وحوّل ٠–٩ و۰–۹ و٫ و٬ قبل القراءة. ولا ترشّح المفاتيح بـ ‎[0-9]‎ أو ‎\\d‎.',
  ),
  rule(
    'HZP-INP-002',
    'A pasted number is lost or changed',
    'رقم ملصوق يضيع أو يتغير',
    'On paste, remove U+200E, U+200F, U+061C, U+202A–202E, U+2066–2069 and every kind of space, convert the digits, and only then parse or apply a length limit.',
    'عند اللصق احذف المحارف الخفية U+200E وU+200F وU+061C وU+202A–202E وU+2066–2069 وكل أنواع المسافات، وحوّل الأرقام، ثم اقرأ القيمة أو طبّق حد الطول.',
  ),
  rule(
    'HZP-INP-003',
    'The value disappears when the field is left',
    'القيمة تختفي عند مغادرة الحقل',
    'The blur handler parses only ASCII digits. Convert the digits first, and keep the text with an error when it cannot be read.',
    'معالج blur يقرأ أرقام ASCII فقط. حوّل الأرقام أولًا، وإن تعذرت القراءة فأبقِ النص مع رسالة خطأ.',
  ),
  rule(
    'HZP-INP-004',
    'A correct value is refused because of its digits',
    'قيمة صحيحة تُرفض بسبب أرقامها',
    'Validate the converted value, not the raw text. In patterns use the three digit sets, or convert first.',
    'تحقق من القيمة بعد تحويلها لا من النص الخام. وفي الأنماط اقبل مجموعات الأرقام الثلاث أو حوّل أولًا.',
  ),
  rule(
    'HZP-INP-005',
    'The page computes a different result for the same number',
    'الصفحة تحسب نتيجة مختلفة للرقم نفسه',
    'parseFloat, parseInt and Number read ASCII digits only. Convert ٠–٩ and ۰–۹, ٫ to a point and drop ٬ before computing.',
    'الدوال parseFloat وparseInt وNumber لا تقرأ إلا أرقام ASCII. حوّل ٠–٩ و۰–۹ واجعل ٫ نقطة واحذف ٬ قبل الحساب.',
  ),
  rule(
    'HZP-INP-006',
    'The caret jumps while editing in the middle',
    'المؤشر يقفز أثناء التعديل في وسط القيمة',
    'After reformatting, put the caret back after the same number of digits as before (setSelectionRange in a layout effect), or format on blur only.',
    'بعد إعادة التنسيق أعد المؤشر بعد العدد نفسه من الأرقام (setSelectionRange داخل layout effect)، أو نسّق عند المغادرة فقط.',
  ),
  rule(
    'HZP-INP-007',
    'The error message cannot be understood',
    'رسالة خطأ لا تُفهم',
    'Write the message in the language of the page and say how to fix the value. Never show an exception or a code.',
    'اكتب الرسالة بلغة الصفحة وقل كيف تُصحَّح القيمة. ولا تعرض استثناءً أو رمزًا داخليًا.',
  ),
  rule(
    'HZP-INP-008',
    'The form carries the digits as typed',
    'النموذج يرسل الأرقام كما كُتبت',
    'Check that the server reads ١٢٥٠٫٥ as 1250.5, or submit the converted value in a hidden field.',
    'تأكد أن الخادم يقرأ ١٢٥٠٫٥ على أنها 1250.5، أو أرسل القيمة بعد تحويلها في حقل مخفي.',
  ),
  rule(
    'HZP-INP-009',
    'Arabic text is refused or changed by a text field',
    'حقل نصي يرفض النص العربي أو يغيّره',
    'Accept every letter: \\p{L}\\p{M} with the u flag instead of [A-Za-z].',
    'اقبل كل الحروف: ‎\\p{L}\\p{M}‎ مع العلم u بدل ‎[A-Za-z]‎.',
  ),
  rule(
    'HZP-INP-010',
    'A phone number with its country code is cut or lost',
    'رقم هاتف بمفتاح الدولة يُقصّ أو يضيع',
    'Clean the text first: keep a leading + (or 00), drop spaces and marks, turn the country code into the form you store, and only then check the length. maxlength counts the raw text, so leave it out. If only local numbers are accepted, keep what was entered and say so beside the field.',
    'نظّف النص أولًا: أبقِ + في أوله (أو 00)، واحذف المسافات والعلامات، وحوّل مفتاح الدولة إلى الصيغة التي تخزّنها، ثم افحص الطول. و‎maxlength‎ يعدّ النص الخام فلا تستعمله. وإن كنت لا تقبل إلا الرقم المحلي فأبقِ ما كُتب وقل ذلك بجوار الحقل.',
  ),
  rule('HZP-SEA-001', 'Search misses the word when the hamza is left out', 'البحث لا يجد الكلمة بلا همزة', 'Fold أ إ آ ٱ to ا (and ؤ to و, ئ to ي) in both the query and the text.', 'وحّد أ إ آ ٱ إلى ا (وؤ إلى و، وئ إلى ي) في الاستعلام وفي النص معًا.'),
  rule('HZP-SEA-002', 'Search misses the word when ى and ي are swapped', 'البحث لا يجد الكلمة عند تبديل ى وي', 'Fold ى to ي in both the query and the text.', 'وحّد ى إلى ي في الاستعلام وفي النص معًا.'),
  rule('HZP-SEA-003', 'Search misses the word when ة and ه are swapped', 'البحث لا يجد الكلمة عند تبديل ة وه', 'Fold ة to ه in both the query and the text.', 'وحّد ة إلى ه في الاستعلام وفي النص معًا.'),
  rule('HZP-SEA-004', 'Search misses the word because of tashkeel', 'البحث لا يجد الكلمة بسبب التشكيل', 'Remove combining marks (\\p{M}) from both sides before comparing.', 'احذف الحركات (‎\\p{M}‎) من الطرفين قبل المقارنة.'),
  rule('HZP-SEA-005', 'Search misses the word because of tatweel', 'البحث لا يجد الكلمة بسبب التطويل', 'Remove U+0640 from both sides before comparing.', 'احذف U+0640 من الطرفين قبل المقارنة.'),
  rule('HZP-SEA-006', 'Search misses the number in the other digits', 'البحث لا يجد الرقم بالأرقام الأخرى', 'Convert the three digit sets to one before comparing.', 'حوّل مجموعات الأرقام الثلاث إلى مجموعة واحدة قبل المقارنة.'),
  rule('HZP-SEA-007', 'Search shows unrelated items', 'البحث يعرض عناصر لا علاقة لها', 'Folding letters must not turn into matching everything: compare the folded text as a whole word or part of one.', 'توحيد الحروف لا يعني مطابقة كل شيء: قارن النص بعد توحيده كلمة أو جزءًا من كلمة.'),
  rule(
    'HZP-KBD-001',
    'Arrow keys move against the direction of the page',
    'مفاتيح الأسهم تتحرك عكس اتجاه الصفحة',
    'In a right-to-left container ArrowLeft goes to the next item and ArrowRight to the previous one. Read the computed direction, do not assume it.',
    'في حاوية اتجاهها من اليمين، السهم الأيسر ينقل إلى التالي والأيمن إلى السابق. اقرأ الاتجاه المحسوب ولا تفترضه.',
  ),
  rule('HZP-KBD-002', 'Arrow keys do nothing in a tab list or a similar control', 'مفاتيح الأسهم لا تعمل في التبويبات وما يشبهها', 'Handle ArrowLeft and ArrowRight as the ARIA pattern of the role describes.', 'عالج السهمين الأيسر والأيمن كما يصف نمط ARIA لهذا الدور.'),
  rule('HZP-KBD-003', 'Tab goes through a row against its direction', 'مفتاح Tab يمر على الصف عكس اتجاهه', 'Order the elements in the document as they are read and drop row-reverse and order.', 'رتّب العناصر في المستند كما تُقرأ، واستغنِ عن row-reverse وorder.'),
  rule('HZP-LAY-001', 'The page scrolls sideways', 'الصفحة تتحرك أفقيًا', 'Let the named element shrink or wrap (min-width: 0, flex-wrap, max-width: 100%), or give it its own scroll area.', 'اجعل العنصر المذكور ينكمش أو يلتف (min-width: 0 أو flex-wrap أو max-width: 100%) أو أعطه منطقة تمرير خاصة.'),
  rule('HZP-LAY-002', 'Text is cut by the edge of the screen', 'نص تقطعه حافة الشاشة', 'Use logical properties (inset-inline, margin-inline) and let the row wrap at this width.', 'استخدم الخصائص المنطقية (inset-inline وmargin-inline) ودع الصف يلتف عند هذا العرض.'),
  rule('HZP-NUM-001', 'The counted noun does not agree with its number', 'المعدود لا يوافق عدده', 'Choose the form with Intl.PluralRules("ar"): one, two, few (3–10), many (11–99), other.', 'اختر الصيغة بـ ‎Intl.PluralRules("ar")‎: one وtwo وfew (3–10) وmany (11–99) وother.'),
  rule('HZP-NUM-002', 'Two digit sets inside one number', 'نظاما أرقام داخل رقم واحد', 'Format the whole number once, with an explicit numbering system.', 'نسّق الرقم كله مرة واحدة بنظام أرقام صريح.'),
  rule('HZP-NUM-003', 'A programming value is shown to the reader', 'قيمة برمجية ظاهرة للقارئ', 'Handle the empty and unreadable cases before formatting.', 'عالج حالة الفراغ وحالة القيمة غير المقروءة قبل التنسيق.'),
  rule('HZP-NUM-004', 'An English date inside Arabic text', 'تاريخ إنجليزي داخل نص عربي', 'Format it with Intl.DateTimeFormat("ar-EG") or the region you serve, with an explicit calendar and numbering system.', 'نسّقه بـ ‎Intl.DateTimeFormat("ar-EG")‎ أو بمنطقة جمهورك، مع تقويم ونظام أرقام صريحين.'),
  rule('HZP-NUM-005', 'Counts to be read by a person', 'أعداد تحتاج قارئًا', 'Have a reader of Arabic check these phrases for 0, 1, 2, 3, 11 and 100.', 'اعرض هذه العبارات على قارئ عربي مع الأعداد 0 و1 و2 و3 و11 و100.'),
]

const byId = new Map(RULES.map((r) => [r.id, r]))

export function getRule(id: string): Rule {
  const found = byId.get(id)
  if (!found) throw new Error(`unknown rule ${id}`)
  return found
}

const matches = (id: string, pattern: string): boolean => {
  const p = pattern.toUpperCase().replace(/^(?!HZP-)/, 'HZP-')
  return id === p || id.startsWith(`${p}-`)
}

/** Whether a rule id or area selects at least one rule. */
export const isKnownSelector = (pattern: string): boolean => RULES.some((r) => matches(r.id, pattern))

/** `wants('INP')`, `wants('HZP-REN-001')`: is anything under this selector switched on? */
export function selector(only: readonly string[] | undefined): (pattern: string) => boolean {
  if (!only || only.length === 0) return () => true
  const enabled = RULES.filter((r) => only.some((o) => matches(r.id, o)))
  return (pattern) => enabled.some((r) => matches(r.id, pattern))
}
