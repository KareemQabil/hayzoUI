/* eslint-disable */
/**
 * GENERATED FILE — do not edit by hand. Currency table and CLDR Arabic currency formats for @hayzo/arabic/money.
 *
 * Generator: knowledge/compile/currencies.mjs
 * Corpus:    hayzo-kb @ b833d48
 * Sources (corpus path, sha256 prefix of the file read):
 *   data/currencies/AED.json  a92d3e6dca138d41
 *   data/currencies/BHD.json  cdcf1f35cfc23a33
 *   data/currencies/DJF.json  322785358351967d
 *   data/currencies/DZD.json  fb7c4bf56f0f942b
 *   data/currencies/EGP.json  5bff8cab3803d98f
 *   data/currencies/EUR.json  f4b686d7c09b4146
 *   data/currencies/GBP.json  c38d1c917d2bbdb0
 *   data/currencies/ILS.json  a47b12a68edcf1a9
 *   data/currencies/IQD.json  c066b0f300876f0e
 *   data/currencies/JOD.json  c754a0df6e376013
 *   data/currencies/KMF.json  97348b9c3924101b
 *   data/currencies/KWD.json  2ba44f973b79e276
 *   data/currencies/LBP.json  0c69eb6ed73248c0
 *   data/currencies/LYD.json  e8f4169b7d4afab4
 *   data/currencies/MAD.json  5e01b16fcb3d5048
 *   data/currencies/MRU.json  b93f27996bb4984d
 *   data/currencies/OMR.json  437931bab898001f
 *   data/currencies/QAR.json  11aafa159d18e6a5
 *   data/currencies/SAR.json  3a396285ffed82df
 *   data/currencies/SDG.json  244142f96eb62443
 *   data/currencies/SOS.json  3906a83235e30ae2
 *   data/currencies/SYP.json  af9d9ba331674d39
 *   data/currencies/TND.json  3f8e96d797860451
 *   data/currencies/USD.json  c790159e65b3be3b
 *   data/currencies/YER.json  87193a32314e3243
 *   data/language/ar/number-patterns.json  b5b436d572d814a5
 *   data/language/ar/numbering-systems.json  ce87c8e494f74e28
 *
 * Confidence, as the corpus states it:
 *   - `confidence` on a record is the file-level value, i.e. the lowest of its parts. 23 of 25 records are
 *     "needs-review"; verified: DJF, KMF.
 *   - Everything in a record except `subunit` is a mechanical extract of CLDR 49.0.0 and ISO 4217 that the corpus
 *     marks verified. `subunit.confidence` covers the subunit name and ratio (two Wikipedia lists, CC-BY-SA-4.0),
 *     `subunit.countFormsConfidence` the Arabic count forms of the subunit, which were written by hand from grammar
 *     and come from no source. Both are "needs-review" wherever a subunit exists.
 *   - `countForms.ar` is null unless CLDR states all six plural categories for the currency.
 *   - The number formats are from two corpus files marked verified (CLDR 49.0.0 extracts).
 * Nothing here is legal, tax or compliance advice.
 */

export type CurrencyConfidence = 'verified' | 'needs-review'

export type KnownCurrencyCode = 'AED' | 'BHD' | 'DJF' | 'DZD' | 'EGP' | 'EUR' | 'GBP' | 'ILS' | 'IQD' | 'JOD' | 'KMF' | 'KWD' | 'LBP' | 'LYD' | 'MAD' | 'MRU' | 'OMR' | 'QAR' | 'SAR' | 'SDG' | 'SOS' | 'SYP' | 'TND' | 'USD' | 'YER'

export interface ArabicCountForms {
  zero: string
  one: string
  two: string
  few: string
  many: string
  other: string
}

export interface CurrencySubunit {
  name: { ar: string; en: string }
  /** How many of this subunit make one unit, as the corpus records it. */
  perUnit: number
  /** True when one subunit is exactly one ISO 4217 minor unit (perUnit === 10 ** minorDigits). */
  isMinorUnit: boolean
  /** Arabic forms by count: 1, 2, 3–10, 11–99, and after hundreds/thousands. Hand-written in the corpus. */
  countFormsAr: Omit<ArabicCountForms, 'zero'>
  confidence: CurrencyConfidence
  countFormsConfidence: CurrencyConfidence
}

