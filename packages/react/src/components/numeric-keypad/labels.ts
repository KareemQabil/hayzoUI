export interface NumericKeypadLabels {
  decimal: string
  backspace: string
  clear: string
  /** Name of the group when no `label` is given to the hook. */
  keypad: string
  /** Name of the group of quick amounts. */
  quickAmounts: string
  /** Read in place of the shown zero while nothing is entered. */
  empty: string
}

export const NUMERIC_KEYPAD_LABELS: { readonly ar: NumericKeypadLabels; readonly en: NumericKeypadLabels } = {
  ar: { decimal: 'العلامة العشرية', backspace: 'حذف آخر رقم', clear: 'مسح', keypad: 'لوحة الأرقام', quickAmounts: 'مبالغ سريعة', empty: 'فارغ' },
  en: { decimal: 'Decimal point', backspace: 'Delete last digit', clear: 'Clear', keypad: 'Number pad', quickAmounts: 'Quick amounts', empty: 'Empty' },
}
