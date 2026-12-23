/**
 * Test fixture, not runtime data. Copied without change of meaning from the research corpus:
 *   data/fixtures/names.json — corpus commit b833d48, method: authored, confidence: needs-review.
 * Synthetic names; lengths and clusters are ICU facts, directions come from UCD bidi classes, search keys from a
 * re-implementation of arabic.search.v1. The choice and spelling of the names still need a native reviewer.
 * Format, control and non-ASCII space characters are written as \u escapes so that they stay visible in review.
 * Extracted once with a throw-away script (not in the repository); when knowledge/compile emits test fixtures this
 * file should come from it. Do not edit by hand.
 */
export const NAMES_CONFIDENCE = 'needs-review' as const

export interface NameCase {
  id: string
  text: string
  codePoints: number
  utf16Length: number
  graphemes: number
  firstStrong: 'rtl' | 'ltr' | null
  dominant: 'rtl' | 'ltr' | null
  strict: string
  default: string
  duplicateCheck: string
  tags: readonly string[]
}

const n = (id: string, text: string, counts: readonly [number, number, number], dirs: readonly ['rtl' | 'ltr' | null, 'rtl' | 'ltr' | null], keys: readonly [string, string, string], tags: string): NameCase => ({
  id,
  text,
  codePoints: counts[0],
  utf16Length: counts[1],
  graphemes: counts[2],
  firstStrong: dirs[0],
  dominant: dirs[1],
  strict: keys[0],
  default: keys[1],
  duplicateCheck: keys[2],
  tags: tags.split(','),
})

