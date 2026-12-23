/**
 * The rules and weights, as data. `compareIdentity` adds the weights of the evidence it found, reads the verdict
 * from the thresholds, then applies the limits. Every number that decides a verdict is in this file.
 *
 * The weights are judgement, tuned on the DEV split of the synthetic set. They are not probabilities.
 */
export type IdentityVerdict = 'same' | 'likely' | 'unsure' | 'different'

export const THRESHOLDS: Readonly<Record<'same' | 'likely' | 'unsure', number>> = { same: 100, likely: 60, unsure: 30 }

/** Points for one name part that matches, by how common the name is: a shared «محمد» says little. */
export const PART_POINTS: Readonly<Record<1 | 2 | 3 | 'unknown', number>> = { 1: 8, 2: 14, 3: 22, unknown: 18 }

/** How much of those points a part keeps, by how it matched. */
export const PART_FACTOR = { exact: 1, variant: 0.95, transliteration: 0.85, ambiguous: 0.5, article: 0.5, shortened: 0.5, initial: 0.2, close: 0, nickname: 0, distinct: 0 } as const

/** Points for the way two whole names relate, before the points of their parts. */
export const NAME_RELATION_POINTS = {
  /** Every part of one is a part of the other, in order. */
  full: 30,
  /** Given and father's names agree; one record leaves out a later name. */
  'missing-later': 28,
  /** «الشرقاوي محمد أحمد»: the family name was written first. */
  'family-first': 26,
  /** «محمد علي» and «محمد أحمد علي»: the father's name is absent from one. An uncle and his nephew look the same. */
  'missing-father': 8,
  /** Given and father's names agree, then one gives a grandfather and the other a family name. */
  partial: 4,
  /** One of the records holds a single name. */
  'given-only': 4,
  /** Only the given name agrees; what follows cannot be compared. */
  'first-only': -10,
  /** The same given name with another father or family. */
  'part-conflict': -60,
  /** «محمد أحمد» and «أحمد محمد». */
  swapped: -70,
  /** «أحمد حسن» and «محمد أحمد حسن»: one name is the other's father. */
  'father-and-child': -80,
  /** The given names are different names. */
  different: -80,
  /** One of the records has no name. */
  unknown: 0,
} as const
export type NameRelation = keyof typeof NAME_RELATION_POINTS

/** A name on its own never reaches THRESHOLDS.same: this is the most it can give. */
export const NAME_POINTS_MAX = 75
/** Matched parts worth less than this in total make a common name. */
export const COMMON_NAME_BELOW = 34

export const FIELD_POINTS = {
  'national-id-same': 100,
  'national-id-near': -50,
  'national-id-conflict': -70,
  'phone-same': 60,
  'phone-same-fixed': 35,
  'phone-same-unverified': 40,
  'phone-shared-number': 5,
  'phone-different': -10,
  'email-same': 60,
  'email-role': 5,
  'email-different': -4,
  'code-same': 40,
  'code-person-same': 60,
  'code-person-conflict': -70,
  'address-same': 12,
  'address-similar': 6,
  'gender-title-conflict': -30,
} as const

/** Facts found while comparing that a limit can depend on. */
export type IdentityFlag =
  | 'id-conflict'
  | 'id-incomparable'
  | 'no-identifier'
  | 'common-name'
  | 'name-missing'
  | 'first-different'
  | 'part-conflict'
  | 'swapped'
  | 'father-and-child'
  | 'missing-father'
  | 'given-only'
  | 'incomparable-tail'
  | 'first-only'
  | 'ambiguous-spelling'
  | 'article-first'
  | 'shortened'
  | 'close-first'
  | 'close-part'
  | 'initial'
  | 'nickname'
  | 'yaa-or-alef'
  | 'title-as-name'
  | 'kunya'
  | 'relative'
  | 'business'
  | 'gender-conflict'
  | 'typing'

export interface VerdictLimit {
  id: string
  when: IdentityFlag
  /** The highest verdict allowed. */
  max: IdentityVerdict
  /** The limit is lifted when the records share this much. 'two-identifiers' = two of phone, email, national id. */
  unless?: 'national-id' | 'two-identifiers'
  why: { ar: string; en: string }
}

