/** Strings a numeric field renders itself, in Arabic and English. Every one can be replaced through `labels`. */
import type { PasteReport } from '@hayzo/headless/numeric-input'
import { isolateValue } from '@hayzo/arabic/messages'

export interface NumericFieldLabels {
  /** Next to the label of a required field. */
  required: string
  /** Name of the clear button; the field's label follows it («مسح المبلغ»). */
  clear: string
  /** Name of the plus button; the field's label follows it («زيادة الكمية»). */
  increment: string
  /** Name of the minus button; the field's label follows it. */
  decrement: string
  /** Before the readings of an ambiguous comma. */
  suggestions: string
  /** What the comma means in each reading. */
  commaAsDecimal: string
  commaAsGrouping: string
  /** After a paste that was cleaned. `removed` is the deleted text, already quoted and isolated ('' when none). */
  pasteCleaned: (removed: string, invisible: boolean) => string
  /** After a paste with no number in it. */
  pasteRejected: string
  /** `outOfRange="clamp"` changed what was typed. `bound` is written in the display numerals. */
  clampedToMin: (bound: string) => string
  clampedToMax: (bound: string) => string
  /** A step was asked for at the bound. */
  atMin: (bound: string) => string
  atMax: (bound: string) => string
}

export const NUMERIC_LABELS: { readonly ar: NumericFieldLabels; readonly en: NumericFieldLabels } = {
  ar: {
    required: 'مطلوب',
    clear: 'مسح',
    increment: 'زيادة',
    decrement: 'إنقاص',
    suggestions: 'هل المقصود:',
    commaAsDecimal: 'الفاصلة عشرية',
    commaAsGrouping: 'الفاصلة للآلاف',
    pasteCleaned: (removed, invisible) => `حُذف من النص الملصوق: ${[removed, invisible ? 'علامات اتجاه غير مرئية' : ''].filter(Boolean).join('، ')}.`,
    pasteRejected: 'لا يوجد رقم في النص الملصوق، فلم يتغير الحقل.',
    clampedToMin: (bound) => `عُدّلت القيمة إلى الحد الأدنى ${bound}.`,
    clampedToMax: (bound) => `عُدّلت القيمة إلى الحد الأقصى ${bound}.`,
    atMin: (bound) => `الحد الأدنى ${bound}.`,
    atMax: (bound) => `الحد الأقصى ${bound}.`,
  },
  en: {
    required: 'required',
    clear: 'Clear',
    increment: 'Increase',
    decrement: 'Decrease',
    suggestions: 'Did you mean:',
    commaAsDecimal: 'decimal comma',
    commaAsGrouping: 'thousands comma',
    pasteCleaned: (removed, invisible) => `Removed from the pasted text: ${[removed, invisible ? 'invisible direction marks' : ''].filter(Boolean).join(', ')}.`,
    pasteRejected: 'There is no number in the pasted text, so the field did not change.',
    clampedToMin: (bound) => `The value was changed to the minimum, ${bound}.`,
    clampedToMax: (bound) => `The value was changed to the maximum, ${bound}.`,
    atMin: (bound) => `The minimum is ${bound}.`,
    atMax: (bound) => `The maximum is ${bound}.`,
  },
}

/** The sentence for what a paste removed, or null when nothing worth saying was (outer spaces are not). */
export function describeCleanedPaste(report: PasteReport, labels: NumericFieldLabels, language: 'ar' | 'en'): string | null {
  if (report.rejected !== null) return labels.pasteRejected
  const [open, close, comma] = language === 'ar' ? ['«', '»', '، '] : ['“', '”', ', ']
  const removed = [report.leading, report.trailing]
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => `${open}${isolateValue(text)}${close}`)
    .join(comma)
  return removed === '' && report.bidiControls === 0 ? null : labels.pasteCleaned(removed, report.bidiControls > 0)
}
