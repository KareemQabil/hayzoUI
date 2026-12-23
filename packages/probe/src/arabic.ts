// The few language functions the probe needs, kept here so that the published package has no dependency besides the
// browser driver. `@hayzo/arabic` stays the reference: PRB-02 checks that both agree on seeded inputs.

const INVISIBLE = /[\u200b-\u200f\u061c\u202a-\u202e\u2060\u2066-\u2069\ufeff\u00ad]/g
const ARABIC_LETTER = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u
const LETTER = /\p{L}/u

export const stripInvisible = (s: string): string => s.replace(INVISIBLE, '')

/** The three digit sets to ASCII. */
export const asciiDigits = (s: string): string =>
  s.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (c) => String((c.charCodeAt(0) & 0xff) - (c.charCodeAt(0) >= 0x06f0 ? 0xf0 : 0x60)))

export const toArabicIndic = (s: string): string => s.replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + Number(d)))
export const toExtended = (s: string): string => s.replace(/[0-9]/g, (d) => String.fromCharCode(0x06f0 + Number(d)))

export const digitsOf = (s: string): string => asciiDigits(s).replace(/[^0-9]/g, '')
export const hasArabicLetters = (s: string): boolean => /\p{Script=Arabic}/u.test(s.replace(/[\u0640\u0660-\u0669\u06f0-\u06f9\p{P}\p{M}]/gu, ''))

function wordDir(word: string): 'rtl' | 'ltr' | null {
  let rtl = 0
  let ltr = 0
  for (const ch of word) {
    if (ch === '\u0640' || !LETTER.test(ch)) continue
    if (ARABIC_LETTER.test(ch)) rtl++
    else ltr++
  }
  return rtl + ltr === 0 ? null : rtl >= ltr ? 'rtl' : 'ltr'
}

/** The script most words are written in. */
export function dominantDir(text: string): 'rtl' | 'ltr' | null {
  let rtl = 0
  let ltr = 0
  for (const m of text.matchAll(/\S+/gu)) {
    const d = wordDir(m[0])
    if (d === 'rtl') rtl++
    else if (d === 'ltr') ltr++
  }
  return rtl + ltr === 0 ? null : rtl >= ltr ? 'rtl' : 'ltr'
}

/**
 * Every value a person could mean by this amount, as canonical decimal strings: one reading for `1,250.50` or `١٢٥٠٫٥`,
 * two for `1,250`. Letters, currency signs, spaces and invisible marks are ignored. Empty when there is no number.
 */
export function amountReadings(input: string): string[] {
  let s = asciiDigits(stripInvisible(input)).replace(/\u066b/g, 'D').replace(/\u066c/g, 'G').replace(/\u060c/g, ',')
  const span = /\d[\d\sDG.,'’]*\d|\d/u.exec(s)
  if (!span) return []
  const negative = /[-\u2212]\s*$/u.test(s.slice(0, span.index)) || /^[-\u2212]/u.test(s.slice(span.index + span[0].length))
  s = span[0].replace(/[\s'’]/gu, '')
  const read = (decimalAt: number): string => {
    const int = s.slice(0, decimalAt < 0 ? undefined : decimalAt).replace(/\D/g, '')
    const frac = decimalAt < 0 ? '' : s.slice(decimalAt + 1).replace(/\D/g, '')
    const text = `${int.replace(/^0+(?=\d)/, '') || '0'}${frac.replace(/0+$/, '') ? `.${frac.replace(/0+$/, '')}` : ''}`
    return negative && text !== '0' ? `-${text}` : text
  }
  if (s.includes('D')) return [read(s.lastIndexOf('D'))]
  if (s.includes('G')) return [read(s.search(/[.,](?=\d*$)/))]
  const comma = s.lastIndexOf(',')
  const dot = s.lastIndexOf('.')
  if (comma < 0 && dot < 0) return [read(-1)]
  if (comma >= 0 && dot >= 0) return [read(Math.max(comma, dot))]
  const sep = comma >= 0 ? ',' : '.'
  const at = Math.max(comma, dot)
  if (s.split(sep).length > 2) return [read(-1)]
  return s.length - at - 1 === 3 ? [read(-1), read(at)] : [read(at)]
}

/** Text as the page would show it if numerals, invisible marks and separators did not matter. */
export const comparable = (s: string): string =>
  asciiDigits(stripInvisible(s))
    .replace(/\u066b/g, '.')
    .replace(/[\u066c,\u060c'’](?=\d{3})/g, '')
    .replace(/\s+/gu, ' ')
    .trim()

/** Search key with every fold the probe tests. */
export const foldForSearch = (s: string): string =>
  asciiDigits(stripInvisible(s))
    .normalize('NFC')
    .replace(/[\p{M}\u0640]/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim()
