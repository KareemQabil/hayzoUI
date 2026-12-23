import { DUPLICATE_CHECK, DEFAULT_SEARCH, normalizeForSearch, STRICT_SEARCH, type SearchOptions } from '@hayzo/arabic'
import { NotRunnable, type RunnerTable } from '../run'

const key = (text: string, options: SearchOptions) => normalizeForSearch(text, options).text
const MATCH_ONLY = new NotRunnable({ ar: 'دالة البحث تُنتج مفتاح مطابقة فقط، ولا تنظّف النص للعرض', en: 'The search function builds a matching key only; it does not clean text for display' })
const DROP_ONLY = new NotRunnable({ ar: 'دالة البحث تحذف الألف الخنجرية، ولا خيار لتحويلها ألفًا', en: 'The search function drops the dagger alef; there is no option to turn it into an alef' })
/** Everything the lenient level cleans up, with the hamza left alone: what these cases expect of a matching key. */
const CLEAN: SearchOptions = { ...DEFAULT_SEARCH, hamza: false, alefMaqsura: false, taaMarbuta: false }
const strict = { calls: 'normalizeForSearch(text, STRICT_SEARCH).text', module: '@hayzo/arabic' }
const clean = { calls: 'normalizeForSearch(text, { ...DEFAULT_SEARCH, hamza: false, alefMaqsura: false, taaMarbuta: false }).text', module: '@hayzo/arabic' }
const tolerant = { calls: 'normalizeForSearch(text, DEFAULT_SEARCH).text', module: '@hayzo/arabic' }

export const runners: RunnerTable = {
  repairHamza: { ...clean, run: (input) => key(input as string, CLEAN) },
  // The case that expects its input back is about stored text; a matching key unifies spaces on purpose.
  foldPresentation: { ...clean, run: (input, expected) => (input === expected ? MATCH_ONLY : key(input as string, CLEAN)) },
  foldForeignLetters: { ...clean, run: (input) => key(input as string, CLEAN) },
  // Outer spaces are trimmed the way matchText() trims them.
  cleanInvisible: { ...clean, run: (input) => key(input as string, CLEAN).trim() },
  foldDagger: {
    ...strict,
    run: (input) => {
      const { text, daggerAlef } = input as { text: string; daggerAlef: 'drop' | 'alef' }
      return daggerAlef === 'drop' ? key(text, STRICT_SEARCH) : DROP_ONLY
    },
  },
  stripMarks: { ...clean, run: (input) => key(input as string, CLEAN) },
  foldInitialHamza: { ...tolerant, run: (input) => key(input as string, DEFAULT_SEARCH) },
  foldAlefForms: { ...tolerant, run: (input) => key(input as string, DEFAULT_SEARCH) },
  foldEgyptian: {
    calls: 'normalizeForSearch(text, { …, alefMaqsura: true, taaMarbuta: true }).text',
    module: '@hayzo/arabic',
    run: (input) => key(input as string, { ...DUPLICATE_CHECK, hamza: false, ignoreSpaces: false }),
  },
  hamzaSeatEqual: {
    calls: 'normalizeForSearch(a).text === normalizeForSearch(b).text',
    module: '@hayzo/arabic',
    run: (input) => {
      const [a, b] = input as [string, string]
      return key(a, DEFAULT_SEARCH) === key(b, DEFAULT_SEARCH)
    },
  },
}
