/** The arithmetic and the written figure of a progress bar. Pure; exported so any markup can use the same numbers. */
import type { DisplayNumerals } from '@hayzo/arabic'
import { formatNumber } from '@hayzo/arabic/number'

export interface ProgressReading {
  /** The value inside `min … max`; null when the length of the work is unknown. */
  value: number | null
  min: number
  max: number
  /** 0 … 100, not rounded; null when indeterminate. */
  percent: number | null
  /** «٤٥٪» with Arabic-Indic numerals, "45%" with Latin ones; '' when indeterminate. */
  text: string
}

export interface ReadProgressOptions {
  min?: number
  max?: number
  numerals?: DisplayNumerals
  /** Default 0. The figure is rounded down: 99.6 is «٩٩٪», because «١٠٠٪» means finished. */
  fractionDigits?: number
}

export function readProgress(value: number | null | undefined, { min = 0, max = 100, numerals = 'latn', fractionDigits = 0 }: ReadProgressOptions = {}): ProgressReading {
  if (value === null || value === undefined || !Number.isFinite(value) || !(max > min) || !Number.isFinite(max - min)) return { value: null, min, max, percent: null, text: '' }
  const inside = Math.min(max, Math.max(min, value))
  const share = ((inside - min) / (max - min)) * 100
  // «١٠٠٪» is kept for the end, however close the value is.
  const percent = inside < max ? Math.min(share, 99.999999999) : 100
  // Binary noise is removed before rounding down, or 0.29 of 1 would read 28 %.
  const text = formatNumber(percent.toFixed(9), { numerals, percent: true, maxFractionDigits: fractionDigits, rounding: 'floor' })
  return { value: inside, min, max, percent, text }
}
