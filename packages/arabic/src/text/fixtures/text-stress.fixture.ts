/**
 * Test fixture, not runtime data. Copied without change of meaning from the research corpus:
 *   data/fixtures/text-stress.json — corpus commit b833d48, method: authored, confidence: needs-review.
 * Counts and NFC are platform (ICU) facts; the bidi-control list and the balance verdict are computed by the corpus tools.
 * The `asDisplayedInLtr` field needs a bidi resolver and is covered by the bidi module, not here.
 * Format, control and non-ASCII space characters are written as \u escapes so that they stay visible in review.
 * Extracted once with a throw-away script (not in the repository); when knowledge/compile emits test fixtures this
 * file should come from it. Do not edit by hand.
 */
export const TEXT_STRESS_CONFIDENCE = 'needs-review' as const

export interface StressCase {
  id: string
  text: string
  codePoints: number
  utf16Length: number
  graphemes: number
  /** [index, name] of every bidi control, or null when the case does not list them. */
  bidiControls: readonly (readonly [number, string])[] | null
  /** Only a count and the set of names are recorded for the long case. */
  bidiControlCount: number | null
  unbalanced: boolean | null
  withoutBidiControls: string | null
  tags: readonly string[]
}

const s = (id: string, text: string, counts: readonly [number, number, number], tags: string, bidi?: { controls?: readonly (readonly [number, string])[]; count?: number; unbalanced: boolean; stripped: string }): StressCase => ({
  id,
  text,
  codePoints: counts[0],
  utf16Length: counts[1],
  graphemes: counts[2],
  bidiControls: bidi?.controls ?? null,
  bidiControlCount: bidi ? (bidi.count ?? bidi.controls?.length ?? null) : null,
  unbalanced: bidi ? bidi.unbalanced : null,
  withoutBidiControls: bidi ? bidi.stripped : null,
  tags: tags.split(','),
})

