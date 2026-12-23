/**
 * Closed vocabularies of a task spec. They are data: validators, grammars and Studio pages read these lists,
 * nothing re-declares them.
 */

export const INFORMATION_KINDS = ['value', 'collection', 'status', 'input', 'summary'] as const
export type InformationKind = (typeof INFORMATION_KINDS)[number]

export const DATA_TYPES = [
  'money',
  'quantity',
  'percent',
  'text',
  'date',
  'datetime',
  'identifier',
  'phone',
  'choice',
  'boolean',
  'record',
] as const
export type DataType = (typeof DATA_TYPES)[number]

/** Most important first. */
export const IMPORTANCES = ['critical', 'primary', 'secondary', 'tertiary'] as const
export type Importance = (typeof IMPORTANCES)[number]

/** Higher is more important. */
export const IMPORTANCE_RANK: Readonly<Record<Importance, number>> = { critical: 3, primary: 2, secondary: 1, tertiary: 0 }

/**
 * How often the value changes while the task is open: `static` never, `session` when the person acts,
 * `live` on its own (another device, the network, a clock).
 */
export const VOLATILITIES = ['static', 'session', 'live'] as const
export type Volatility = (typeof VOLATILITIES)[number]

/** How an input receives its value. `scan` is a barcode or card reader that types for the person. */
export const CAPTURES = ['type', 'scan', 'pick'] as const
export type Capture = (typeof CAPTURES)[number]

/** Most important first. An action has no `critical`: exactly one action is `primary`. */
export const ACTION_IMPORTANCES = ['primary', 'secondary', 'tertiary'] as const
export type ActionImportance = (typeof ACTION_IMPORTANCES)[number]
export const ACTION_IMPORTANCE_RANK: Readonly<Record<ActionImportance, number>> = { primary: 2, secondary: 1, tertiary: 0 }

/** Most frequent first. */
export const FREQUENCIES = ['every-time', 'often', 'rare'] as const
export type Frequency = (typeof FREQUENCIES)[number]
export const FREQUENCY_RANK: Readonly<Record<Frequency, number>> = { 'every-time': 2, often: 1, rare: 0 }

/**
 * `safe` changes nothing that matters, `reversible` can be undone by the person or by a normal follow-up
 * (a refund, a reopen), `destructive` discards work or data for good.
 */
export const RISKS = ['safe', 'reversible', 'destructive'] as const
export type Risk = (typeof RISKS)[number]

/** `inline` is an undo or a second press in place; `explicit` is a separate question that must be answered. */
export const CONFIRMATIONS = ['none', 'inline', 'explicit'] as const
export type Confirmation = (typeof CONFIRMATIONS)[number]

/**
 * What a shortcut is for, never which key it is. A platform keymap turns an intent into a key later
 * (and may differ per keyboard layout); a grammar only decides whether the accelerator is shown.
 */
export const SHORTCUT_INTENTS = [
  'confirm',
  'cancel',
  'search',
  'new',
  'save',
  'delete',
  'print',
  'hold',
  'assign',
  'adjust',
  'export',
  'refresh',
  'open',
  'help',
] as const
export type ShortcutIntent = (typeof SHORTCUT_INTENTS)[number]

export const STATE_KINDS = ['ready', 'empty', 'loading', 'error', 'offline', 'partial'] as const
export type StateKind = (typeof STATE_KINDS)[number]

export const CONSTRAINT_KINDS = [
  'always-visible',
  'action-reach',
  'together',
  'before',
  'not-adjacent',
  'min-emphasis',
  'action-availability',
] as const
export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number]

/**
 * The role an information item plays in the task, derived from its kind and relationships by `analyseTask`.
 * Grammars place items by facet, so two tasks with the same shape compose the same way.
 */
export const FACETS = ['status', 'filter', 'selector', 'source', 'working-set', 'subject', 'outcome', 'detail'] as const
export type Facet = (typeof FACETS)[number]

export type ContentDirection = 'ltr' | 'auto' | 'inherit'

export interface DataTypeTraits {
  /** The canonical stored form, as the repository's value conventions define it. */
  readonly canonical: string
  /** Numeric values align to the logical end of a table column. */
  readonly numeric: boolean
  /**
   * Direction of the content itself, independent of the interface: `ltr` is isolated left-to-right
   * (identifiers, phone numbers), `auto` follows the first strong character of the text (names, notes),
   * `inherit` is produced by a formatter that already handles isolation (money, dates, numbers).
   */
  readonly direction: ContentDirection
}

export const DATA_TYPE_TRAITS: Readonly<Record<DataType, DataTypeTraits>> = {
  money: { canonical: 'integer minor units plus an ISO 4217 code; null when empty', numeric: true, direction: 'inherit' },
  quantity: { canonical: 'number; null when empty', numeric: true, direction: 'inherit' },
  percent: { canonical: 'number; null when empty', numeric: true, direction: 'inherit' },
  text: { canonical: 'the original string, never normalised; null when empty', numeric: false, direction: 'auto' },
  date: { canonical: 'ISO 8601 Gregorian YYYY-MM-DD; null when empty', numeric: false, direction: 'inherit' },
  datetime: { canonical: 'ISO 8601 instant with offset; null when empty', numeric: false, direction: 'inherit' },
  identifier: { canonical: 'the original string, compared verbatim', numeric: false, direction: 'ltr' },
  phone: { canonical: 'E.164; null when empty', numeric: false, direction: 'ltr' },
  choice: { canonical: 'the option id; null when empty', numeric: false, direction: 'inherit' },
  boolean: { canonical: 'true or false; null when unknown', numeric: false, direction: 'inherit' },
  record: { canonical: 'an object with the declared fields', numeric: false, direction: 'inherit' },
}
