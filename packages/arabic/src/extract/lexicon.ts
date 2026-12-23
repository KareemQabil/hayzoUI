/**
 * Cue words, folded like the text (hamza, taa marbuta, alef maqsura and tashkeel gone). Written by hand; the
 * dialect coverage needs a native reviewer (README).
 */
import { foldWord } from '../quantity/fold'

const set = (words: string): ReadonlySet<string> => new Set(words.split(/\s+/).filter(Boolean).map(foldWord))

/** Words that end a name, a street or a landmark written without punctuation. */
export const STOP = set(`
  الاسم اسم باسم اسمي رقم رقمي رقمه رقمها تليفون التليفون تلفون التلفون تليفوني موبايل الموبايل موبايلي جوال الجوال جوالي واتس واتساب هاتف الهاتف
  العنوان عنوان عنواني للعنوان المحافظة محافظة المدينة مدينة الحي حي شارع الشارع ش عمارة العمارة مبنى المبنى بناية برج فيلا الفيلا بيت منزل الدور دور الطابق طابق شقة الشقة
  جنب بجانب بجوار قدام أمام خلف ورا وراء قصاد مقابل قريب متفرع أمامه فوق تحت
  الطلب طلب طلبي أوردر الأوردر اوردري الإجمالي إجمالي المبلغ مبلغ الحساب المجموع السعر بسعر التوصيل توصيل الشحن الدفع ملحوظة ملاحظة ملاحظات نوت الكمية المقاس مقاس
  عايز عاوز عايزة عاوزة عايزين محتاج محتاجة أبغى ابغا نبغى أبي ابى نبي أريد اريد ودي حابب حابة بدي هات هاتلي هاتوا ابعت ابعتلي ابعتولي ابعتوا ابعته ابعتها أرسل ارسلوا وصل وصلني وصلوا توصل توصلوا
  طلبت طالب كنت حولت دفعت ساكن ساكنة كلمني كلميني اتصل رن سيب
  يوم بكرة بكرا النهاردة النهارده اليوم غدا بعد قبل الساعة موعد لو يا ياريت ممكن علشان عشان بسرعة ضروري شكرا وشكرا من في على الى عن مع لحد او و ولا لا مش مو ليس غير بس كام كم فين
  هنا دلوقتي الان عند اللي بالظبط كمان حاجة عندي عندنا عندكم معايا السن العمر عمري سني الوظيفة المهنة الجنسية الايميل ايميل البريد تاريخ مواليد وعايز عليكم صباح مساء تم
  name phone mobile address city street st floor apt apartment flat building total note order size and on in at to from pls please
`)

/** Common given names and family-name openers. Evidence for a name, never proof: nothing found only here is `certain`. */
export const GIVEN_NAMES = set(`
  محمد أحمد محمود مصطفى علي عمر عثمان حسن حسين إبراهيم إسماعيل يوسف يعقوب إسحاق موسى عيسى داوود سليمان زكريا يحيى صالح هود نوح آدم إدريس يونس أيوب هارون
  عبدالله عبدالرحمن عبدالرحيم عبدالعزيز عبدالحميد عبدالفتاح عبدالمنعم عبدالقادر عبدالكريم عبدالمجيد عبداللطيف عبدالسلام عبدالناصر عبدالوهاب عبدالخالق عبدالإله عبدالمحسن عبد
  خالد طارق وليد هشام هاني سامي سامح سمير سعيد سعد سعود سلطان سلمان سالم سليم فهد فيصل فارس فؤاد فتحي فريد فوزي فادي بندر بدر بسام باسم بلال بهاء تامر تركي توفيق ثامر جمال جابر جاسم جورج جرجس حازم حاتم حامد حمدي حمزة
  راشد رامي رائد رضا رمضان رياض زياد زكي زين شادي شريف شوقي صلاح صبري طلال طه عادل عاطف عامر عباس عصام عماد عمرو علاء غسان غازي قاسم كامل كريم كمال ماجد مازن مالك ماهر مجدي محسن مدحت مروان مشعل معاذ منصور منير مؤمن مهند
  نادر ناصر نايف نبيل نواف نصر وائل وسام ياسر ياسين يزيد أشرف أكرم أمجد أمير أمين أنس أنور أيمن أسامة أسعد إيهاب إياد إسلام أدهم كيرلس مينا بيتر جون مايكل بطرس حسام حسني شكري لطفي نجيب
  فاطمة عائشة خديجة زينب مريم سارة سارا نورة نوره نورا نور هدى هند هبة هالة هناء هيفاء منى مها مي ميادة منال منيرة مروة مرام ملك ليلى لينا لمياء لمى لطيفة لبنى رنا رانيا ريم ريهام رشا رغد روان رحاب رضوى دينا دعاء دلال داليا دانة
  سلمى سمر سمية سهام سهى سناء سعاد سحر سلوى شيماء شهد شيرين شروق صفاء ضحى عبير عفاف علا غادة غدير فرح فريدة كوثر نادية نجلاء نجوى نسرين نهى نهلة نوال نوف ندى نرمين هاجر وفاء ولاء ياسمين يارا يسرا أسماء أمل أماني أميرة أمينة آمال آلاء علياء صباح آية إيمان إيناس ابتسام بسمة بشرى جميلة جنى حنان حنين
  ابو ام بن بنت ابن
  سها رغدة لجين ليان جوري رهف شادن ريما ديما لولوة موضي نوير العنود الجوهرة حصة منيرة مشاعل بدور إسراء نهال سوزان شاهندة صابرين عزة فوزية نبيلة هدير هويدا جيهان نعيمة سميرة سوسن
  متعب سطام مشاري راكان ريان زايد حمد حمود فواز معتز منذر هيثم وجدي شهاب ضياء رفعت رأفت جلال جاد مشاري خليل رزق سيد
  mohamed mohammed muhammad ahmed ahmad mahmoud mostafa ali omar hassan hussein ibrahim youssef yousef khaled khalid tarek hany sami karim kareem adel amr laila layla sara sarah nour nora mona heba dina rania reem salma yasmin mariam maryam majed fahad faisal saud sultan nasser
`)