export const VERDICT_LIMITS: readonly VerdictLimit[] = [
  { id: 'conflicting-id', when: 'id-conflict', max: 'unsure', why: { ar: 'رقمان مختلفان من النوع نفسه لا يكونان لشخص واحد إلا بخطأ في الإدخال، وهذا يقرره إنسان.', en: 'Two different numbers of the same kind belong to one person only if one was mistyped; a person has to decide that.' } },
  { id: 'incomparable-id', when: 'id-incomparable', max: 'likely', why: { ar: 'رقما الهوية من نوعين مختلفين، فلا يؤكد أحدهما الآخر.', en: 'The identity numbers are of different kinds, so neither confirms the other.' } },
  { id: 'name-alone', when: 'no-identifier', max: 'likely', why: { ar: 'الاسم وحده لا يثبت أن السجلين لشخص واحد.', en: 'A name alone does not show that two records are one person.' } },
  { id: 'common-name', when: 'common-name', max: 'unsure', why: { ar: 'اسم شائع يحمله كثيرون، ولا يوجد رقم أو بريد مشترك.', en: 'Many people have this name, and there is no shared number or email.' } },
  { id: 'no-name', when: 'name-missing', max: 'unsure', unless: 'two-identifiers', why: { ar: 'أحد السجلين بلا اسم.', en: 'One of the records has no name.' } },
  { id: 'no-name-two', when: 'name-missing', max: 'likely', why: { ar: 'أحد السجلين بلا اسم.', en: 'One of the records has no name.' } },
  { id: 'family-first-name', when: 'first-different', max: 'different', unless: 'national-id', why: { ar: 'الاسم الأول مختلف: أفراد الأسرة يشتركون في الهاتف والعنوان.', en: 'The given names differ: members of a family share a phone and an address.' } },
  { id: 'id-other-name', when: 'first-different', max: 'unsure', why: { ar: 'رقم الهوية واحد والاسم مختلف: ربما سُجّل رقم أحد الأقارب.', en: 'One identity number with two names: a relative’s number may have been entered.' } },
  { id: 'other-father', when: 'part-conflict', max: 'unsure', why: { ar: 'الاسم الأول واحد وما بعده مختلف.', en: 'The given name agrees and a later name does not.' } },
  { id: 'father-and-child', when: 'father-and-child', max: 'different', unless: 'national-id', why: { ar: 'أحد الاسمين يبدو اسم والد الآخر.', en: 'One name looks like the name of the other’s father.' } },
  { id: 'father-and-child-id', when: 'father-and-child', max: 'unsure', why: { ar: 'رقم الهوية واحد، وأحد الاسمين يبدو اسم والد الآخر.', en: 'One identity number, and one name looks like the name of the other’s father.' } },
  { id: 'swapped', when: 'swapped', max: 'different', unless: 'national-id', why: { ar: 'ترتيب الاسمين معكوس: قد يكونان أبًا وابنه.', en: 'The names are in opposite order: they may be a father and his son.' } },
  { id: 'swapped-id', when: 'swapped', max: 'unsure', why: { ar: 'ترتيب الاسمين معكوس.', en: 'The names are in opposite order.' } },
  { id: 'uncle-and-nephew', when: 'missing-father', max: 'likely', unless: 'two-identifiers', why: { ar: 'اسم الأب غائب من أحد السجلين: العم وابن أخيه يظهران هكذا أيضًا.', en: 'The father’s name is absent from one record: an uncle and a nephew look the same.' } },
  { id: 'single-name', when: 'given-only', max: 'likely', unless: 'two-identifiers', why: { ar: 'أحد السجلين فيه اسم واحد فقط.', en: 'One of the records holds a single name.' } },
  { id: 'grandfather-or-family', when: 'incomparable-tail', max: 'likely', unless: 'national-id', why: { ar: 'أحدهما يذكر الجد والآخر يذكر العائلة، فلا يُقارنان.', en: 'One gives a grandfather and the other a family name, which cannot be compared.' } },
  { id: 'first-name-only', when: 'first-only', max: 'unsure', unless: 'two-identifiers', why: { ar: 'المتفق هو الاسم الأول وحده.', en: 'Only the given name agrees.' } },
  { id: 'ambiguous-spelling', when: 'ambiguous-spelling', max: 'likely', unless: 'two-identifiers', why: { ar: 'الكتابة اللاتينية تحتمل اسمًا آخر معروفًا أو اسمًا لا نعرفه.', en: 'The Latin spelling can also stand for another name.' } },
  { id: 'article-first-name', when: 'article-first', max: 'likely', unless: 'two-identifiers', why: { ar: '«السيد» و«سيد» اسمان مستعملان، وقد يكونان أخوين.', en: '«السيد» and «سيد» are both given names in use, and may be two brothers.' } },
  { id: 'shortened', when: 'shortened', max: 'likely', unless: 'two-identifiers', why: { ar: '«علاء» قد يكون اختصار «علاء الدين» وقد يكون اسمًا آخر.', en: '«علاء» may be short for «علاء الدين», or another name.' } },
  { id: 'near-first-name', when: 'close-first', max: 'unsure', unless: 'two-identifiers', why: { ar: 'الاسم الأول يختلف بحرف: قد يكون خطأ كتابة وقد يكون اسمًا آخر.', en: 'The given names are one letter apart: a typing mistake, or another name.' } },
  { id: 'near-first-name-two', when: 'close-first', max: 'likely', unless: 'national-id', why: { ar: 'الاسم الأول يختلف بحرف.', en: 'The given names are one letter apart.' } },
  { id: 'near-name', when: 'close-part', max: 'likely', unless: 'national-id', why: { ar: 'اسم في السجلين يختلف بحرف واحد.', en: 'A later name differs by one letter.' } },
  { id: 'initial', when: 'initial', max: 'likely', unless: 'national-id', why: { ar: 'أحد الأسماء مكتوب بحرف واحد.', en: 'One of the names is only an initial.' } },
  { id: 'nickname', when: 'nickname', max: 'unsure', why: { ar: 'أحد الاسمين اسم تدليل يُنادى به أكثر من شخص، فلا يثبت الاسم.', en: 'One of the names is a pet name that several people can go by, so it does not prove the given name.' } },
  { id: 'yaa-or-alef', when: 'yaa-or-alef', max: 'unsure', unless: 'two-identifiers', why: { ar: 'بالألف المقصورة اسم امرأة وبالياء اسم رجل («يسرى» و«يسري»)، وكثيرون يكتبون أحدهما مكان الآخر.', en: 'With «ى» it is a woman’s name and with «ي» a man’s («يسرى», «يسري»), and many people write one for the other.' } },
  { id: 'yaa-or-alef-two', when: 'yaa-or-alef', max: 'likely', unless: 'national-id', why: { ar: 'الفرق بين «ى» و«ي» قد يفرّق هنا بين امرأة ورجل.', en: 'Here «ى» and «ي» can tell a woman from a man.' } },
  { id: 'title-or-name', when: 'title-as-name', max: 'likely', unless: 'two-identifiers', why: { ar: 'كلمة مثل «السيد» قد تكون لقبًا وقد تكون اسمًا.', en: 'A word such as «السيد» may be a title or a name.' } },
  { id: 'kunya', when: 'kunya', max: 'likely', unless: 'national-id', why: { ar: 'أحد السجلين يبدأ بكنية («أم سعود») لا يذكرها الآخر.', en: 'One record opens with a kunya («أم سعود») that the other leaves out.' } },
  { id: 'relative', when: 'relative', max: 'different', unless: 'national-id', why: { ar: 'أحد السجلين لقريب من يذكره الآخر («بنت»، «حرم»، «والدة»)، لا له.', en: 'One record is a relative of the person the other names («بنت», «حرم», «والدة»).' } },
  { id: 'relative-id', when: 'relative', max: 'unsure', why: { ar: 'رقم الهوية واحد، وأحد السجلين لقريب من يذكره الآخر.', en: 'One identity number, and one record is a relative of the person the other names.' } },
  { id: 'business', when: 'business', max: 'unsure', why: { ar: 'أحد السجلين لشركة أو محل والآخر لشخص: قد يكون صاحبه.', en: 'One record is a business and the other a person, who may be its owner.' } },
  { id: 'gender', when: 'gender-conflict', max: 'unsure', why: { ar: 'اللقب أو «بن/بنت» يدل على رجل في سجل وامرأة في الآخر.', en: 'A title or «بن/بنت» says a man in one record and a woman in the other.' } },
  { id: 'still-typing', when: 'typing', max: 'likely', why: { ar: 'الاسم لم يكتمل بعد.', en: 'The name is still being typed.' } },
]

/** Mailboxes that belong to a role, not a person. */
export const ROLE_MAILBOXES: readonly string[] = ['info', 'admin', 'sales', 'contact', 'support', 'office', 'hr', 'accounts', 'billing', 'noreply', 'no-reply', 'customer', 'customers', 'mail', 'email', 'test', 'na', 'none', 'reception', 'service']

/** Words of an address that do not tell one place from another. After folding. */
export const ADDRESS_NOISE: readonly string[] = ['شارع', 'ش', 'st', 'street', 'رقم', 'no', 'عماره', 'عقار', 'مبني', 'building', 'bldg', 'شقه', 'apt', 'flat', 'الدور', 'floor', 'مدينه', 'city', 'محافظه', 'حي', 'منطقه']
