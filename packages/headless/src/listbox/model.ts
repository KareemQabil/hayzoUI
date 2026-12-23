/**
 * Option model shared by the listbox, combobox and menu engines.
 *
 * A `Collection` (see ../collection) is the key registry. This file derives from it what a list of
 * options needs and the collection does not know about: which nodes are sections (any node that has
 * `children`), which options are disabled once section and context disabling are applied, and the
 * option order used for navigation. Pure data, memoised per collection identity.
 */
import { CollectionError, createCollection, type Collection, type CollectionItem } from '../collection/index'
import { createTypeaheadMatcher, type TypeaheadMatcher } from './typeahead-buffer'

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type EngineInputErrorCode = 'DUPLICATE_KEY' | 'INVALID_ITEM' | 'INVALID_OPTION'

/** Misuse detected while building an engine. `message` (English) and `messageAr` both say what is wrong and how to fix it. */
export class EngineInputError extends Error {
  override readonly name = 'EngineInputError'
  constructor(
    readonly code: EngineInputErrorCode,
    message: string,
    readonly messageAr: string,
    /** The offending key or option name, when there is one. */
    readonly subject: string = '',
  ) {
    super(message)
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

// ---------------------------------------------------------------------------
// Items → Collection
// ---------------------------------------------------------------------------

/**
 * What the `create*` helpers accept for one item: a plain string (it is both the key and the label) or a
 * collection item whose `textValue` defaults to its key. A node with `children` is a section.
 */
export type ItemInput<T = unknown> =
  | string
  | {
      readonly key: string
      readonly textValue?: string
      readonly value?: T
      readonly disabled?: boolean
      readonly children?: readonly ItemInput<T>[]
    }

export function isCollection(x: unknown): x is Collection<unknown> {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) return false
  const c = x as { get?: unknown; keys?: unknown; items?: unknown }
  return typeof c.get === 'function' && typeof c.keys === 'function' && Array.isArray(c.items)
}

function toItem<T>(input: ItemInput<T>): CollectionItem<T> {
  if (typeof input === 'string') return { key: input, textValue: input, value: input as unknown as T }
  if (input === null || typeof input !== 'object') {
    throw new EngineInputError(
      'INVALID_ITEM',
      `An item must be a string or an object with a "key"; got ${input === null ? 'null' : typeof input}. Fix: pass 'نص' or { key: 'id', textValue: 'نص' }.`,
      'كل عنصر يجب أن يكون نصًّا أو كائنًا له "key". الحل: مرِّر نصًّا مثل «القاهرة» أو { key: \'cairo\', textValue: \'القاهرة\' }.',
    )
  }
  const item: CollectionItem<T> = {
    key: input.key,
    textValue: typeof input.textValue === 'string' ? input.textValue : input.key,
    value: input.value as T,
  }
  if (input.disabled !== undefined) item.disabled = input.disabled
  if (input.children !== undefined) item.children = input.children.map((child) => toItem(child))
  return item
}

/** Build a collection from the friendly item shape, or pass an existing collection through untouched. */
export function toCollection<T = unknown>(items: readonly ItemInput<T>[] | Collection<T>): Collection<T> {
  if (isCollection(items)) return items as Collection<T>
  if (!Array.isArray(items)) {
    throw new EngineInputError(
      'INVALID_ITEM',
      'Expected "items" to be an array or a Collection. Fix: pass items: [\'القاهرة\', \'الرياض\'].',
      'المتوقَّع أن تكون "items" مصفوفة أو Collection. الحل: مرِّر items: [\'القاهرة\', \'الرياض\'].',
    )
  }
  try {
    return createCollection((items as readonly ItemInput<T>[]).map((item) => toItem(item)))
  } catch (error) {
    if (error instanceof CollectionError) {
      if (error.code === 'DUPLICATE_KEY') {
        throw new EngineInputError(
          'DUPLICATE_KEY',
          `Two items share the key "${error.key}". Fix: give every item a unique "key" (labels may repeat: { key: 'eg-cairo', textValue: 'القاهرة' }).`,
          `عنصران لهما المفتاح نفسه «${error.key}». الحل: أعطِ كل عنصر "key" فريدًا (يجوز تكرار النص الظاهر: { key: 'eg-cairo', textValue: 'القاهرة' }).`,
          error.key,
        )
      }
      throw new EngineInputError(
        'INVALID_ITEM',
        `Invalid item${error.key ? ` "${error.key}"` : ''}: every item needs a non-empty string key. Fix: remove empty strings or add a "key".`,
        'عنصر غير صالح: كل عنصر يحتاج مفتاحًا نصيًّا غير فارغ. الحل: احذف النصوص الفارغة أو أضف "key".',
        error.key,
      )
    }
    throw error
  }
}

// ---------------------------------------------------------------------------
// Derived option model
// ---------------------------------------------------------------------------

export interface OptionRow {
  readonly key: string
  readonly kind: 'section' | 'option'
  readonly textValue: string
  /** Effective: the item flag, the context set, or a disabled ancestor section. */
  readonly disabled: boolean
  /** Key of the nearest enclosing section, or null. */
  readonly section: string | null
  /** Position among options (0-based, disabled options included); -1 for a section row. */
  readonly index: number
}

export interface OptionModel {
  /** Section and option rows in document order — what a binding renders. */
  readonly rows: readonly OptionRow[]
  /** Every option key in document order, disabled ones included. Sections are not options. */
  readonly optionKeys: readonly string[]
  /** Option keys that can be active or selected, in document order. */
  readonly enabledKeys: readonly string[]
  readonly enabled: ReadonlySet<string>
  /** Sections plus disabled options: the set the selection engine must never select. */
  readonly unselectable: ReadonlySet<string>
  readonly indexOf: ReadonlyMap<string, number>
  textOf(key: string): string
  /** Typeahead over `enabledKeys` (labels are normalised once per model). */
  readonly typeahead: TypeaheadMatcher
}

interface Cached {
  readonly disabledKeys: ReadonlySet<string> | undefined
  readonly model: OptionModel
}

const cache = new WeakMap<object, Cached>()

/** The option model of a collection. Memoised by collection identity and `disabledKeys` identity. */
export function getOptionModel(collection: Collection<unknown>, disabledKeys?: ReadonlySet<string>): OptionModel {
  const hit = cache.get(collection)
  if (hit !== undefined && hit.disabledKeys === disabledKeys) return hit.model

  const rows: OptionRow[] = []
  const optionKeys: string[] = []
  const enabledKeys: string[] = []
  const unselectable = new Set<string>()
  const indexOf = new Map<string, number>()

  const walk = (nodes: readonly CollectionItem<unknown>[], section: string | null, inherited: boolean): void => {
    for (const node of nodes) {
      const disabled = inherited || node.disabled === true || (disabledKeys !== undefined && disabledKeys.has(node.key))
      if (node.children !== undefined) {
        rows.push({ key: node.key, kind: 'section', textValue: node.textValue, disabled, section, index: -1 })
        unselectable.add(node.key)
        walk(node.children, node.key, disabled)
        continue
      }
      const index = optionKeys.length
      rows.push({ key: node.key, kind: 'option', textValue: node.textValue, disabled, section, index })
      indexOf.set(node.key, index)
      optionKeys.push(node.key)
      if (disabled) unselectable.add(node.key)
      else enabledKeys.push(node.key)
    }
  }
  walk(collection.items, null, false)

  const textOf = (key: string): string => collection.get(key)?.textValue ?? ''
  let matcher: TypeaheadMatcher | null = null
  const model: OptionModel = {
    rows,
    optionKeys,
    enabledKeys,
    enabled: new Set(enabledKeys),
    unselectable,
    indexOf,
    textOf,
    typeahead: (buffer, from) => {
      if (matcher === null) matcher = createTypeaheadMatcher(enabledKeys, textOf)
      return matcher(buffer, from)
    },
  }
  cache.set(collection, { disabledKeys, model })
  return model
}
