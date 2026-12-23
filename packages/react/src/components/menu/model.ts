/**
 * The menu as a developer writes it (nested items, groups, checkable items) turned into what @hayzo/headless/menu
 * needs (a collection of actionable items) and back into what a renderer needs (levels of entries with their state).
 * Pure: no React, no DOM. Groups and separators never reach the engine: they are layout and semantics, not stops.
 */
import type { ReactNode } from 'react'
import { menuLevels, toMenuCollection, type MenuCollection, type MenuItemInput, type MenuState } from '@hayzo/headless/menu'

export type MenuItemTone = 'neutral' | 'danger'

interface MenuItemCommon {
  /** Visible text and accessible name. It may mix scripts; it is bidi-isolated for you. */
  label: string
  /** What typing matches when it must differ from the label. */
  textValue?: string
  /** A second, quieter line under the label. */
  description?: string
  /** A shortcut HINT such as `Ctrl+S`: shown LTR-isolated. The menu does not bind the keys. */
  shortcut?: string
  /** Decorative; hidden from assistive technology. */
  icon?: ReactNode
  disabled?: boolean
  /** Overrides the menu's `closeOnSelect` for this item. */
  closeOnSelect?: boolean
}

export interface MenuActionItem extends MenuItemCommon {
  type?: 'item'
  /** Identifies the item in `onSelect(key)`. Default: the label. Unique in the whole menu, submenus included. */
  key?: string
  /** `danger` for a destructive action. Say what it does in the label too: colour alone means nothing. */
  tone?: MenuItemTone
  onSelect?: () => void
  /** Makes the item open a submenu instead of being selected. */
  items?: readonly MenuItem[]
}
export interface MenuCheckboxItem extends MenuItemCommon {
  type: 'checkbox'
  key?: string
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
}
export interface MenuRadioItem extends MenuItemCommon {
  value: string
}
export interface MenuRadioGroup {
  type: 'radio-group'
  /** Default: the label. */
  key?: string
  /** Heading of the group; its accessible name. */
  label: string
  /** The chosen item's `value`; `null` is a controlled "none". */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string) => void
  items: readonly MenuRadioItem[]
}
export interface MenuGroup {
  type: 'group'
  key?: string
  /** Heading of the group; its accessible name. */
  label: string
  items: readonly (string | MenuActionItem | MenuCheckboxItem)[]
}
export interface MenuSeparator {
  type: 'separator'
}
/** A string is an item whose label is also its key. */
export type MenuItem = string | MenuActionItem | MenuCheckboxItem | MenuRadioGroup | MenuGroup | MenuSeparator

// ---------------------------------------------------------------------------------------------------------------
// Rendering side
// ---------------------------------------------------------------------------------------------------------------

export interface MenuEntryItem {
  readonly type: 'item'
  readonly key: string
  readonly kind: 'item' | 'checkbox' | 'radio'
  readonly label: string
  readonly description?: string
  readonly shortcut?: string
  readonly icon?: ReactNode
  readonly tone: MenuItemTone
  readonly disabled: boolean
  /** The item keyboard input goes to; it has DOM focus. */
  readonly active: boolean
  /** Checkbox and radio items only. */
  readonly checked: boolean | null
  readonly hasSubmenu: boolean
  readonly expanded: boolean
}
export interface MenuEntryGroup {
  readonly type: 'group'
  readonly key: string
  /** Position among the groups of the whole menu; its label's element id is built from it. */
  readonly index: number
  readonly label: string
  readonly items: readonly MenuEntryItem[]
}
export type MenuEntry = MenuEntryItem | MenuEntryGroup | { readonly type: 'separator'; readonly key: string }

export interface MenuLevel {
  /** 0 for the root menu. */
  readonly level: number
  /** The submenu item this menu hangs from; null for the root. */
  readonly parentKey: string | null
  /** Accessible name: the menu's label, or the label of the item that opened it. */
  readonly label: string
  readonly entries: readonly MenuEntry[]
  /** Some item here has an icon / a check mark: reserve the column on every row so labels line up. */
  readonly hasIcons: boolean
  readonly hasIndicators: boolean
}

// ---------------------------------------------------------------------------------------------------------------
// Model
// ---------------------------------------------------------------------------------------------------------------

export interface MenuNode {
  readonly key: string
  /** Position in document order: element ids are built from it, because a key may hold spaces. */
  readonly index: number
  readonly kind: 'item' | 'checkbox' | 'radio'
  readonly source: MenuActionItem | MenuCheckboxItem | MenuRadioItem
  readonly group: MenuRadioGroup | null
  /** The checked state stated by a prop; undefined when the menu owns it. */
  readonly controlled: boolean | undefined
  readonly defaultChecked: boolean
}
type LayoutEntry =
  | { readonly type: 'item'; readonly key: string }
  | { readonly type: 'group'; readonly key: string; readonly index: number; readonly label: string; readonly keys: readonly string[] }
  | { readonly type: 'separator'; readonly key: string }

export interface MenuModel {
  readonly collection: MenuCollection
  readonly nodes: ReadonlyMap<string, MenuNode>
  /** Layout of each menu, by the key of the item it hangs from (null: the root). */
  readonly layouts: ReadonlyMap<string | null, readonly LayoutEntry[]>
}

