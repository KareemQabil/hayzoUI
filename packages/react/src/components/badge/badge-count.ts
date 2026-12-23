/** What a count badge shows and what it says. Pure. */
import type { DisplayNumerals } from '@hayzo/arabic'
import { formatNumber } from '@hayzo/arabic/number'
import { counted, selectPlural, type CountedNoun } from '@hayzo/arabic/plural'

/** The counted thing: the Arabic forms («رسالة واحدة»، «رسالتان»، «رسائل»…), or the two English ones. */
export type BadgeNoun = CountedNoun | { readonly one: string; readonly other: string }

export interface BadgeCountOptions {
  /** The largest number written out; above it «٩٩+». Default 99. `null`: no limit. */
  max?: number | null
  numerals?: DisplayNumerals
  noun?: BadgeNoun
}
export interface BadgeCount {
  /** «٥», «٩٩+». Keep it in one left-to-right isolate: on its own the plus sign moves to the wrong side in RTL. */
  text: string
  /** The exact count with its noun, for assistive technology: «١٢٠ رسالة». Without a noun, the exact number. */
  spoken: string
}

const isArabicNoun = (noun: BadgeNoun): noun is CountedNoun => 'few' in noun

export function formatBadgeCount(count: number, { max = 99, numerals = 'latn', noun }: BadgeCountOptions = {}): BadgeCount {
  const n = Math.max(0, Math.floor(count))
  const exact = formatNumber(n, { numerals })
  const text = max !== null && n > max ? `${formatNumber(Math.max(0, Math.floor(max)), { numerals })}+` : exact
  const spoken = noun === undefined ? exact : isArabicNoun(noun) ? counted(n, noun, { numerals, isolate: false }) : `${exact} ${selectPlural(n, noun, 'en')}`
  return { text, spoken }
}
