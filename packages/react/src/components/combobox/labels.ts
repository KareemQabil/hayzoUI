/** The combobox's own strings. A component never hard-codes copy in one language; `labels` overrides any of them. */
import type { DisplayNumerals } from '@hayzo/arabic'
import { formatCount } from '@hayzo/arabic'
import { counted } from '@hayzo/arabic/plural'
import { pickLabels } from '../../internal/locale'

export interface ComboboxLabels {
  /** Shown beside the label of a required field. */
  required: string
  /** Name of the list when the field itself has no name to give it. */
  list: string
  /** Name of the button that shows every option. */
  open: string
  /** Name of the button that clears the field. */
  clear: string
  /** Nothing matches what was typed. */
  empty: string
  /** The list has no options at all. */
  noOptions: string
  loading: string
  /** Loading the options failed. */
  loadError: string
  /** The «create» row. `{text}` is replaced by what was typed, isolated in its own direction. */
  create: string
  /** Announced to screen readers after filtering. */
  results: (count: number, numerals: DisplayNumerals) => string
}

const RESULT = { one: 'نتيجة واحدة', two: 'نتيجتان', few: 'نتائج', many: 'نتيجة', other: 'نتيجة' }

export const COMBOBOX_LABELS: { readonly ar: ComboboxLabels; readonly en: ComboboxLabels } = {
  ar: {
    required: 'مطلوب',
    list: 'الخيارات',
    open: 'عرض الخيارات',
    clear: 'مسح',
    empty: 'لا توجد نتائج مطابقة.',
    noOptions: 'لا توجد خيارات.',
    loading: 'جارٍ التحميل…',
    loadError: 'تعذّر تحميل الخيارات. يمكن إعادة فتح القائمة للمحاولة مرة أخرى.',
    create: 'إضافة «{text}»',
    results: (count, numerals) => counted(count, RESULT, { numerals, isolate: false }),
  },
  en: {
    required: 'required',
    list: 'Options',
    open: 'Show options',
    clear: 'Clear',
    empty: 'No matching results.',
    noOptions: 'No options.',
    loading: 'Loading…',
    loadError: 'The options could not be loaded. Reopen the list to try again.',
    create: 'Add “{text}”',
    results: (count, numerals) => `${formatCount(count, numerals)} ${count === 1 ? 'result' : 'results'}`,
  },
}

export function comboboxLabels(locale: string, overrides?: Partial<ComboboxLabels>): ComboboxLabels {
  return { ...pickLabels<ComboboxLabels>(locale, COMBOBOX_LABELS), ...overrides }
}
