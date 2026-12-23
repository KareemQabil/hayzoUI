/**
 * Listbox options: the friendly input shape (shared with Select, and field for field the shape Combobox takes) and
 * the arrangement of a list into groups, engine collection and lookup. Pure: no React, no DOM.
 */
import { getOptionModel, toCollection, type ItemInput, type OptionModel } from '@hayzo/headless/listbox'
import type { Collection } from '@hayzo/headless/collection'

export interface ListboxOption<V extends string = string> {
  /** Stored value; unique in the list and never empty (empty is `null`, not an option). */
  value: V
  /** Text shown and used for type-to-select. It may mix scripts; it is never altered. */
  label: string
  /** Secondary line under the label. */
  description?: string
  /** Options with the same group are listed together under this heading, where the group first appears. */
  group?: string
  disabled?: boolean
}

/** A plain string is both the value and the label. */
export type ListboxOptionInput<V extends string = string> = V | ListboxOption<V>

export interface ListboxOptionNode<V extends string = string> {
  readonly kind: 'option'
  readonly option: ListboxOption<V>
  /** Position among all options, groups not counted. */
  readonly index: number
}
export interface ListboxGroupNode<V extends string = string> {
  readonly kind: 'group'
  readonly label: string
  readonly index: number
  readonly options: readonly ListboxOptionNode<V>[]
}
/** What a view renders, in order. */
export type ListboxNode<V extends string = string> = ListboxOptionNode<V> | ListboxGroupNode<V>

export interface ListboxOptionList<V extends string = string> {
  readonly nodes: readonly ListboxNode<V>[]
  /** Every option in display order. */
  readonly options: readonly ListboxOption<V>[]
  readonly collection: Collection<unknown>
  readonly model: OptionModel
  get(value: string): ListboxOption<V> | undefined
}

// Not a character a value can reasonably start with, so a group key never meets an option value.
const GROUP_KEY = '\u0000group:'

export function arrangeOptions<V extends string>(inputs: readonly ListboxOptionInput<V>[], warn: (message: string) => void = () => {}): ListboxOptionList<V> {
  const byValue = new Map<string, ListboxOption<V>>()
  const blocks: Array<ListboxOption<V> | { group: string; options: ListboxOption<V>[] }> = []
  const groups = new Map<string, ListboxOption<V>[]>()
  for (const input of inputs) {
    const option = typeof input === 'string' ? ({ value: input, label: input } as ListboxOption<V>) : input
    if (option.value === '') {
      warn('[hayzo] Listbox/Select: an option has an empty value, so it was left out. Empty is null, not an option: use `clearable` and `placeholder` instead. / خيار قيمته فارغة فلم يُعرض. الفراغ قيمته null وليس خيارًا: البديل clearable وplaceholder.')
      continue
    }
    if (byValue.has(option.value)) {
      warn(`[hayzo] Listbox/Select: two options share the value "${option.value}"; only the first is shown. Give every option a unique value (labels may repeat). / خياران لهما القيمة نفسها «${option.value}»، فظهر الأول فقط. لكل خيار قيمة فريدة، ويجوز تكرار النص الظاهر.`)
      continue
    }
    byValue.set(option.value, option)
    if (!option.group) blocks.push(option)
    else {
      let members = groups.get(option.group)
      if (!members) {
        members = []
        groups.set(option.group, members)
        blocks.push({ group: option.group, options: members })
      }
      members.push(option)
    }
  }

  const options: ListboxOption<V>[] = []
  const items: ItemInput[] = []
  const nodes: ListboxNode<V>[] = []
  const add = (option: ListboxOption<V>): ListboxOptionNode<V> => {
    options.push(option)
    return { kind: 'option', option, index: options.length - 1 }
  }
  const item = (option: ListboxOption<V>): ItemInput => ({ key: option.value, textValue: option.label, disabled: option.disabled === true })
  let groupIndex = 0
  for (const block of blocks) {
    if ('group' in block && 'options' in block) {
      nodes.push({ kind: 'group', label: block.group, index: groupIndex, options: block.options.map(add) })
      items.push({ key: `${GROUP_KEY}${groupIndex}`, textValue: block.group, children: block.options.map(item) })
      groupIndex += 1
    } else {
      nodes.push(add(block))
      items.push(item(block))
    }
  }
  const collection = toCollection(items)
  return { nodes, options, collection, model: getOptionModel(collection), get: (value) => byValue.get(value) }
}

/** Same options, field by field, so an array written inline does not rebuild the list on every render. */
export function sameListboxOptions(a: readonly ListboxOptionInput[], b: readonly ListboxOptionInput[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  return a.every((x, i) => {
    const y = b[i]!
    if (x === y) return true
    if (typeof x === 'string' || typeof y === 'string') return false
    return x.value === y.value && x.label === y.label && x.description === y.description && x.group === y.group && !!x.disabled === !!y.disabled
  })
}