export function buildMenuModel(items: readonly MenuItem[]): MenuModel {
  const nodes = new Map<string, MenuNode>()
  const layouts = new Map<string | null, LayoutEntry[]>()
  let index = 0
  let separators = 0
  let groups = 0
  const headings = new Map<string, number>()
  /** Default key of a group: its label, numbered when the menu already has a group with that label. */
  const groupKeyOf = (label: string) => {
    const seen = (headings.get(label) ?? 0) + 1
    headings.set(label, seen)
    return seen === 1 ? label : `${label}#${seen}`
  }

  const add = (key: string, node: Omit<MenuNode, 'index' | 'key'>, extra: Partial<Exclude<MenuItemInput, string>> = {}): MenuItemInput => {
    // A duplicate key is reported by toMenuCollection below, with the fix; the first node is kept until then.
    if (!nodes.has(key)) nodes.set(key, { key, index: index++, ...node })
    const { source } = node
    return {
      key,
      textValue: source.textValue ?? source.label,
      kind: node.kind,
      ...(source.disabled !== undefined ? { disabled: source.disabled } : {}),
      ...(source.closeOnSelect !== undefined ? { closeOnSelect: source.closeOnSelect } : {}),
      ...extra,
    }
  }

  const plain = (item: string | MenuActionItem | MenuCheckboxItem): { key: string; input: MenuItemInput } => {
    const source: MenuActionItem | MenuCheckboxItem = typeof item === 'string' ? { label: item } : item
    const key = source.key ?? source.label
    if (source.type === 'checkbox') {
      return { key, input: add(key, { kind: 'checkbox', source, group: null, controlled: source.checked, defaultChecked: source.defaultChecked === true }) }
    }
    const input = add(key, { kind: 'item', source, group: null, controlled: undefined, defaultChecked: false })
    return { key, input: source.items === undefined ? input : { ...(input as Exclude<MenuItemInput, string>), children: walk(source.items, key) } }
  }

  const walk = (list: readonly MenuItem[], parent: string | null): MenuItemInput[] => {
    const layout: LayoutEntry[] = []
    layouts.set(parent, layout)
    const out: MenuItemInput[] = []
    for (const item of list) {
      if (typeof item !== 'string' && item.type === 'separator') {
        layout.push({ type: 'separator', key: `separator-${++separators}` })
      } else if (typeof item !== 'string' && item.type === 'group') {
        const members = item.items.map(plain)
        layout.push({ type: 'group', key: item.key ?? groupKeyOf(item.label), index: groups++, label: item.label, keys: members.map((m) => m.key) })
        for (const member of members) out.push(member.input)
      } else if (typeof item !== 'string' && item.type === 'radio-group') {
        const group = item
        const groupKey = group.key ?? groupKeyOf(group.label)
        const keys: string[] = []
        for (const radio of group.items) {
          // Two groups may both offer «بلا»: the group's key is part of the item's key.
          const key = `${groupKey}/${radio.value}`
          keys.push(key)
          out.push(add(key, { kind: 'radio', source: radio, group, controlled: group.value === undefined ? undefined : group.value === radio.value, defaultChecked: group.defaultValue === radio.value }, { radioGroup: groupKey }))
        }
        layout.push({ type: 'group', key: groupKey, index: groups++, label: group.label, keys })
      } else {
        const { key, input } = plain(item)
        layout.push({ type: 'item', key })
        out.push(input)
      }
    }
    return out
  }

  return { collection: toMenuCollection(walk(items, null)), nodes, layouts }
}

/** Checked keys the engine should hold: what a prop states, else what it already holds, else a new item's default. */
export function reconcileChecked(model: MenuModel, checked: ReadonlySet<string>, known: ReadonlySet<string>): string[] {
  const out: string[] = []
  for (const node of model.nodes.values()) {
    if (node.kind === 'item') continue
    if (node.controlled ?? (known.has(node.key) ? checked.has(node.key) : node.defaultChecked)) out.push(node.key)
  }
  return out
}

/** The open menus, root first, ready to render. */
export function menuView(model: MenuModel, state: MenuState, rootLabel: string): MenuLevel[] {
  return menuLevels(state, { collection: model.collection }).map(({ parent, level, rows }) => {
    const items = new Map<string, MenuEntryItem>()
    for (const row of rows) {
      const node = model.nodes.get(row.key)
      if (node === undefined) continue
      const { source } = node
      items.set(row.key, {
        type: 'item',
        key: row.key,
        kind: node.kind,
        label: source.label,
        ...(source.description ? { description: source.description } : {}),
        ...(source.shortcut ? { shortcut: source.shortcut } : {}),
        ...(source.icon !== undefined && source.icon !== null ? { icon: source.icon } : {}),
        tone: (source as MenuActionItem).tone ?? 'neutral',
        disabled: row.disabled,
        active: row.active,
        checked: node.kind === 'item' ? null : (node.controlled ?? row.checked === true),
        hasSubmenu: row.hasSubmenu,
        expanded: row.expanded,
      })
    }
    const pick = (keys: readonly string[]) => keys.flatMap((key) => items.get(key) ?? [])
    const all = [...items.values()]
    return {
      level,
      parentKey: parent,
      label: parent === null ? rootLabel : (model.nodes.get(parent)?.source.label ?? rootLabel),
      entries: (model.layouts.get(parent) ?? []).flatMap((entry): MenuEntry[] =>
        entry.type === 'separator' ? [entry] : entry.type === 'group' ? [{ type: 'group', key: entry.key, index: entry.index, label: entry.label, items: pick(entry.keys) }] : pick([entry.key]),
      ),
      hasIcons: all.some((item) => item.icon !== undefined),
      hasIndicators: all.some((item) => item.kind !== 'item'),
    }
  })
}
