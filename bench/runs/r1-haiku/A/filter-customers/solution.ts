export interface Customer {
  id: number
  name: string
}

// Arabic letters that are typed inconsistently. Folding them to one form
// lets "احمد" match "أحمد", "ابراهيم" match "إبراهيم", "فاطمه" match "فاطمة".
const ARABIC_FOLD: Record<string, string> = {
  'أ': 'ا',
  'إ': 'ا',
  'آ': 'ا',
  'ٱ': 'ا',
  'ى': 'ي',
  'ئ': 'ي',
  'ؤ': 'و',
  'ة': 'ه',
}
const ARABIC_FOLD_RE = /[أإآٱىئؤة]/g
// Tatweel (U+0640), harakat (U+064B–U+065F) and superscript alef (U+0670).
const DIACRITICS_RE = /[\u0640\u064B-\u065F\u0670]/g

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(DIACRITICS_RE, '')
    .replace(ARABIC_FOLD_RE, ch => ARABIC_FOLD[ch])
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function filterCustomers(customers: Customer[], query: string): Customer[] {
  const tokens = normalize(query).split(' ').filter(t => t !== '')

  // Empty search shows everyone. Return a copy so callers can't mutate the source.
  if (tokens.length === 0) return customers.slice()

  // Every typed word must appear somewhere in the name, in any order,
  // so "علي محمد" still finds "محمد علي". Original order is preserved.
  return customers.filter(customer => {
    const name = normalize(customer.name)
    return tokens.every(token => name.includes(token))
  })
}