export interface CurrencyRecord {
  code: KnownCurrencyCode
  /** ISO 4217 numeric code. */
  numeric: string
  /** ISO 4217 minor unit digits: the scale of stored minor units. */
  minorDigits: 0 | 2 | 3
  /** Fraction digits CLDR (and Intl.NumberFormat) displays. Differs from ISO for some currencies. */
  cldrDigits: number
  /** CLDR display names. The Arabic name is indefinite («جنيه مصري»). */
  name: { ar: string; en: string }
  /** CLDR count forms of the name. `ar` is null unless CLDR states all six categories. */
  countForms: { ar: ArabicCountForms | null; en: { one: string; other: string } }
  /** CLDR standard symbols, exactly as CLDR writes them (an Arabic abbreviation may end in U+200F). */
  symbol: { ar: string; en: string }
  narrowSymbol: { ar: string; en: string } | null
  /** CLDR alt="variant" symbol: the dedicated currency sign where one exists (for example U+20C1 for SAR). */
  variantSymbol: string | null
  subunit: CurrencySubunit | null
  /** ISO 3166 regions that use the currency, from CLDR. */
  regions: readonly string[]
  confidence: CurrencyConfidence
}

export interface CldrSignedPattern {
  positive: string
  /** null when CLDR states no negative sub-pattern: the minus sign is then put in front of the positive one. */
  negative: string | null
}

export interface CldrMoneyFormat {
  decimal: string
  group: string
  plusSign: string
  minusSign: string
  standard: CldrSignedPattern
  /** The pattern to use when the currency text next to the number is a letter. */
  standardAlpha: CldrSignedPattern
  /** The pattern for an amount shown without any currency text. */
  standardNoCurrency: CldrSignedPattern
  accounting: CldrSignedPattern
  accountingAlpha: CldrSignedPattern
  accountingNoCurrency: CldrSignedPattern
  /** Pattern for an amount followed by the currency name: {0} is the number, {1} the name. */
  unitPattern: string
}

export const CURRENCY_CORPUS_COMMIT = 'b833d48'

export const CURRENCY_CODES: readonly KnownCurrencyCode[] = ['AED', 'BHD', 'DJF', 'DZD', 'EGP', 'EUR', 'GBP', 'ILS', 'IQD', 'JOD', 'KMF', 'KWD', 'LBP', 'LYD', 'MAD', 'MRU', 'OMR', 'QAR', 'SAR', 'SDG', 'SOS', 'SYP', 'TND', 'USD', 'YER']

