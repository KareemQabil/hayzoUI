/**
 * Number words as people write them, after folding (./fold.ts): أ إ آ → ا, ة → ه, ى ئ → ي, ء dropped. Standard Arabic, Egyptian and Gulf forms
 * share one table because one message mixes them. Written by hand; the corpus has no colloquial number data, so the
 * colloquial spellings need a native reviewer (README, «ما يحتاج مراجعة»).
 */
import { ratio, type Ratio } from './rational'

export type NumberWord =
  | { k: 'unit' | 'ten' | 'teen' | 'tens' | 'hundred'; v: bigint }
  /** «مية» on its own: multiplies a unit before it, or stands for 100. */
  | { k: 'base-hundred' }
  | { k: 'scale'; v: bigint }
  /** «ألفين», «مليونين», «خمستلاف»: `times` of a scale in one word. `construct`: «ألفا» is 2000 before a noun but plain «ألفًا» after a number. */
  | { k: 'scale-word'; v: bigint; times: bigint; construct: boolean }
  /** «أحد» of «أحد عشر»; on its own it means «someone». */
  | { k: 'teen-head' }
  | { k: 'zero' }
  | { k: 'fraction'; r: Ratio }
  /** «تلت» and «تمن» are a fraction and also the short form of three and eight («تلت علب»). */
  | { k: 'fraction-or-unit'; r: Ratio; v: bigint }
  /** «تلات أرباع»: the plural of a fraction. */
  | { k: 'fraction-plural'; d: bigint }

const table = new Map<string, NumberWord>()
const put = (entry: NumberWord, words: string): void => {
  for (const w of words.split(' ')) if (!table.has(w)) table.set(w, entry)
}

const UNITS: Array<[bigint, string]> = [
  [1n, 'واحد واحده وحده'],
  [2n, 'اتنين اثنين اثنان اتنان اثنتين اثنتان اثنا اثني اثنتا اثنتي ثنين ثنتين تنين تنتين اتنتين'],
  [3n, 'تلاته ثلاثه تلات ثلاث'],
  [4n, 'اربعه اربع'],
  [5n, 'خمسه خمس'],
  [6n, 'سته ست'],
  [7n, 'سبعه سبع'],
  [8n, 'تمانيه ثمانيه تمنيه ثمنيه تماني ثماني تمان ثمان'],
  [9n, 'تسعه تسع'],
]
for (const [v, words] of UNITS) put({ k: 'unit', v }, words)
put({ k: 'ten', v: 10n }, 'عشره عشر')
put({ k: 'teen-head' }, 'احد احدي')

const TEENS: Array<[bigint, string]> = [
  [11n, 'حداشر احداشر حضاشر احدعش احداعش حداعش اداعش احدعشر'],
  [12n, 'اتناشر اطناشر اتناعشر اثناعش اثنعش ثنعش اثنعشر اثناعشر اثنيعشر'],
  [13n, 'تلتاشر تلاتاشر تلطاشر تلتعشر ثلطعش ثلاطعش ثلاثطعش ثلتطعش تلطعش ثلاثهعشر'],
  [14n, 'اربعتاشر اربعطاشر اربعطعش اربعتعش'],
  [15n, 'خمستاشر خمسطاشر خمسطعش خمستعش'],
  [16n, 'ستاشر سطاشر ستطعش ستعش سطعش'],
  [17n, 'سبعتاشر سبعطاشر سبعطعش سبعتعش'],
  [18n, 'تمنتاشر تمانتاشر تمنطاشر تمانطاشر ثمنطعش ثمانطعش ثمنتعش تمنطعش'],
  [19n, 'تسعتاشر تسعطاشر تسعطعش تسعتعش'],
]
for (const [v, words] of TEENS) put({ k: 'teen', v }, words)

const TENS: Array<[bigint, string]> = [
  [20n, 'عشرين عشرون'],
  [30n, 'تلاتين ثلاثين ثلاثون'],
  [40n, 'اربعين اربعون'],
  [50n, 'خمسين خمسون'],
  [60n, 'ستين ستون'],
  [70n, 'سبعين سبعون'],
  [80n, 'تمانين ثمانين ثمانون تمنين'],
  [90n, 'تسعين تسعون'],
]
for (const [v, words] of TENS) put({ k: 'tens', v }, words)

put({ k: 'base-hundred' }, 'ميه ميت مايه مايت')
put({ k: 'hundred', v: 200n }, 'ميتين ميتان مايتين مايتان ميتا ميتي مايتا مايتي')
const STEMS: Array<[bigint, string]> = [
  [300n, 'تلت تلات ثلاث ثلث'],
  [400n, 'ربع اربع'],
  [500n, 'خمس'],
  [600n, 'ست'],
  [700n, 'سبع'],
  [800n, 'تمن تمان ثمان ثمن ثماني تماني'],
  [900n, 'تسع'],
]
for (const [v, stems] of STEMS) for (const s of stems.split(' ')) put({ k: 'hundred', v }, `${s}ميه ${s}ميت ${s}مايه ${s}مايت ${s}وميه ${s}وميت`)