export const NAMES: readonly NameCase[] = [
  n('NM-001', 'عبد الله', [8, 8, 8], ['rtl', 'rtl'], ['عبد الله', 'عبد الله', 'عبدالله'], 'compound,abd,group:abdullah'),
  n('NM-002', 'عبدالله', [7, 7, 7], ['rtl', 'rtl'], ['عبدالله', 'عبدالله', 'عبدالله'], 'compound,abd,joined,group:abdullah'),
  n('NM-003', 'عبد اللّه', [9, 9, 8], ['rtl', 'rtl'], ['عبد الله', 'عبد الله', 'عبدالله'], 'compound,abd,tashkeel,group:abdullah'),
  n('NM-004', 'عبد الرحمن', [10, 10, 10], ['rtl', 'rtl'], ['عبد الرحمن', 'عبد الرحمن', 'عبدالرحمن'], 'compound,abd,group:abdulrahman'),
  n('NM-005', 'عبدالرحمن', [9, 9, 9], ['rtl', 'rtl'], ['عبدالرحمن', 'عبدالرحمن', 'عبدالرحمن'], 'compound,abd,joined,group:abdulrahman'),
  n('NM-006', 'عبد  الرحمن', [11, 11, 11], ['rtl', 'rtl'], ['عبد الرحمن', 'عبد الرحمن', 'عبدالرحمن'], 'compound,abd,double-space,group:abdulrahman'),
  n('NM-007', 'أبو بكر', [7, 7, 7], ['rtl', 'rtl'], ['أبو بكر', 'ابو بكر', 'ابوبكر'], 'compound,kunya,group:abubakr'),
  n('NM-008', 'ابو بكر', [7, 7, 7], ['rtl', 'rtl'], ['ابو بكر', 'ابو بكر', 'ابوبكر'], 'compound,kunya,hamza-variant,group:abubakr'),
  n('NM-009', 'أبوبكر', [6, 6, 6], ['rtl', 'rtl'], ['أبوبكر', 'ابوبكر', 'ابوبكر'], 'compound,kunya,joined,group:abubakr'),
  n('NM-010', 'أم أيمن', [7, 7, 7], ['rtl', 'rtl'], ['أم أيمن', 'ام ايمن', 'امايمن'], 'compound,kunya'),
  n('NM-011', 'نور الدين', [9, 9, 9], ['rtl', 'rtl'], ['نور الدين', 'نور الدين', 'نورالدين'], 'compound,din,group:nureddin'),
  n('NM-012', 'نورالدين', [8, 8, 8], ['rtl', 'rtl'], ['نورالدين', 'نورالدين', 'نورالدين'], 'compound,din,joined,group:nureddin'),
  n('NM-013', 'سيف الإسلام', [11, 11, 11], ['rtl', 'rtl'], ['سيف الإسلام', 'سيف الاسلام', 'سيفالاسلام'], 'compound'),
  n('NM-014', 'محيي الدين', [10, 10, 10], ['rtl', 'rtl'], ['محيي الدين', 'محيي الدين', 'محييالدين'], 'compound,din,double-yaa'),
  n('NM-015', 'جاد الله', [8, 8, 8], ['rtl', 'rtl'], ['جاد الله', 'جاد الله', 'جادالله'], 'compound'),
  n('NM-016', 'عبد ربه', [7, 7, 7], ['rtl', 'rtl'], ['عبد ربه', 'عبد ربه', 'عبدربه'], 'compound,abd'),
  n('NM-017', 'ذو الفقار', [9, 9, 9], ['rtl', 'rtl'], ['ذو الفقار', 'ذو الفقار', 'ذوالفقار'], 'compound'),
  n('NM-020', 'خالد بن ماجد العتيبي', [20, 20, 20], ['rtl', 'rtl'], ['خالد بن ماجد العتيبي', 'خالد بن ماجد العتيبي', 'خالدبنماجدالعتيبي'], 'particle,bin'),
  n('NM-021', 'فاطمة بنت علي الهاشمي', [21, 21, 21], ['rtl', 'rtl'], ['فاطمة بنت علي الهاشمي', 'فاطمة بنت علي الهاشمي', 'فاطمهبنتعليالهاشمي'], 'particle,bint'),
  n('NM-022', 'سالم آل حمدان', [13, 13, 13], ['rtl', 'rtl'], ['سالم آل حمدان', 'سالم ال حمدان', 'سالمالحمدان'], 'particle,aal,group:aal-hamdan'),
  n('NM-023', 'سالم ال حمدان', [13, 13, 13], ['rtl', 'rtl'], ['سالم ال حمدان', 'سالم ال حمدان', 'سالمالحمدان'], 'particle,aal,hamza-variant,group:aal-hamdan'),
  n('NM-024', 'سالم الحمدان', [12, 12, 12], ['rtl', 'rtl'], ['سالم الحمدان', 'سالم الحمدان', 'سالمالحمدان'], 'particle,article,group:aal-hamdan'),
  n('NM-025', 'ابن حازم', [8, 8, 8], ['rtl', 'rtl'], ['ابن حازم', 'ابن حازم', 'ابنحازم'], 'particle,ibn'),
  n('NM-026', 'منى أبو العلا', [13, 13, 13], ['rtl', 'rtl'], ['منى أبو العلا', 'منى ابو العلا', 'منيابوالعلا'], 'particle,abu,family'),
  n('NM-027', 'يوسف بن علي', [11, 11, 11], ['rtl', 'rtl'], ['يوسف بن علي', 'يوسف بن علي', 'يوسفبنعلي'], 'particle,bin,family'),
  n('NM-028', 'محمد ولد أحمد', [13, 13, 13], ['rtl', 'rtl'], ['محمد ولد أحمد', 'محمد ولد احمد', 'محمدولداحمد'], 'particle,ould'),
  n('NM-029', 'الـمنصور', [8, 8, 8], ['rtl', 'rtl'], ['المنصور', 'المنصور', 'المنصور'], 'particle,article,tatweel'),
  n('NM-030', 'بو خالد', [7, 7, 7], ['rtl', 'rtl'], ['بو خالد', 'بو خالد', 'بوخالد'], 'particle,bu'),
  n('NM-031', 'عائشة بنت عبد الله بن سعيد', [26, 26, 26], ['rtl', 'rtl'], ['عائشة بنت عبد الله بن سعيد', 'عايشة بنت عبد الله بن سعيد', 'عايشهبنتعبداللهبنسعيد'], 'particle,bint,bin,compound'),
  n('NM-035', 'محمد عبد الرحمن إبراهيم عبد اللطيف السيد أبو النجا الشرقاوي', [59, 59, 59], ['rtl', 'rtl'], ['محمد عبد الرحمن إبراهيم عبد اللطيف السيد أبو النجا الشرقاوي', 'محمد عبد الرحمن ابراهيم عبد اللطيف السيد ابو النجا الشرقاوي', 'محمدعبدالرحمنابراهيمعبداللطيفالسيدابوالنجاالشرقاوي'], 'long'),
  n('NM-036', 'عبد العزيز بن عبد الرحمن بن عبد اللطيف بن إبراهيم الدوسري', [57, 57, 57], ['rtl', 'rtl'], ['عبد العزيز بن عبد الرحمن بن عبد اللطيف بن إبراهيم الدوسري', 'عبد العزيز بن عبد الرحمن بن عبد اللطيف بن ابراهيم الدوسري', 'عبدالعزيزبنعبدالرحمنبنعبداللطيفبنابراهيمالدوسري'], 'long,particle,bin'),
  n('NM-037', 'نور الهدى مصطفى كمال الدين عبد المقصود', [38, 38, 38], ['rtl', 'rtl'], ['نور الهدى مصطفى كمال الدين عبد المقصود', 'نور الهدى مصطفى كمال الدين عبد المقصود', 'نورالهديمصطفيكمالالدينعبدالمقصود'], 'long,compound'),
  n('NM-038', 'Mohamed Abdelrahman Ibrahim Abdellatif Elsayed Abouelnaga Elsharkawy', [68, 68, 68], ['ltr', 'ltr'], ['mohamed abdelrahman ibrahim abdellatif elsayed abouelnaga elsharkawy', 'mohamed abdelrahman ibrahim abdellatif elsayed abouelnaga elsharkawy', 'mohamedabdelrahmanibrahimabdellatifelsayedabouelnagaelsharkawy'], 'long,latin'),
  n('NM-040', 'مُحَمَّد', [8, 8, 4], ['rtl', 'rtl'], ['محمد', 'محمد', 'محمد'], 'tashkeel,variant,group:muhammad'),
  n('NM-041', 'محمّد', [5, 5, 4], ['rtl', 'rtl'], ['محمد', 'محمد', 'محمد'], 'tashkeel,shadda-only,variant,group:muhammad'),
  n('NM-042', 'محمد', [4, 4, 4], ['rtl', 'rtl'], ['محمد', 'محمد', 'محمد'], 'variant,group:muhammad'),
  n('NM-043', 'مـحـمـد', [7, 7, 7], ['rtl', 'rtl'], ['محمد', 'محمد', 'محمد'], 'tatweel,variant,group:muhammad'),
  n('NM-044', 'عَلِيّ', [6, 6, 3], ['rtl', 'rtl'], ['علي', 'علي', 'علي'], 'tashkeel'),
  n('NM-045', 'عُمَر', [5, 5, 3], ['rtl', 'rtl'], ['عمر', 'عمر', 'عمر'], 'tashkeel,group:omar-amr'),
  n('NM-046', 'عَمْرو', [6, 6, 4], ['rtl', 'rtl'], ['عمرو', 'عمرو', 'عمرو'], 'tashkeel,silent-waw,group:omar-amr'),
  n('NM-047', 'هُدًى', [5, 5, 3], ['rtl', 'rtl'], ['هدى', 'هدى', 'هدي'], 'tashkeel,tanween'),
  n('NM-050', 'أحمد', [4, 4, 4], ['rtl', 'rtl'], ['أحمد', 'احمد', 'احمد'], 'variant,hamza,group:ahmad'),
  n('NM-051', 'احمد', [4, 4, 4], ['rtl', 'rtl'], ['احمد', 'احمد', 'احمد'], 'variant,hamza,group:ahmad'),
  n('NM-052', 'إيمان', [5, 5, 5], ['rtl', 'rtl'], ['إيمان', 'ايمان', 'ايمان'], 'variant,hamza,group:iman'),
  n('NM-053', 'ايمان', [5, 5, 5], ['rtl', 'rtl'], ['ايمان', 'ايمان', 'ايمان'], 'variant,hamza,group:iman'),
  n('NM-054', 'آمنة', [4, 4, 4], ['rtl', 'rtl'], ['آمنة', 'امنة', 'امنه'], 'variant,madda,taa-marbuta,group:amina'),
  n('NM-055', 'امنة', [4, 4, 4], ['rtl', 'rtl'], ['امنة', 'امنة', 'امنه'], 'variant,madda,taa-marbuta,group:amina'),
  n('NM-056', 'آمنه', [4, 4, 4], ['rtl', 'rtl'], ['آمنه', 'امنه', 'امنه'], 'variant,madda,taa-marbuta,group:amina'),
  n('NM-057', 'ا\u0653منة', [5, 5, 4], ['rtl', 'rtl'], ['امنة', 'امنة', 'امنه'], 'variant,madda,decomposed,group:amina'),
  n('NM-058', 'هبة', [3, 3, 3], ['rtl', 'rtl'], ['هبة', 'هبة', 'هبه'], 'variant,taa-marbuta,group:heba'),
  n('NM-059', 'هبه', [3, 3, 3], ['rtl', 'rtl'], ['هبه', 'هبه', 'هبه'], 'variant,taa-marbuta,group:heba'),
  n('NM-060', 'فاطمة', [5, 5, 5], ['rtl', 'rtl'], ['فاطمة', 'فاطمة', 'فاطمه'], 'variant,taa-marbuta,group:fatima'),
  n('NM-061', 'فاطمه', [5, 5, 5], ['rtl', 'rtl'], ['فاطمه', 'فاطمه', 'فاطمه'], 'variant,taa-marbuta,group:fatima'),
  n('NM-062', 'يحيى', [4, 4, 4], ['rtl', 'rtl'], ['يحيى', 'يحيى', 'يحيي'], 'variant,alef-maqsura,group:yahya'),
  n('NM-063', 'يحيي', [4, 4, 4], ['rtl', 'rtl'], ['يحيي', 'يحيي', 'يحيي'], 'variant,alef-maqsura,group:yahya'),
  n('NM-064', 'مصطفى', [5, 5, 5], ['rtl', 'rtl'], ['مصطفى', 'مصطفى', 'مصطفي'], 'variant,alef-maqsura,group:mustafa'),
  n('NM-065', 'مصطفي', [5, 5, 5], ['rtl', 'rtl'], ['مصطفي', 'مصطفي', 'مصطفي'], 'variant,alef-maqsura,group:mustafa'),
  n('NM-066', 'ليلى', [4, 4, 4], ['rtl', 'rtl'], ['ليلى', 'ليلى', 'ليلي'], 'variant,alef-maqsura,group:layla'),
  n('NM-067', 'ليلي', [4, 4, 4], ['rtl', 'rtl'], ['ليلي', 'ليلي', 'ليلي'], 'variant,alef-maqsura,group:layla'),
  n('NM-068', 'مؤمن', [4, 4, 4], ['rtl', 'rtl'], ['مؤمن', 'مومن', 'مومن'], 'variant,hamza-on-waw,group:mumin'),
  n('NM-069', 'مومن', [4, 4, 4], ['rtl', 'rtl'], ['مومن', 'مومن', 'مومن'], 'variant,hamza-on-waw,group:mumin'),
  n('NM-070', 'هانئ', [4, 4, 4], ['rtl', 'rtl'], ['هانئ', 'هاني', 'هاني'], 'variant,hamza-on-yaa,group:hani'),
  n('NM-071', 'هاني', [4, 4, 4], ['rtl', 'rtl'], ['هاني', 'هاني', 'هاني'], 'variant,hamza-on-yaa,group:hani'),
  n('NM-072', 'إسراء', [5, 5, 5], ['rtl', 'rtl'], ['إسراء', 'اسرا', 'اسرا'], 'variant,hamza,final-hamza,group:israa'),
  n('NM-073', 'اسراء', [5, 5, 5], ['rtl', 'rtl'], ['اسراء', 'اسرا', 'اسرا'], 'variant,hamza,final-hamza,group:israa'),
  n('NM-074', 'إسرا', [4, 4, 4], ['rtl', 'rtl'], ['إسرا', 'اسرا', 'اسرا'], 'variant,hamza,final-hamza,group:israa'),
  n('NM-075', 'سارة', [4, 4, 4], ['rtl', 'rtl'], ['سارة', 'سارة', 'ساره'], 'variant,taa-marbuta,group:sara'),
  n('NM-076', 'ساره', [4, 4, 4], ['rtl', 'rtl'], ['ساره', 'ساره', 'ساره'], 'variant,taa-marbuta,group:sara'),
  n('NM-077', 'سارا', [4, 4, 4], ['rtl', 'rtl'], ['سارا', 'سارا', 'سارا'], 'variant,group:sara'),
  n('NM-078', 'علي', [3, 3, 3], ['rtl', 'rtl'], ['علي', 'علي', 'علي'], 'variant,alef-maqsura,group:ali'),
  n('NM-079', 'على', [3, 3, 3], ['rtl', 'rtl'], ['على', 'على', 'علي'], 'variant,alef-maqsura,group:ali'),
  n('NM-080', 'علی', [3, 3, 3], ['rtl', 'rtl'], ['علی', 'علی', 'علی'], 'variant,persian-yeh,group:ali'),
  n('NM-081', 'رؤى', [3, 3, 3], ['rtl', 'rtl'], ['رؤى', 'روى', 'روي'], 'variant,hamza-on-waw,alef-maqsura'),
  n('NM-082', 'طه', [2, 2, 2], ['rtl', 'rtl'], ['طه', 'طه', 'طه'], 'short'),
  n('NM-083', 'مي', [2, 2, 2], ['rtl', 'rtl'], ['مي', 'مي', 'مي'], 'short'),
  n('NM-090', 'أحمد Khaled', [11, 11, 11], ['rtl', 'rtl'], ['أحمد khaled', 'احمد khaled', 'احمدkhaled'], 'mixed'),
  n('NM-091', 'Sara حداد', [9, 9, 9], ['ltr', 'rtl'], ['sara حداد', 'sara حداد', 'saraحداد'], 'mixed,latin-first'),
  n('NM-092', 'Dr. سامي الحلبي', [15, 15, 15], ['ltr', 'rtl'], ['dr. سامي الحلبي', 'dr. سامي الحلبي', 'dr.ساميالحلبي'], 'mixed,latin-first,honorific'),
  n('NM-093', 'محمد (Mido) السيد', [17, 17, 17], ['rtl', 'rtl'], ['محمد (mido) السيد', 'محمد (mido) السيد', 'محمد(mido)السيد'], 'mixed,parentheses'),
  n('NM-094', 'Mohamed Ali Hassan سامي', [23, 23, 23], ['ltr', 'ltr'], ['mohamed ali hassan سامي', 'mohamed ali hassan سامي', 'mohamedalihassanسامي'], 'mixed,latin-dominant'),
  n('NM-095', 'سامي الحلبي (Sami Al-Halabi)', [28, 28, 28], ['rtl', 'rtl'], ['سامي الحلبي (sami al-halabi)', 'سامي الحلبي (sami al-halabi)', 'ساميالحلبي(samial-halabi)'], 'mixed,parentheses,transliteration'),
  n('NM-096', 'أحمد K.', [7, 7, 7], ['rtl', 'rtl'], ['أحمد k.', 'احمد k.', 'احمدk.'], 'mixed,initial'),
  n('NM-097', 'Sara Haddad', [11, 11, 11], ['ltr', 'ltr'], ['sara haddad', 'sara haddad', 'sarahaddad'], 'latin'),
  n('NM-098', 'Nour El-Din O\'Brien', [19, 19, 19], ['ltr', 'ltr'], ['nour el-din o\'brien', 'nour el-din o\'brien', 'nourel-dino\'brien'], 'latin,hyphen,apostrophe'),
  n('NM-100', 'م. ع. السيد', [11, 11, 11], ['rtl', 'rtl'], ['م. ع. السيد', 'م. ع. السيد', 'م.ع.السيد'], 'initial'),
  n('NM-101', 'م.ع. السيد', [10, 10, 10], ['rtl', 'rtl'], ['م.ع. السيد', 'م.ع. السيد', 'م.ع.السيد'], 'initial,no-space'),
  n('NM-102', 'A. M. Hassan', [12, 12, 12], ['ltr', 'ltr'], ['a. m. hassan', 'a. m. hassan', 'a.m.hassan'], 'initial,latin'),
  n('NM-103', 'ع. م.', [5, 5, 5], ['rtl', 'rtl'], ['ع. م.', 'ع. م.', 'ع.م.'], 'initial,only-initials'),
  n('NM-110', 'د. سامي الحلبي', [14, 14, 14], ['rtl', 'rtl'], ['د. سامي الحلبي', 'د. سامي الحلبي', 'د.ساميالحلبي'], 'honorific'),
  n('NM-111', 'د/ سامي الحلبي', [14, 14, 14], ['rtl', 'rtl'], ['د/ سامي الحلبي', 'د/ سامي الحلبي', 'د/ساميالحلبي'], 'honorific,slash'),
  n('NM-112', 'م. خالد منصور', [13, 13, 13], ['rtl', 'rtl'], ['م. خالد منصور', 'م. خالد منصور', 'م.خالدمنصور'], 'honorific'),
  n('NM-113', 'م/ خالد منصور', [13, 13, 13], ['rtl', 'rtl'], ['م/ خالد منصور', 'م/ خالد منصور', 'م/خالدمنصور'], 'honorific,slash'),
  n('NM-114', 'أ. منى عبد الفتاح', [17, 17, 17], ['rtl', 'rtl'], ['أ. منى عبد الفتاح', 'ا. منى عبد الفتاح', 'ا.منيعبدالفتاح'], 'honorific,compound'),
  n('NM-115', 'أ.د. هالة مؤمن', [14, 14, 14], ['rtl', 'rtl'], ['أ.د. هالة مؤمن', 'ا.د. هالة مومن', 'ا.د.هالهمومن'], 'honorific,double'),
  n('NM-116', 'الحاج محمود', [11, 11, 11], ['rtl', 'rtl'], ['الحاج محمود', 'الحاج محمود', 'الحاجمحمود'], 'honorific,word'),
  n('NM-117', 'الشيخ/ ناصر', [11, 11, 11], ['rtl', 'rtl'], ['الشيخ/ ناصر', 'الشيخ/ ناصر', 'الشيخ/ناصر'], 'honorific,word,slash'),
  n('NM-118', 'السيدة/ ليلى حسن', [16, 16, 16], ['rtl', 'rtl'], ['السيدة/ ليلى حسن', 'السيدة/ ليلى حسن', 'السيده/ليليحسن'], 'honorific,word,slash'),
  n('NM-120', '  أحمد  ', [8, 8, 8], ['rtl', 'rtl'], ['أحمد', 'احمد', 'احمد'], 'whitespace,untrimmed'),
  n('NM-121', 'عبد\u00a0الله', [8, 8, 8], ['rtl', 'rtl'], ['عبد الله', 'عبد الله', 'عبدالله'], 'whitespace,nbsp,compound,group:abdullah'),
  n('NM-122', 'پریسا', [5, 5, 5], ['rtl', 'rtl'], ['پریسا', 'پریسا', 'پریسا'], 'persian'),
  n('NM-123', 'علی\u200cرضا', [7, 7, 6], ['rtl', 'rtl'], ['علی\u200cرضا', 'علی\u200cرضا', 'علی\u200cرضا'], 'persian,zwnj'),
  n('NM-124', 'أحمد\u200f', [5, 5, 5], ['rtl', 'rtl'], ['أحمد\u200f', 'احمد\u200f', 'احمد'], 'bidi-control,pasted,group:ahmad'),
]