/**
 * Names that lose the letter which tells them from an ordinary word when the text is folded, with the spelling that
 * settles it: «علي» and «على», «هناء» and «هنا», «ولاء» and «ولا», «آلاء» and «إلا». null: the two are written alike.
 */
export const NAME_OR_WORD: ReadonlyMap<string, RegExp | null> = new Map<string, RegExp | null>([
  ['علي', /ي\p{M}*$/u], ['هنا', /ء/], ['ولا', /ء/], ['الا', /ء|آ/], ['عليا', /ء/], ['صباح', null], ['باسم', null], ['خلف', null], ['امام', /إ/],
])
/** «الاسم على الفاتورة», «أنا على الطريق», «صباح الخير»: after these the word before is not a name. */
export const AFTER_A_WORD = set('الأوردر أوردر الاوردر الطلب طلب الفاتورة فاتورة البوليصة الشحنة الكرتونة العلبة الباب الباكدج الطريق اسم العنوان الواتس الواتساب الكارت البطاقة الهوية الحساب التليفون الموبايل الجوال نفس الخير النور الفل بعض كل')

export const NAME_PARTICLES = set('بن بنت ابن ابو ام عبد ال آل el al bin abu')

/** Nouns that open a landmark. */
export const PLACE_NOUNS = set(`
  مسجد جامع صيدلية مدرسة مستشفى بنك محطة سوبر سوبرماركت ماركت كافيه مطعم نادي كنيسة محل كوبري موقف بنزينة مول حديقة مكتبة مخبز فرن مستوصف جامعة معهد قسم سنترال بريد ميدان قاعة عيادة مركز هايبر هايبرماركت بقالة دوار برج معرض فندق ملعب مجمع سوق
`)
/** «سيب الأوردر قدام الباب»: where to leave it, not where the building is. */
export const NOT_LANDMARK = set('الباب باب البيت العمارة الشقة البواب المدخل الاسانسير بعض بيتي العنوان المحل الناس الكاميرا')

export const NEGATION = set('مش مو موب ليس غير بلاش بدون بلا مفيش مافي مافيش ماعدا بدل شيل الغي الغيها كنسل without not no')
/** The writer changes their mind. */
export const CORRECTION = set('قصدي اقصد خليهم خليها خليه خلها خلهم خله استنى استني لا لأ عفوا sorry كنسل الغي عدل عدلها بدل')

/** «الاسم: زي المرة اللي فاتت» */
export const NOT_A_NAME = set('نفس زي المرة نفسه نفسها معروف مجهول فاضي same as before unknown none test')

/** «لو جبت ٣ كيلو رز»: a condition. «لو سمحت» is only polite. */
export const IF = set('لو اذا if')