put({ k: 'scale', v: 1000n }, 'الف الاف تلاف')
put({ k: 'scale-word', v: 1000n, times: 2n, construct: false }, 'الفين الفان')
put({ k: 'scale-word', v: 1000n, times: 2n, construct: true }, 'الفا الفي')
put({ k: 'scale', v: 10n ** 6n }, 'مليون ملايين')
put({ k: 'scale-word', v: 10n ** 6n, times: 2n, construct: false }, 'مليونين مليونان')
put({ k: 'scale-word', v: 10n ** 6n, times: 2n, construct: true }, 'مليونا مليوني')
put({ k: 'scale', v: 10n ** 9n }, 'مليار مليارات بليون بلايين')
put({ k: 'scale-word', v: 10n ** 9n, times: 2n, construct: false }, 'مليارين ملياران بليونين')
put({ k: 'scale-word', v: 10n ** 9n, times: 2n, construct: true }, 'مليارا ملياري')
put({ k: 'scale', v: 10n ** 12n }, 'تريليون تريليونات')
for (const [times, words] of [[3n, 'تلتلاف تلتتلاف'], [4n, 'ربعتلاف اربعتلاف'], [5n, 'خمستلاف'], [6n, 'ستلاف ستتلاف'], [7n, 'سبعتلاف'], [8n, 'تمنتلاف تمانتلاف'], [9n, 'تسعتلاف'], [10n, 'عشرتلاف']] as const) {
  put({ k: 'scale-word', v: 1000n, times, construct: false }, words)
}
put({ k: 'zero' }, 'صفر')

const frac = (n: bigint, d: bigint): NumberWord => ({ k: 'fraction', r: ratio(n, d) })
put(frac(1n, 2n), 'نص نصف ½')
put(frac(1n, 4n), 'ربع ¼')
put(frac(3n, 4n), 'تلاتربع تلتربع ¾')
put(frac(1n, 3n), 'ثلث ⅓')
put(frac(2n, 3n), 'تلتين ثلثين ثلثان ⅔')
put(frac(1n, 8n), 'ثمن ⅛')
put(frac(3n, 8n), '⅜')
put(frac(5n, 8n), '⅝')
put(frac(7n, 8n), '⅞')
put(frac(1n, 6n), 'سدس')
put({ k: 'fraction-or-unit', r: ratio(1n, 3n), v: 3n }, 'تلت')
put({ k: 'fraction-or-unit', r: ratio(1n, 8n), v: 8n }, 'تمن')
put({ k: 'fraction-plural', d: 4n }, 'ارباع تربع اربوع')
put({ k: 'fraction-plural', d: 3n }, 'اثلاث اتلات')
put({ k: 'fraction-plural', d: 5n }, 'اخماس')
put({ k: 'fraction-plural', d: 6n }, 'اسداس')
put({ k: 'fraction-plural', d: 8n }, 'اثمان اتمان')
put({ k: 'fraction-plural', d: 10n }, 'اعشار')

export const NUMBER_WORDS: ReadonlyMap<string, NumberWord> = table

/** Two-word forms that read as one marker: «في حدود», «على الأقل», «أو أكثر». */
export const AFTER_PAIRS: readonly (readonly [string, string])[] = [
  ['علي', 'الاقل'],
  ['علي', 'الاكتر'],
  ['علي', 'الاكثر'],
  ['او', 'اكتر'],
  ['او', 'اكثر'],
  ['او', 'اقل'],
]

/** Two words before a quantity that make it a bound: «أكتر من ٣ كيلو» is not three kilos. */
export const BEFORE_PAIRS: readonly (readonly [string, string])[] = [
  ['في', 'حدود'],
  ['اكتر', 'من'],
  ['اكثر', 'من'],
  ['ازيد', 'من'],
  ['اقل', 'من'],
  ['اقل', 'حاجه'],
  ['علي', 'الاقل'],
  ['علي', 'الاكثر'],
]

/** Words that make what follows an estimate. */
export const APPROX_BEFORE: ReadonlySet<string> = new Set(['حوالي', 'تقريبا', 'بحدود', 'حدود', 'قرابه', 'نحو', 'زهاء', 'about', 'around', 'approx'])
/** Words after a quantity that make it an estimate or a bound. */
export const APPROX_AFTER: ReadonlySet<string> = new Set(['تقريبا', 'فاكتر', 'فاكثر'])
/** «كام كيلو», «كم حبة»: a question, or "a few". Never a number. */
export const HOW_MANY: ReadonlySet<string> = new Set(['كام', 'كم'])
export const RANGE_WORDS: ReadonlySet<string> = new Set(['ل', 'الي', 'لحد', 'لغايه', 'حتي', 'to'])
export const OR_WORDS: ReadonlySet<string> = new Set(['او', 'ولا', 'والا', 'or'])