export const CURRENCY_TABLE: Readonly<Record<KnownCurrencyCode, CurrencyRecord>> = {
  AED: {
    code: 'AED', numeric: '784', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'درهم إماراتي', en: 'United Arab Emirates Dirham' },
    countForms: { ar: null, en: { one: 'UAE dirham', other: 'UAE dirhams' } },
    symbol: { ar: 'د.إ.\u200f', en: 'AED' }, narrowSymbol: null, variantSymbol: '\u20c3',
    subunit: { name: { ar: 'فلس', en: 'fils' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'فلس', two: 'فلسان', few: 'فلوس', many: 'فلسًا', other: 'فلس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['AE'],
    confidence: 'needs-review',
  },
  BHD: {
    code: 'BHD', numeric: '048', minorDigits: 3, cldrDigits: 3,
    name: { ar: 'دينار بحريني', en: 'Bahraini Dinar' },
    countForms: { ar: null, en: { one: 'Bahraini dinar', other: 'Bahraini dinars' } },
    symbol: { ar: 'د.ب.\u200f', en: 'BHD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'فلس', en: 'fils' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'فلس', two: 'فلسان', few: 'فلوس', many: 'فلسًا', other: 'فلس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['BH'],
    confidence: 'needs-review',
  },
  DJF: {
    code: 'DJF', numeric: '262', minorDigits: 0, cldrDigits: 0,
    name: { ar: 'فرنك جيبوتي', en: 'Djiboutian Franc' },
    countForms: { ar: null, en: { one: 'Djiboutian franc', other: 'Djiboutian francs' } },
    symbol: { ar: 'DJF', en: 'DJF' }, narrowSymbol: null, variantSymbol: null,
    subunit: null,
    regions: ['DJ'],
    confidence: 'verified',
  },
  DZD: {
    code: 'DZD', numeric: '012', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'دينار جزائري', en: 'Algerian Dinar' },
    countForms: { ar: { zero: 'دينار جزائري', one: 'دينار جزائري', two: 'ديناران جزائريان', few: 'دينارات جزائرية', many: 'دينارًا جزائريًا', other: 'دينار جزائري' }, en: { one: 'Algerian dinar', other: 'Algerian dinars' } },
    symbol: { ar: 'د.ج.\u200f', en: 'DZD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'سنتيم', en: 'centime' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'سنتيم', two: 'سنتيمان', few: 'سنتيمات', many: 'سنتيمًا', other: 'سنتيم' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['DZ'],
    confidence: 'needs-review',
  },
  EGP: {
    code: 'EGP', numeric: '818', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'جنيه مصري', en: 'Egyptian Pound' },
    countForms: { ar: { zero: 'جنيه مصري', one: 'جنيه مصري', two: 'جنيهان مصريان', few: 'جنيهات مصرية', many: 'جنيهًا مصريًا', other: 'جنيه مصري' }, en: { one: 'Egyptian pound', other: 'Egyptian pounds' } },
    symbol: { ar: 'ج.م.\u200f', en: 'EGP' }, narrowSymbol: { ar: 'E\u00a3', en: 'E\u00a3' }, variantSymbol: null,
    subunit: { name: { ar: 'قرش', en: 'piastre' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'قرش', two: 'قرشان', few: 'قروش', many: 'قرشًا', other: 'قرش' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['EG'],
    confidence: 'needs-review',
  },
  EUR: {
    code: 'EUR', numeric: '978', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'يورو', en: 'Euro' },
    countForms: { ar: null, en: { one: 'euro', other: 'euros' } },
    symbol: { ar: '\u20ac', en: '\u20ac' }, narrowSymbol: { ar: '\u20ac', en: '\u20ac' }, variantSymbol: null,
    subunit: { name: { ar: 'سنت', en: 'cent' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'سنت', two: 'سنتان', few: 'سنتات', many: 'سنتًا', other: 'سنت' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['AD', 'AT', 'AX', 'BE', 'BG', 'BL', 'CY', 'DE', 'EA', 'EE', 'ES', 'EU', 'FI', 'FR', 'GF', 'GP', 'GR', 'HR', 'IC', 'IE', 'IT', 'LT', 'LU', 'LV', 'MC', 'ME', 'MF', 'MQ', 'MT', 'NL', 'PM', 'PT', 'RE', 'SI', 'SK', 'SM', 'TF', 'VA', 'XK', 'YT'],
    confidence: 'needs-review',
  },
  GBP: {
    code: 'GBP', numeric: '826', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'جنيه إسترليني', en: 'British Pound' },
    countForms: { ar: null, en: { one: 'British pound', other: 'British pounds' } },
    symbol: { ar: 'UK\u00a3', en: '\u00a3' }, narrowSymbol: { ar: 'UK\u00a3', en: '\u00a3' }, variantSymbol: null,
    subunit: { name: { ar: 'بنس', en: 'penny' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'بنس', two: 'بنسان', few: 'بنسات', many: 'بنسًا', other: 'بنس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['GB', 'GG', 'GS', 'IM', 'JE', 'TA'],
    confidence: 'needs-review',
  },
  ILS: {
    code: 'ILS', numeric: '376', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'شيكل إسرائيلي جديد', en: 'Israeli New Shekel' },
    countForms: { ar: null, en: { one: 'Israeli new shekel', other: 'Israeli new shekels' } },
    symbol: { ar: '\u20aa', en: '\u20aa' }, narrowSymbol: { ar: '\u20aa', en: '\u20aa' }, variantSymbol: null,
    subunit: { name: { ar: 'أغورة', en: 'agora' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'أغورة', two: 'أغورتان', few: 'أغورات', many: 'أغورة', other: 'أغورة' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['IL', 'PS'],
    confidence: 'needs-review',
  },
  IQD: {
    code: 'IQD', numeric: '368', minorDigits: 3, cldrDigits: 0,
    name: { ar: 'دينار عراقي', en: 'Iraqi Dinar' },
    countForms: { ar: null, en: { one: 'Iraqi dinar', other: 'Iraqi dinars' } },
    symbol: { ar: 'د.ع.\u200f', en: 'IQD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'فلس', en: 'fils' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'فلس', two: 'فلسان', few: 'فلوس', many: 'فلسًا', other: 'فلس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['IQ'],
    confidence: 'needs-review',
  },
  JOD: {
    code: 'JOD', numeric: '400', minorDigits: 3, cldrDigits: 3,
    name: { ar: 'دينار أردني', en: 'Jordanian Dinar' },
    countForms: { ar: null, en: { one: 'Jordanian dinar', other: 'Jordanian dinars' } },
    symbol: { ar: 'د.أ.\u200f', en: 'JOD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'فلس', en: 'fils' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'فلس', two: 'فلسان', few: 'فلوس', many: 'فلسًا', other: 'فلس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['JO', 'PS'],
    confidence: 'needs-review',
  },
  KMF: {
    code: 'KMF', numeric: '174', minorDigits: 0, cldrDigits: 0,
    name: { ar: 'فرنك جزر القمر', en: 'Comorian Franc' },
    countForms: { ar: null, en: { one: 'Comorian franc', other: 'Comorian francs' } },
    symbol: { ar: 'KMF', en: 'KMF' }, narrowSymbol: { ar: 'CF', en: 'CF' }, variantSymbol: null,
    subunit: null,
    regions: ['KM'],
    confidence: 'verified',
  },
  KWD: {
    code: 'KWD', numeric: '414', minorDigits: 3, cldrDigits: 3,
    name: { ar: 'دينار كويتي', en: 'Kuwaiti Dinar' },
    countForms: { ar: null, en: { one: 'Kuwaiti dinar', other: 'Kuwaiti dinars' } },
    symbol: { ar: 'د.ك.\u200f', en: 'KWD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'فلس', en: 'fils' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'فلس', two: 'فلسان', few: 'فلوس', many: 'فلسًا', other: 'فلس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['KW'],
    confidence: 'needs-review',
  },
  LBP: {
    code: 'LBP', numeric: '422', minorDigits: 2, cldrDigits: 0,
    name: { ar: 'ليرة لبنانية', en: 'Lebanese Pound' },
    countForms: { ar: { zero: 'ليرة لبنانية', one: 'ليرة لبنانية', two: 'ليرة لبنانية', few: 'ليرات لبنانية', many: 'ليرة لبنانية', other: 'ليرة لبنانية' }, en: { one: 'Lebanese pound', other: 'Lebanese pounds' } },
    symbol: { ar: 'ل.ل.\u200f', en: 'LBP' }, narrowSymbol: { ar: 'L\u00a3', en: 'L\u00a3' }, variantSymbol: null,
    subunit: { name: { ar: 'قرش', en: 'piastre' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'قرش', two: 'قرشان', few: 'قروش', many: 'قرشًا', other: 'قرش' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['LB'],
    confidence: 'needs-review',
  },
  LYD: {
    code: 'LYD', numeric: '434', minorDigits: 3, cldrDigits: 3,
    name: { ar: 'دينار ليبي', en: 'Libyan Dinar' },
    countForms: { ar: { zero: 'دينار ليبي', one: 'دينار ليبي', two: 'ديناران ليبيان', few: 'دينارات ليبية', many: 'دينارًا ليبيًا', other: 'دينار ليبي' }, en: { one: 'Libyan dinar', other: 'Libyan dinars' } },
    symbol: { ar: 'د.ل.\u200f', en: 'LYD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'درهم', en: 'dirham' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'درهم', two: 'درهمان', few: 'دراهم', many: 'درهمًا', other: 'درهم' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['LY'],
    confidence: 'needs-review',
  },
  MAD: {
    code: 'MAD', numeric: '504', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'درهم مغربي', en: 'Moroccan Dirham' },
    countForms: { ar: { zero: 'درهم مغربي', one: 'درهم مغربي', two: 'درهمان مغربيان', few: 'دراهم مغربية', many: 'درهمًا مغربيًا', other: 'درهم مغربي' }, en: { one: 'Moroccan dirham', other: 'Moroccan dirhams' } },
    symbol: { ar: 'د.م.\u200f', en: 'MAD' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'سنتيم', en: 'centime' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'سنتيم', two: 'سنتيمان', few: 'سنتيمات', many: 'سنتيمًا', other: 'سنتيم' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['EH', 'MA'],
    confidence: 'needs-review',
  },
  MRU: {
    code: 'MRU', numeric: '929', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'أوقية موريتانية', en: 'Mauritanian Ouguiya' },
    countForms: { ar: null, en: { one: 'Mauritanian ouguiya', other: 'Mauritanian ouguiyas' } },
    symbol: { ar: 'أ.م.', en: 'MRU' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'خُمس', en: 'khoums' }, perUnit: 5, isMinorUnit: false, countFormsAr: { one: 'خُمس', two: 'خُمسان', few: 'أخماس', many: 'خُمسًا', other: 'خُمس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['MR'],
    confidence: 'needs-review',
  },
  OMR: {
    code: 'OMR', numeric: '512', minorDigits: 3, cldrDigits: 3,
    name: { ar: 'ريال عماني', en: 'Omani Rial' },
    countForms: { ar: null, en: { one: 'Omani rial', other: 'Omani rials' } },
    symbol: { ar: 'ر.ع.\u200f', en: 'OMR' }, narrowSymbol: null, variantSymbol: '\u20c4',
    subunit: { name: { ar: 'بيسة', en: 'baisa' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'بيسة', two: 'بيستان', few: 'بيسات', many: 'بيسة', other: 'بيسة' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['OM'],
    confidence: 'needs-review',
  },
  QAR: {
    code: 'QAR', numeric: '634', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'ريال قطري', en: 'Qatari Riyal' },
    countForms: { ar: null, en: { one: 'Qatari riyal', other: 'Qatari riyals' } },
    symbol: { ar: 'ر.ق.\u200f', en: 'QAR' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'درهم', en: 'dirham' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'درهم', two: 'درهمان', few: 'دراهم', many: 'درهمًا', other: 'درهم' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['QA'],
    confidence: 'needs-review',
  },
  SAR: {
    code: 'SAR', numeric: '682', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'ريال سعودي', en: 'Saudi Riyal' },
    countForms: { ar: null, en: { one: 'Saudi riyal', other: 'Saudi riyals' } },
    symbol: { ar: 'ر.س.\u200f', en: 'SAR' }, narrowSymbol: null, variantSymbol: '\u20c1',
    subunit: { name: { ar: 'هللة', en: 'halala' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'هللة', two: 'هللتان', few: 'هللات', many: 'هللة', other: 'هللة' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['SA'],
    confidence: 'needs-review',
  },
  SDG: {
    code: 'SDG', numeric: '938', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'جنيه سوداني', en: 'Sudanese Pound' },
    countForms: { ar: { zero: 'جنيه سوداني', one: 'جنيه سوداني', two: 'جنيه سوداني', few: 'جنيهات سودانية', many: 'جنيهًا سودانيًا', other: 'جنيه سوداني' }, en: { one: 'Sudanese pound', other: 'Sudanese pounds' } },
    symbol: { ar: 'ج.س.', en: 'SDG' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'قرش', en: 'piastre' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'قرش', two: 'قرشان', few: 'قروش', many: 'قرشًا', other: 'قرش' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['SD'],
    confidence: 'needs-review',
  },
  SOS: {
    code: 'SOS', numeric: '706', minorDigits: 2, cldrDigits: 0,
    name: { ar: 'شلن صومالي', en: 'Somali Shilling' },
    countForms: { ar: null, en: { one: 'Somali shilling', other: 'Somali shillings' } },
    symbol: { ar: 'SOS', en: 'SOS' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'سنت', en: 'cent' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'سنت', two: 'سنتان', few: 'سنتات', many: 'سنتًا', other: 'سنت' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['SO'],
    confidence: 'needs-review',
  },
  SYP: {
    code: 'SYP', numeric: '760', minorDigits: 2, cldrDigits: 0,
    name: { ar: 'ليرة سورية', en: 'Syrian Pound' },
    countForms: { ar: null, en: { one: 'Syrian pound', other: 'Syrian pounds' } },
    symbol: { ar: 'ل.س.\u200f', en: 'SYP' }, narrowSymbol: { ar: '\u00a3', en: '\u00a3' }, variantSymbol: null,
    subunit: { name: { ar: 'قرش', en: 'piastre' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'قرش', two: 'قرشان', few: 'قروش', many: 'قرشًا', other: 'قرش' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['SY'],
    confidence: 'needs-review',
  },
  TND: {
    code: 'TND', numeric: '788', minorDigits: 3, cldrDigits: 3,
    name: { ar: 'دينار تونسي', en: 'Tunisian Dinar' },
    countForms: { ar: { zero: 'دينار تونسي', one: 'دينار تونسي', two: 'ديناران تونسيان', few: 'دينارات تونسية', many: 'دينارًا تونسيًا', other: 'دينار تونسي' }, en: { one: 'Tunisian dinar', other: 'Tunisian dinars' } },
    symbol: { ar: 'د.ت.\u200f', en: 'TND' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'مليم', en: 'millime' }, perUnit: 1000, isMinorUnit: true, countFormsAr: { one: 'مليم', two: 'مليمان', few: 'مليمات', many: 'مليمًا', other: 'مليم' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['TN'],
    confidence: 'needs-review',
  },
  USD: {
    code: 'USD', numeric: '840', minorDigits: 2, cldrDigits: 2,
    name: { ar: 'دولار أمريكي', en: 'US Dollar' },
    countForms: { ar: null, en: { one: 'US dollar', other: 'US dollars' } },
    symbol: { ar: 'US$', en: '$' }, narrowSymbol: { ar: 'US$', en: '$' }, variantSymbol: null,
    subunit: { name: { ar: 'سنت', en: 'cent' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'سنت', two: 'سنتان', few: 'سنتات', many: 'سنتًا', other: 'سنت' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['AS', 'BQ', 'DG', 'EC', 'FM', 'GU', 'HT', 'IO', 'MH', 'MP', 'PA', 'PR', 'PW', 'SV', 'TC', 'TL', 'UM', 'US', 'VG', 'VI', 'ZW'],
    confidence: 'needs-review',
  },
  YER: {
    code: 'YER', numeric: '886', minorDigits: 2, cldrDigits: 0,
    name: { ar: 'ريال يمني', en: 'Yemeni Rial' },
    countForms: { ar: null, en: { one: 'Yemeni rial', other: 'Yemeni rials' } },
    symbol: { ar: 'ر.ي.\u200f', en: 'YER' }, narrowSymbol: null, variantSymbol: null,
    subunit: { name: { ar: 'فلس', en: 'fils' }, perUnit: 100, isMinorUnit: true, countFormsAr: { one: 'فلس', two: 'فلسان', few: 'فلوس', many: 'فلسًا', other: 'فلس' }, confidence: 'needs-review', countFormsConfidence: 'needs-review' },
    regions: ['YE'],
    confidence: 'needs-review',
  },
}

/** CLDR 49.0.0 currency formats for the two supported Arabic locales, per numbering system. */
export const CLDR_AR_MONEY_FORMAT: Readonly<Record<'ar-EG' | 'ar-SA', Readonly<Record<'arab' | 'latn', CldrMoneyFormat>>>> = {
  'ar-EG': {
    arab: {
      decimal: '\u066b', group: '\u066c', plusSign: '\u061c+', minusSign: '\u061c-',
      standard: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      standardAlpha: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      standardNoCurrency: { positive: '#,##0.00', negative: null },
      accounting: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      accountingAlpha: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      accountingNoCurrency: { positive: '#,##0.00', negative: null },
      unitPattern: '{0} {1}',
    },
    latn: {
      decimal: '.', group: ',', plusSign: '\u200e+', minusSign: '\u200e-',
      standard: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: '\u200f-#,##0.00\u00a0\u00a4' },
      standardAlpha: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: '\u200f-#,##0.00\u00a0\u00a4' },
      standardNoCurrency: { positive: '\u200f#,##0.00', negative: '\u200f-#,##0.00' },
      accounting: { positive: '\u061c#,##0.00\u00a4', negative: '(\u061c#,##0.00\u00a4)' },
      accountingAlpha: { positive: '\u061c#,##0.00\u00a0\u00a4', negative: '(\u061c#,##0.00\u00a0\u00a4)' },
      accountingNoCurrency: { positive: '\u061c#,##0.00', negative: '(\u061c#,##0.00)' },
      unitPattern: '{0} {1}',
    },
  },
  'ar-SA': {
    arab: {
      decimal: '\u066b', group: '\u066c', plusSign: '\u061c+', minusSign: '\u061c-',
      standard: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      standardAlpha: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      standardNoCurrency: { positive: '#,##0.00', negative: null },
      accounting: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      accountingAlpha: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: null },
      accountingNoCurrency: { positive: '#,##0.00', negative: null },
      unitPattern: '{0} {1}',
    },
    latn: {
      decimal: '.', group: ',', plusSign: '\u200e+', minusSign: '\u200e-',
      standard: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: '\u200f-#,##0.00\u00a0\u00a4' },
      standardAlpha: { positive: '\u200f#,##0.00\u00a0\u00a4', negative: '\u200f-#,##0.00\u00a0\u00a4' },
      standardNoCurrency: { positive: '\u200f#,##0.00', negative: '\u200f-#,##0.00' },
      accounting: { positive: '\u061c#,##0.00\u00a4', negative: '(\u061c#,##0.00\u00a4)' },
      accountingAlpha: { positive: '\u061c#,##0.00\u00a0\u00a4', negative: '(\u061c#,##0.00\u00a0\u00a4)' },
      accountingNoCurrency: { positive: '\u061c#,##0.00', negative: '(\u061c#,##0.00)' },
      unitPattern: '{0} {1}',
    },
  },
}
