import type { DisplayNumerals } from '@hayzo/arabic'
import { formatNumber } from '@hayzo/arabic/number'
import { selectPlural } from '@hayzo/arabic/plural'
import { pickLabels } from '../../internal/locale'

/** Internal strings of the toasts. Override any of them through `<ToastProvider labels>`. */
export interface ToastLabels {
  /** Name of the notifications region; the hotkey is appended: «الإشعارات (F8)». */
  region: string
  close: string
  /** The word spoken before the message; empty = none. */
  info: string
  success: string
  warning: string
  danger: string
  /** Spoken after a message that offers an action. `{action}` is the action's text. */
  action: string
  /** Defaults of `toast.promise` when it is given no messages. */
  pending: string
  done: string
  failed: string
  /** The same message again (`count` ≥ 2). */
  repeated: (count: number, numerals: DisplayNumerals) => string
  /** How many more are waiting for a free place (`count` ≥ 1). */
  queued: (count: number, numerals: DisplayNumerals) => string
}

const AR: ToastLabels = {
  region: 'الإشعارات',
  close: 'إغلاق الإشعار',
  info: '',
  success: 'نجاح:',
  warning: 'تحذير:',
  danger: 'خطأ:',
  action: 'إجراء متاح: {action}',
  pending: 'جارٍ التنفيذ',
  done: 'تم',
  failed: 'تعذّر إكمال العملية',
  repeated: (count, numerals) => {
    const n = formatNumber(count, { numerals })
    return selectPlural(count, { zero: `تكرر ${n} مرة`, one: 'مرة واحدة', two: 'تكرر مرتين', few: `تكرر ${n} مرات`, many: `تكرر ${n} مرةً`, other: `تكرر ${n} مرة` })
  },
  queued: (count, numerals) => {
    const n = formatNumber(count, { numerals })
    return selectPlural(count, {
      zero: 'لا إشعارات في الانتظار',
      one: 'إشعار واحد آخر في الانتظار',
      two: 'إشعاران آخران في الانتظار',
      few: `${n} إشعارات أخرى في الانتظار`,
      many: `${n} إشعارًا آخر في الانتظار`,
      other: `${n} إشعار آخر في الانتظار`,
    })
  },
}

const EN: ToastLabels = {
  region: 'Notifications',
  close: 'Close notification',
  info: '',
  success: 'Success:',
  warning: 'Warning:',
  danger: 'Error:',
  action: 'Action available: {action}',
  pending: 'In progress',
  done: 'Done',
  failed: 'The operation could not be completed',
  repeated: (count, numerals) => `Repeated ${formatNumber(count, { numerals })} times`,
  queued: (count, numerals) => `${formatNumber(count, { numerals })} more waiting`,
}

export const TOAST_LABELS = { ar: AR, en: EN } as const

export function toastLabels(locale: string, overrides?: Partial<ToastLabels>): ToastLabels {
  return { ...pickLabels<ToastLabels>(locale, TOAST_LABELS), ...overrides }
}
