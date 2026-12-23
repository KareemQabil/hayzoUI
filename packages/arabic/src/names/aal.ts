// «آل» (family of) is a word of its own; «ال» is the article and is written joined. Once hamza is folded and spaces
// are dropped the two look the same and «آل سعود» becomes «السعود». Pure; imports nothing, so ../search can use it.

const INVISIBLE_OR_MARK = /[\p{Mn}\u0640\u061c\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/gu
/** A bare «ال» standing alone is «آل» without its madda: the article never stands alone. */
const AAL = /^[اآأإٱ]ل$/u
/** «(آل سعود)», ««آل سعود»»: what opens around the family is not part of the word. */
const OPENING = /^[\p{P}\p{S}\p{Cf}]*/u

/**
 * `normalize` applied to a whole name, except that a standalone «آل» with something after it stays a word apart:
 * with a `normalize` that drops spaces, «سالم آل حمدان» gives «سالم ال حمدان» and «سالم الحمدان» gives «سالمالحمدان».
 */
export function normalizeAroundAal(name: string, normalize: (piece: string) => string): string {
  const found: Array<readonly [number, number]> = []
  for (const m of name.matchAll(/\S+/gu)) {
    const opening = (OPENING.exec(m[0]) as RegExpExecArray)[0].length
    // NFKC: a legacy system stores the word as presentation forms («ﺁﻝ»).
    if (AAL.test(m[0].slice(opening).replace(INVISIBLE_OR_MARK, '').normalize('NFKC'))) found.push([m.index + opening, m.index + m[0].length])
  }
  /** The key of everything from `end` on; it is empty or starts with an «آل». */
  let key = ''
  let end = name.length
  for (const [from, to] of found.reverse()) {
    const next = normalize(name.slice(to, end))
    const rest = next && key ? `${next} ${key}` : next + key
    // Nothing after it: it binds to nothing and is read with the words before it.
    if (rest === '') continue
    key = `${normalize(name.slice(from, to))} ${rest}`
    end = from
  }
  const head = normalize(name.slice(0, end))
  return head && key ? `${head} ${key}` : head + key
}
