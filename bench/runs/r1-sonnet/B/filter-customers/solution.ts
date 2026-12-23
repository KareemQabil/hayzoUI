export interface Customer {
  id: number
  name: string
}

/**
 * Builds the form of a text that is used for comparison only.
 * The stored name is never changed.
 */
function fold(text: string): string {
  return (
    text
      // Splits أ إ آ ؤ ئ and é into letter + mark, and turns presentation
      // forms and non-breaking spaces into ordinary ones.
      .normalize('NFKD')
      .toLowerCase()
      // Vowel marks, hamza and accents, tatweel, invisible direction marks.
      .replace(/[\p{M}\p{Cf}\u0640]/gu, '')
      .replace(/ٱ/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىی]/g, 'ي')
      .replace(/ک/g, 'ك')
      // Arabic (U+0660) and Persian (U+06F0) digits to 0-9.
      .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => String(digit.charCodeAt(0) & 0xf))
      .replace(/\s+/g, ' ')
      .trim()
      // "عبد الله" and "عبدالله" are the same name, as are "أبو بكر" and "أبوبكر".
      .replace(/(?<=^| )(عبد|ابو) /g, '$1')
  )
}

/**
 * Keeps the customers whose name contains every word of the query, in any
 * order, so "محمد علي" also finds "محمد أحمد علي". A blank query keeps
 * everyone. The result is a new array in the original order.
 */
export function filterCustomers(customers: Customer[], query: string): Customer[] {
  // A blank query gives [''], which every name includes.
  const words = fold(query).split(' ')
  return customers.filter((customer) => {
    const name = fold(customer.name)
    return words.every((word) => name.includes(word))
  })
}