export const SOMEONE_ELSE = set('المندوب السواق السائق أخويا اخوي أختي جوزي زوجي مراتي زوجتي ابني بنتي والدي والدتي ماما بابا البواب الحارس صاحبي زميلي المحل خدمة الفرع')
/** Somebody else's by its ending: «بتاعكم», «رقمكم», «محلك», «رقمه». «بتاعي» and «رقمي» are not here. */
export const THEIRS = /^[وبل]?(?:ال)?(?:بتاع|بتوع|حق|تبع|رقم|ارقام|نمر[هت]|موبايل|تليفون|تلفون|جوال|هاتف|واتس|واتساب|عند|محل|فرع|شرك[هت]|متجر|اعلان|صفح[هت]|حساب|محفظ[هت]|خدم[هت])(?:ك|كم|كو|كوا|ه|ها|هم|نا)$/
/** Where a number was seen: an ad, a page, a shop front. */
export const SEEN_IN = set('الإعلان إعلان اعلانكم البوست بوست المنشور منشور الصفحة صفحة البيدج بيدج الفيس فيسبوك الفيسبوك انستجرام الانستجرام تيكتوك اللافتة اليافطة الكارت ad page post')
/** Money moved to or from the number. */
export const WALLET = set('محفظة المحفظة محفظتي كاش انستاباي إنستاباي instapay cash wallet pay حولت حولتلك حولتلكم حولنا هحول احول أحول تحويل التحويل بالتحويل محول المحول اتحول اتحولت حول الدفع ادفع')
/** A business, or a person who is not the one ordering. */
export const BUSINESS = set('المحل محل الفرع فرع المتجر متجر الشركة شركة المطعم الصيدلية المعرض البائع البايع التاجر المورد العملاء السنتر الكول سنتر الدعم الإدارة الاداره المكتب support shop store')
/** The writer used or found this number: it is not theirs. */
export const REACHED = set('اتصلت بتصل كلمت بكلم بكلمكم كلمتكم رنيت رنت لقيت شفت شوفت اخدت أخذت خدت جبت دقيت بدق اتصلوا اتصلو كلمني كلمنى جالي')
/** The writer asks to be reached on the number that follows. «للتواصل» and «اتصل» are not here: ads say them too. */
export const REACH_ME = set('كلموني كلمني كلميني راسلوني راسلني واتسوني')
/** Phone words that name no owner and may be an ad's own. */
export const CALL = set('اتصل كلمني رقمك')

export const PHONE_LABEL = set('رقم رقمي الرقم رقمك تليفون التليفون تلفون التلفون تليفوني تلفوني موبايل الموبايل موبايلي جوال الجوال جوالي واتس واتساب هاتف الهاتف ت phone mobile tel whatsapp كلمني اتصل')
export const OWN_PHONE = set('رقمي جوالي موبايلي تليفوني تلفوني هاتفي نمرتي واتسابي واتسي ارقامي')
/** Words that may stand between a phone label and the number without changing whose it is. */
export const PHONE_FILLER = set('هو هي الجديد الحالي الشخصي الأساسي تاني الواتس واتس واتساب الواتساب موبايل الموبايل المحمول محمول جوال الجوال تليفون التليفون هاتف الهاتف رقم الرقم على علي عليه عليا بتاعي الخاص بي فودافون اورنج اتصالات is my number no')

/** Words that say an order goes to the place after them. «في» and «ل» alone do not: «أخويا في القاهرة». */
export const DELIVER_TO = set('توصيل توصيله التوصيل للتوصيل العنوان عنوان عنواني للعنوان المحافظة محافظة المدينة مدينة ساكن ساكنة ساكنين مقيم مقيمة سكني موقعي city address deliver delivery')
/** «بتوصلوا القاهرة؟»: with or without the question mark, these ask. */
export const ASKS_DELIVERY = /^[وفه]?(?:هل|ب[تي]?وصلو[ان]?|بتوصل|بيوصل|توصلون|توصلوا|بتشحنو[ان]?|بتشحن|تشحنون|بتبعتو[ان]?|بترسلو[ان]?|ترسلون|بتغطو[ان]?|تغطون|متاح|متوفر|عندكم|عندكو|فيه)$/
/** «كنت ساكن في», «العنوان القديم»: no longer true. */
export const NO_LONGER = set('القديم القديمة سابقا قديم قديما')
export const QUESTION_WORD = set('ايه إيه ايش وش شو كام انهي أنهي اي أي وين فين منين مين')

export const TIME_WORDS = set('الصبح الصباح صباحا الضهر الظهر العصر المغرب العشا العشاء المسا المساء مساء مساءا بالليل بليل الليل ليلا الفجر الساعة ص م am pm')

