/** Small text helpers of the judge. Written here on purpose: the judge must not lean on the code it may be judging. */

// bidi controls, zero-width characters and the byte order mark
const CONTROLS = /[\u061c\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g
const SPACES = /[\s\u00a0\u2007\u2009\u202f]+/g
const MARKS = /[\u0610-\u061a\u064b-\u065f\u0670]/g

export function asciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => {
    const cp = d.charCodeAt(0)
    return String(cp - (cp >= 0x06f0 ? 0x06f0 : 0x0660))
  })
}

export function dropControls(text: string): string {
  return text.replace(CONTROLS, '')
}

/** What a reader sees, for comparing: no invisible characters, one kind of space, ASCII digits. */
export function plain(text: string): string {
  return asciiDigits(dropControls(text)).replace(SPACES, ' ').trim()
}

export function dropMarks(text: string): string {
  return text.normalize('NFC').replace(MARKS, '')
}

/** Writes invisible characters as escapes, so a report shows them. */
export function visible(text: string): string {
  return text.replace(/[\u00a0\u0600-\u0605\u061c\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

export function show(value: unknown): string {
  if (value === undefined) return 'undefined'
  return visible(JSON.stringify(value) ?? String(value))
}

export const EXPONENT = { EGP: 2, SAR: 2, KWD: 3 } as const

/** Ways a reader in the region recognises the currency. */
export const CURRENCY = {
  EGP: /ج\s?\.?\s?م|جنيه|EGP|E£|£E|\bLE\b|L\.E/i,
  SAR: /ر\s?\.?\s?س|ريال|SAR|\bSR\b|\u20c1|\ufdfc/i,
  KWD: /د\s?\.?\s?ك|دينار|KWD|\bKD\b/i,
} as const

const segmenter = new Intl.Segmenter('ar', { granularity: 'grapheme' })
export function clusters(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment)
}
