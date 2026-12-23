/**
 * Test fixtures, not runtime data. Copied without change of meaning from the research corpus, commit b833d48:
 *   data/fixtures/search-pairs.json — method: authored, confidence: needs-review (40 pairs; the verdicts are computed
 *   from a re-implementation of arabic.search.v1, the choice of pairs is the researcher's).
 *   data/fixtures/search-harvested.json — method: extracted, confidence: verified (7 cases copied from the owner's prototype).
 * Format, control and non-ASCII space characters are written as \u escapes so that they stay visible in review.
 * Extracted once with a throw-away script (not in the repository). Do not edit by hand.
 */
export const SEARCH_PAIRS_CONFIDENCE = 'needs-review' as const
export const SEARCH_HARVESTED_CONFIDENCE = 'verified' as const

/** [id, query, target, strict, default, duplicateCheck, tags] */
export const SEARCH_PAIRS: readonly (readonly [string, string, string, boolean, boolean, boolean, string])[] = [
  ['SP-001', 'احمد', 'أحمد', false, true, true, 'hamza'],
  ['SP-002', 'أحمد', 'احمد', false, true, true, 'hamza'],
  ['SP-003', 'اسامه', 'أسامة', false, false, true, 'hamza,taa-marbuta'],
  ['SP-004', 'فاطمه', 'فاطمة', false, false, true, 'taa-marbuta'],
  ['SP-005', 'مصطفي', 'مصطفى', false, false, true, 'alef-maqsura'],
  ['SP-006', 'علي', 'على', false, false, true, 'alef-maqsura,false-positive-risk'],
  ['SP-007', 'محمد', 'مُحَمَّد', true, true, true, 'diacritics'],
  ['SP-008', 'مُحَمَّد', 'محمد', true, true, true, 'diacritics'],
  ['SP-009', 'عَلَم', 'عِلْم', true, true, true, 'diacritics,false-positive-risk'],
  ['SP-010', 'عبدالله', 'عبد الله', false, false, true, 'spaces'],
  ['SP-011', 'عبد الله', 'عبدالله', false, false, true, 'spaces'],
  ['SP-012', 'عبد  الله', 'عبد الله', true, true, true, 'spaces,double-space'],
  ['SP-013', 'جميـل', 'جميل', true, true, true, 'tatweel'],
  ['SP-014', 'KHALED', 'أحمد Khaled', true, true, true, 'case'],
  ['SP-015', '١٢٣', 'طلب 123', true, true, true, 'digits'],
  ['SP-016', '۰۱۰', '010 1234', true, true, true, 'digits,arabext'],
  ['SP-017', 'مومن', 'مؤمن', false, true, true, 'hamza'],
  ['SP-018', 'هاني', 'هانئ', false, true, true, 'hamza'],
  ['SP-019', 'رايد', 'رائد', false, true, true, 'hamza'],
  ['SP-020', 'سال', 'سأل', false, true, true, 'hamza,false-positive-risk'],
  ['SP-021', 'قران', 'قرآن', false, true, true, 'hamza,madda'],
  ['SP-022', 'ماء', 'ما', false, true, true, 'hamza,false-positive-risk'],
  ['SP-023', 'ال', 'آل', false, true, true, 'hamza,madda,false-positive-risk'],
  ['SP-024', 'منه', 'منة', false, false, true, 'taa-marbuta,false-positive-risk'],
  ['SP-025', 'كره', 'كرة', false, false, true, 'taa-marbuta,false-positive-risk'],
  ['SP-026', 'ايمان عبدالرحمن', 'إيمان عبد الرحمن', false, false, true, 'hamza,spaces'],
  ['SP-027', 'الاسكندريه', 'الإسكندرية', false, false, true, 'hamza,taa-marbuta'],
  ['SP-028', 'ابوبكر', 'أبو بكر', false, false, true, 'hamza,spaces'],
  ['SP-029', 'د.سامي', 'د. سامي', false, false, true, 'spaces,honorific'],
  ['SP-030', 'abdel rahman', 'Abdelrahman', false, false, true, 'spaces,case,latin'],
  ['SP-031', 'سيد', 'السيد', true, true, true, 'substring,article'],
  ['SP-032', 'السيد', 'سيد', false, false, false, 'substring,article'],
  ['SP-033', 'حمد', 'محمد أحمد حمدي', true, true, true, 'substring'],
  ['SP-034', '', 'أحمد', true, true, true, 'empty-query'],
  ['SP-035', 'Mohamed', 'Mohammed', false, false, false, 'latin,transliteration,out-of-scope'],
  ['SP-036', 'علی', 'علي', false, false, false, 'persian-yeh,v1-gap'],
  ['SP-037', 'کریم', 'كريم', false, false, false, 'persian-kaf,persian-yeh,v1-gap'],
  ['SP-038', 'ا\u0653منة', 'آمنة', false, true, true, 'unicode-normalisation,v1-gap'],
  ['SP-039', 'ﻻ', 'لا', false, false, false, 'presentation-form,v1-gap'],
  ['SP-040', 'سارا', 'سارة', false, false, false, 'variant,out-of-scope'],
]

export type HarvestedSearchCase =
  | { id: string; operation: 'matchText'; query: string; target: string; tolerance: 'default' | 'strict'; match: boolean; ranges: readonly (readonly [number, number])[] | null }
  | { id: string; operation: 'matchDigits'; queries: readonly string[]; target: string; match: readonly boolean[] }
  | { id: string; operation: 'similarNames'; name: string; records: readonly string[]; similar: readonly string[] }

export const SEARCH_HARVESTED: readonly HarvestedSearchCase[] = [
  { id: 'SR-F06', operation: 'matchDigits', queries: ['0101', '٠١٠١', '01012345678'], target: '+20 10 1234 5678', match: [true,true,true] },
  { id: 'SR-F07', operation: 'matchDigits', queries: ['01', 'احمد 010'], target: '+20 10 1234 5678', match: [false,false] },
  { id: 'SR-F01', operation: 'matchText', query: 'احمد', target: 'أحمد Khaled', tolerance: 'default', match: true, ranges: null },
  { id: 'SR-F02', operation: 'matchText', query: 'احمد', target: 'أحمد Khaled', tolerance: 'strict', match: false, ranges: null },
  { id: 'SR-F03', operation: 'matchText', query: 'khaled', target: 'أحمد Khaled', tolerance: 'default', match: true, ranges: [[5,11]] },
  { id: 'SR-F04', operation: 'matchText', query: 'محمد', target: 'مُحَمَّد السيد', tolerance: 'default', match: true, ranges: [[0,8]] },
  { id: 'SR-F05', operation: 'similarNames', name: 'ايمان عبدالرحمن', records: ['إيمان عبد الرحمن', 'إيناس عبد الرحيم'], similar: ['إيمان عبد الرحمن'] },
]