export const TOTAL = set('الكل الإجمالي إجمالي الاجماليه المجموع مجموع total الكلي النهائي الإجمالية الصافي')
export const AMOUNT_LABEL = set('المبلغ مبلغ بمبلغ القيمة قيمة بقيمة الحساب السعر سعر سعره سعرها بسعر التكلفة amount price')
/** Labels that name what is owed when nothing but {@link OWED_FILLER} stands between them and the amount. */
export const OWED = set('المبلغ مبلغ بمبلغ القيمة بقيمة الحساب المطلوب المستحق amount due')
export const OWED_FILLER = set('المطلوب المستحق الطلب طلب طلبي للطلب الأوردر أوردر اوردري للأوردر الفاتورة فاتورة للفاتورة كله كلها كلو كده هو هي يكون بيكون يبقى هيبقى طلع النهائي الكلي الإجمالي الاجماليه اجمالي المبلغ مبلغ بمبلغ الحساب القيمة قيمة وقدره شامل شاملة بالتوصيل بالشحن التوصيل الشحن مع عند الاستلام الدفع is of the amount order')
/** Money that is not the price of this order at all. */
export const NOT_THIS_ORDER = set('استرجاع الاسترجاع استرداد الاسترداد مرتجع المرتجع ترجع ترجعوا ترجعولي ترجعلي ترجعوه ترجعوهم رجعوا رجعولي رجعلي رجعتلي رجعت يرجع يرجعلي ارجاع إرجاع refund refunded رصيد رصيدي الرصيد balance كوبون الكوبون كوبونات قسيمة coupon voucher الادنى الاقصى الأدنى الأقصى مرتبي راتبي وفرت بقشيش الضريبة ضريبة غرامة تعويض ميزانيتي ميزانية الميزانية ميزانيتنا اخري اخرنا سقف حدي معايا معي')
/** Money already sent or held. */
export const MOVED = set('حولت حولتلك حولتلكم حولنا هحول احول تحويل التحويل محول المحول اتحول اتحولت بعتلك بعتلكم بعت دفعت دفعنا مدفوع المدفوع سددت سداد استلمت وصلكم وصلتكم عربون العربون مقدم المقدم paid sent transfer')
/** «الطلب اللي فات كان الإجمالي ٣٠٠» */
export const EARLIER = set('فات فاتت الماضي الماضية السابق السابقة القديم القديمة المرة زمان امبارح last previous')

export const ROLE_WORDS: ReadonlyArray<readonly ['shipping' | 'paid' | 'remaining' | 'discount' | 'price', ReadonlySet<string>]> = [
  ['shipping', set('التوصيل توصيل الشحن شحن delivery shipping')],
  ['remaining', set('الباقي باقي المتبقي متبقي الفاضل remaining')],
  ['discount', set('خصم الخصم خصمه discount')],
  ['paid', set('عربون العربون مقدم المقدم الدفعة دفعة دفعت المدفوع وصلني حولت حولتلك محول مدفوع paid')],
  ['price', set('الكيلو الحبة القطعة العلبة الواحد الواحدة الدستة الكرتونة سعر بسعر السعر price')],
]
/** «شامل التوصيل», «بعد الشحن»: the word after these does not name the amount. */
export const NOT_ROLE = set('شامل شاملة بعد مع غير بدون قبل يشمل')
/** «معايا ٥٠٠ جنيه», «أقل من ١٠٠ جنيه». */
export const NOT_AN_AMOUNT_DUE = set('مرتبي راتبي وفرت كوبون الادنى الاقصى الضريبة ضريبة بقشيش عليا معايا معي عندي أقل أكثر أكتر فكة رصيد')

/** «١٠٠٠ جنيه مقدم»: part of what is owed. */
export const DEPOSIT = set('عربون العربون مقدم المقدم الدفعة دفعة وصلني')
/** «٣٠٠ جنيه للواحد»: a price for one, not for the order. */
export const PER_ONE = set('لكل للكيلو للواحد للواحدة للحبة للقطعة للعلبة للفرد الواحد الواحدة each per')
/** The day or the order is already behind the writer. */
export const PAST_VERB = set('طلبت طلبته طلبتها طلبنا وصل وصلت وصلني كان كانت كنت استلمت استلمته اشتريت بعت بعتلكم جه جالي')

/** The writer is not sure. */
export const HEDGE = set('المفروض فاكر فاكرة أظن اعتقد غالبا احتمال يمكن باين شكله شكلها maybe')
export const ASKED = set('بكام بكم سعر كام كم عندكم عندك فيه how')
/** Before a date: from it, until it, not on it. */
export const DATE_BOUND = set('من لحد لغاية لغايه حتى لين الى قبل بعد حد مواليد')
/** «شقة ٣ غرف», «بيت ٣ أدوار», «شقة ١٢٠ متر»: the number counts, it does not name. */
export const COUNTED = set('غرف أوض أدوار طوابق شقق متر م امتار حمام عمارات بيوت أشخاص أفراد فرد مرات مرة أيام شهور')

export const SIZE_WORDS = set('رقمه رقمها مقاس المقاس مقاسي نمرة نمره حجم سايز size رقم موديل الدور شقة عمارة')
export const FILLER = set('من ال عدد العدد x الكمية كمية طلب qty quantity')
/** The number after these is how many, whatever other numbers stand near («ايفون 13 عدد 2»). */
export const COUNT_LABEL = set('عدد العدد الكمية كمية كميه بعدد qty quantity pcs')
export const WANT = set('عايز عاوز عايزة عاوزة عايزين محتاج محتاجة أبغى ابغا نبغى أبي ابى نبي أريد ودي حابب حابة هات هاتلي ابعت ابعتلي بدي need want')
