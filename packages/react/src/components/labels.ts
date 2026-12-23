/**
 * Internal strings of the atoms, chosen by the experience locale's language. A component never hard-codes
 * copy in one language; callers may override any string through `labels`.
 */
import { pickLabels } from '../internal/locale'

export const ATOM_LABELS = {
  ar: { loading: 'جارٍ التنفيذ', required: 'مطلوب', mustBeOn: 'يلزم تفعيل هذا الخيار للمتابعة.', errorPrefix: 'خطأ:' },
  en: { loading: 'Working', required: 'required', mustBeOn: 'This has to be on to continue.', errorPrefix: 'Error:' },
} as const

export type AtomLabels = { [K in keyof (typeof ATOM_LABELS)['ar']]: string }

export function labelsFor(locale: string): AtomLabels {
  return pickLabels<AtomLabels>(locale, ATOM_LABELS)
}
