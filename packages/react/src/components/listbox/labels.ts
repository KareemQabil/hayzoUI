/** Strings of Listbox and Select. A component never hard-codes copy in one language; `labels` overrides any of them. */
import { formatCount, type DisplayNumerals } from '@hayzo/arabic'
import { counted } from '@hayzo/arabic/plural'
import { pickLabels } from '../../internal/locale'

export interface ListboxLabels {
  /** Shown beside the label of a required field. */
  required: string
  /** The list has no options. */
  empty: string
  loading: string
}

export interface SelectLabels extends ListboxLabels {
  /** Shown while nothing is chosen, unless `placeholder` is given. */
  placeholder: string
  /** Name of the button that clears the choice; the field's label is added to it. */
  clear: string
  /** What the trigger shows when two or more options are chosen: «٣ مختارة». */
  selected: (count: number, numerals: DisplayNumerals) => string
}

/** The number stands for «خيار», so the participle agrees with it in every plural form (BLIND_SPOTS G10). */
const CHOSEN = { one: 'واحد مختار', two: 'اثنان مختاران', few: 'مختارة', many: 'مختارًا', other: 'مختار' }

const LISTBOX_LABELS: { readonly ar: ListboxLabels; readonly en: ListboxLabels } = {
  ar: { required: 'مطلوب', empty: 'لا توجد خيارات.', loading: 'جارٍ التحميل…' },
  en: { required: 'required', empty: 'No options.', loading: 'Loading…' },
}

const SELECT_LABELS: { readonly ar: SelectLabels; readonly en: SelectLabels } = {
  ar: {
    ...LISTBOX_LABELS.ar,
    placeholder: 'اختيار من القائمة',
    clear: 'مسح الاختيار',
    selected: (count, numerals) => counted(count, CHOSEN, { numerals, isolate: false }),
  },
  en: {
    ...LISTBOX_LABELS.en,
    placeholder: 'Select an option',
    clear: 'Clear selection',
    selected: (count, numerals) => `${formatCount(count, numerals)} selected`,
  },
}

export function listboxLabels(locale: string, overrides?: Partial<ListboxLabels>): ListboxLabels {
  return { ...pickLabels<ListboxLabels>(locale, LISTBOX_LABELS), ...overrides }
}

export function selectLabels(locale: string, overrides?: Partial<SelectLabels>): SelectLabels {
  return { ...pickLabels<SelectLabels>(locale, SELECT_LABELS), ...overrides }
}