export const TEXT_STRESS: readonly StressCase[] = [
  s('TS-001', 'مستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفياتمستشفيات', [96, 96, 96], 'unbreakable,arabic'),
  s('TS-002', 'https://example.com/very-long-path-segment-very-long-path-segment-very-long-path-segment-very-long-path-segment-very-long-path-segment-very-long-path-segment-end', [161, 161, 161], 'unbreakable,url'),
  s('TS-003', '12345678901234567890123456789012345678901234567890123456789012345678901234567890', [80, 80, 80], 'unbreakable,digits'),
  s('TS-004', 'ــــــــــــــــــــــــــــــــــــــــ', [40, 40, 40], 'unbreakable,kashida'),
  s('TS-005', 'Pneumonoultramicroscopicsilicovolcanoconiosisالمستشفيات', [55, 55, 55], 'unbreakable,mixed'),
  s('TS-010', 'جميـــل', [7, 7, 7], 'kashida'),
  s('TS-011', 'الرحمـٰن', [8, 8, 7], 'kashida,superscript-alef'),
  s('TS-012', 'ـة', [2, 2, 2], 'kashida,isolated-suffix'),
  s('TS-020', 'لا', [2, 2, 2], 'lam-alef'),
  s('TS-021', 'الآن', [4, 4, 4], 'lam-alef,madda'),
  s('TS-022', 'لأن', [3, 3, 3], 'lam-alef,hamza'),
  s('TS-023', 'للإسلام', [7, 7, 7], 'lam-alef,hamza'),
  s('TS-024', 'كلا', [3, 3, 3], 'lam-alef,final'),
  s('TS-025', 'لَا', [3, 3, 2], 'lam-alef,tashkeel'),
  s('TS-026', 'الله', [4, 4, 4], 'ligature,allah'),
  s('TS-027', 'ﷲ', [1, 1, 1], 'ligature,presentation-form'),
  s('TS-028', 'محمد ﷺ', [6, 6, 6], 'ligature,presentation-form'),
  s('TS-029', '﷽', [1, 1, 1], 'ligature,presentation-form,wide'),
  s('TS-030', 'ﻻ', [1, 1, 1], 'lam-alef,presentation-form'),
  s('TS-031', 'ﻣﺮﺣﺒﺎ', [5, 5, 5], 'presentation-form'),
  s('TS-040', 'می\u200cخواهم', [8, 8, 7], 'zwnj,persian'),
  s('TS-041', 'ه\u200d', [2, 2, 1], 'zwj'),
  s('TS-042', 'ب\u200d \u200dب', [5, 5, 3], 'zwj'),
  s('TS-043', 'كتاب\u200cها', [7, 7, 6], 'zwnj'),
  s('TS-044', 'عربي\u200bعربي', [9, 9, 9], 'zwsp'),
  s('TS-050', 'مُحَمَّدٌ', [9, 9, 4], 'marks'),
  s('TS-051', 'ٱلرَّحْمَٰنِ', [12, 12, 6], 'marks,quranic'),
  s('TS-052', 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', [38, 38, 22], 'marks,quranic,line-height'),
  s('TS-053', 'بَّ\u0653\u0654\u0655', [6, 6, 1], 'marks,stacked'),
  s('TS-054', 'َب', [2, 2, 2], 'marks,orphan-mark'),
  s('TS-055', 'اً', [2, 2, 1], 'marks,tanween'),
  s('TS-056', 'شكرًا جزيلًا', [12, 12, 10], 'marks,tanween'),
  s('TS-057', 'لِلَّٰهِ', [8, 8, 3], 'marks,lam-alef'),
  s('TS-060', 'مرحبا 👋', [7, 8, 7], 'emoji'),
  s('TS-061', '👋 مرحبا', [7, 8, 7], 'emoji,at-start'),
  s('TS-062', '🇪🇬 مصر', [6, 8, 5], 'emoji,flag'),
  s('TS-063', '👨\u200d👩\u200d👧 عائلة', [11, 14, 7], 'emoji,zwj-sequence'),
  s('TS-064', '👍🏽 تمام', [7, 9, 6], 'emoji,skin-tone'),
  s('TS-065', '1️⃣ أولًا', [9, 9, 6], 'emoji,keycap'),
  s('TS-066', 'أحبك ❤️ كثيرًا', [14, 14, 12], 'emoji,variation-selector'),
  s('TS-067', 'سعيد😀جدًا', [9, 10, 8], 'emoji,no-space'),
  s('TS-070', 'invoice\u202efdp.exe', [15, 15, 15], 'bidi-control,spoof,rlo', { controls: [[7, 'RLO']], unbalanced: true, stripped: 'invoicefdp.exe' }),
  s('TS-071', 'سامي\u202e', [5, 5, 5], 'bidi-control,spoof,rlo,unterminated', { controls: [[4, 'RLO']], unbalanced: true, stripped: 'سامي' }),
  s('TS-072', 'admin\u2067\u2066resu\u2069\u2069', [13, 13, 13], 'bidi-control,spoof,isolate', { controls: [[5, 'RLI'], [6, 'LRI'], [11, 'PDI'], [12, 'PDI']], unbalanced: false, stripped: 'adminresu' }),
  s('TS-073', '\u202babc', [4, 4, 4], 'bidi-control,unterminated', { controls: [[0, 'RLE']], unbalanced: true, stripped: 'abc' }),
  s('TS-074', 'abc\u202c\u2069', [5, 5, 5], 'bidi-control,unmatched-close', { controls: [[3, 'PDF'], [4, 'PDI']], unbalanced: true, stripped: 'abc' }),
  s('TS-075', '\u200f1234.50\u200e', [9, 9, 9], 'bidi-control,pasted,number', { controls: [[0, 'RLM'], [8, 'LRM']], unbalanced: false, stripped: '1234.50' }),
  s('TS-076', '\u061c١٢٣', [4, 4, 4], 'bidi-control,pasted,number', { controls: [[0, 'ALM']], unbalanced: false, stripped: '١٢٣' }),
  s('TS-077', '\u202a+20 10 1234 5678\u202c', [18, 18, 18], 'bidi-control,pasted,phone', { controls: [[0, 'LRE'], [17, 'PDF']], unbalanced: false, stripped: '+20 10 1234 5678' }),
  s('TS-078', 'user\u202dname', [9, 9, 9], 'bidi-control,spoof,lro', { controls: [[4, 'LRO']], unbalanced: true, stripped: 'username' }),
  s('TS-079', '\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067\u2067ا', [131, 131, 131], 'bidi-control,depth', { count: 130, unbalanced: true, stripped: 'ا' }),
  s('TS-080', 'ا\u0653', [2, 2, 1], 'normalisation,decomposed'),
  s('TS-081', 'ا\u0654', [2, 2, 1], 'normalisation,decomposed'),
  s('TS-082', 'ي\u0654', [2, 2, 1], 'normalisation,decomposed'),
  s('TS-083', 'ك ک', [3, 3, 3], 'look-alike'),
  s('TS-084', 'ي ی ى', [5, 5, 5], 'look-alike'),
  s('TS-085', 'ه ە ہ', [5, 5, 5], 'look-alike'),
  s('TS-086', '٤٥٦ ۴۵۶', [7, 7, 7], 'look-alike,digits'),
  s('TS-087', '\ufeffأحمد', [5, 5, 5], 'invisible,bom'),
  s('TS-088', 'عبد\u00adالله', [8, 8, 8], 'invisible,soft-hyphen'),
  s('TS-089', 'سطر أول\u2028سطر ثان', [15, 15, 15], 'invisible,line-separator'),
  s('TS-090', 'أحمد\tمحمد\nعلي', [13, 13, 13], 'whitespace,tab,newline'),
  s('TS-091', 'أ', [1, 1, 1], 'short'),
  s('TS-092', '', [0, 0, 0], 'empty'),
  s('TS-093', '،؛؟', [3, 3, 3], 'punctuation-only'),
  s('TS-094', '٪ ٫ ٬ ؉', [7, 7, 7], 'punctuation-only,number-signs'),
]