/** group → [member ids, distinct duplicate-check keys, distinct default keys] */
export const NAME_GROUPS: Readonly<Record<string, readonly [readonly string[], number, number]>> = {
  'abdullah': [['NM-001', 'NM-002', 'NM-003', 'NM-121'], 1, 2],
  'abdulrahman': [['NM-004', 'NM-005', 'NM-006'], 1, 2],
  'abubakr': [['NM-007', 'NM-008', 'NM-009'], 1, 2],
  'nureddin': [['NM-011', 'NM-012'], 1, 2],
  'aal-hamdan': [['NM-022', 'NM-023', 'NM-024'], 1, 2],
  'muhammad': [['NM-040', 'NM-041', 'NM-042', 'NM-043'], 1, 1],
  'omar-amr': [['NM-045', 'NM-046'], 2, 2],
  'ahmad': [['NM-050', 'NM-051', 'NM-124'], 1, 2],
  'iman': [['NM-052', 'NM-053'], 1, 1],
  'amina': [['NM-054', 'NM-055', 'NM-056', 'NM-057'], 1, 2],
  'heba': [['NM-058', 'NM-059'], 1, 2],
  'fatima': [['NM-060', 'NM-061'], 1, 2],
  'yahya': [['NM-062', 'NM-063'], 1, 2],
  'mustafa': [['NM-064', 'NM-065'], 1, 2],
  'layla': [['NM-066', 'NM-067'], 1, 2],
  'mumin': [['NM-068', 'NM-069'], 1, 1],
  'hani': [['NM-070', 'NM-071'], 1, 1],
  'israa': [['NM-072', 'NM-073', 'NM-074'], 1, 1],
  'sara': [['NM-075', 'NM-076', 'NM-077'], 2, 3],
  'ali': [['NM-078', 'NM-079', 'NM-080'], 2, 3],
}
