/**
 * useTreeView — a tree on the engine of @hayzo/headless/tree, with prop-getters for any elements.
 *
 *   const tree = useTreeView({ items: [{ key: 'docs', label: 'المستندات', children: ['الفواتير'] }] })
 *   <ul {...tree.getTreeProps()} aria-label="الملفات">{tree.rows.map((row) => <li key={row.key} {...tree.getItemProps(row.key)}>{row.textValue}</li>)}</ul>
 *
 * The rows are the visible ones, in order, as one flat list: level, position and set size are stated on each.
 */
import { useEffect, useId, useMemo, useReducer, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import type { CollectionItem } from '@hayzo/headless/collection'
import { keyInputFromEvent } from '@hayzo/headless/keyboard'
import { buildTreeCollection, EMPTY_TREE, treeKeyAction, treeReducer, treeRows, type TreeAction, type TreeContext, type TreeNode, type TreeRow, type TreeState } from '@hayzo/headless/tree'
import { useNavigationEnvironment, type NavigationEnvironmentOptions } from '../../internal/nav-kit'

export interface TreeViewItem {
  key: string
  label: ReactNode
  /** Plain text of the label, for typing to find it. Needed only when the label is not a string. */
  textValue?: string
  /** Decorative. */
  icon?: ReactNode
  disabled?: boolean
  /** A string is a leaf whose key and label are the same. */
  children?: readonly (string | TreeViewItem)[]
  /** The children exist but are not here: `loadChildren` is asked when it is first opened. */
  hasChildren?: boolean
}

interface TreeViewBaseOptions extends Pick<NavigationEnvironmentOptions, 'direction'> {
  items: readonly (string | TreeViewItem)[]
  /** Keys of the open branches. */
  expanded?: readonly string[]
  defaultExpanded?: readonly string[]
  onExpandedChange?: (expanded: string[]) => void
  /** Enter, or a double click. */
  onAction?: (key: string) => void
  /** Fetches the children of a branch marked `hasChildren`. A rejection closes it and marks it; opening it retries. */
  loadChildren?: (key: string) => Promise<readonly (string | TreeViewItem)[]>
}
export interface TreeViewSingleOptions {
  /** `none`: the tree is only read and opened. */
  selectionMode?: 'single' | 'none'
  /** `null` is nothing selected and is controlled. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
}
export interface TreeViewMultipleOptions {
  selectionMode: 'multiple'
  value?: readonly string[]
  defaultValue?: readonly string[]
  onValueChange?: (value: string[]) => void
}
export type UseTreeViewOptions = TreeViewBaseOptions & (TreeViewSingleOptions | TreeViewMultipleOptions)

export interface TreeViewRow extends TreeRow {
  item: TreeViewItem
}

export interface TreeViewTreeProps {
  role: 'tree'
  'aria-multiselectable'?: true
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  onBlur: () => void
}
export interface TreeViewItemProps {
  ref: (node: HTMLElement | null) => void
  id: string
  role: 'treeitem'
  tabIndex: 0 | -1
  'aria-level': number
  'aria-posinset': number
  'aria-setsize': number
  'aria-expanded'?: boolean
  'aria-selected'?: boolean
  'aria-disabled'?: true
  'aria-busy'?: true
  onFocus: () => void
  onClick: (event: MouseEvent<HTMLElement>) => void
  onDoubleClick: () => void
}

export interface TreeViewState {
  rows: readonly TreeViewRow[]
  expanded: readonly string[]
  selected: readonly string[]
  dispatch: (action: TreeAction) => void
  expandAll: () => void
  collapseAll: () => void
  getTreeProps: () => TreeViewTreeProps
  getItemProps: (key: string) => TreeViewItemProps
  /** For the arrow inside a row: opens and closes without selecting. */
  getToggleProps: (key: string) => { 'aria-hidden': true; onClick: (event: MouseEvent<HTMLElement>) => void; onDoubleClick: (event: MouseEvent<HTMLElement>) => void }
}

const itemOf = (item: string | TreeViewItem): TreeViewItem => (typeof item === 'string' ? { key: item, label: item } : item)
const listOf = (value: string | null | readonly string[] | undefined): readonly string[] | undefined => (value === undefined ? undefined : value === null ? [] : typeof value === 'string' ? [value] : value)
/** Keys are often whole labels; an id may not hold a space. No two keys give the same id. */
const idPart = (key: string) => key.replace(/[\s%]/g, (char) => `%${char.charCodeAt(0).toString(16)};`)
const sameKeys = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((key) => b.has(key))

export function useTreeView(options: UseTreeViewOptions): TreeViewState {
  const { items, expanded, defaultExpanded, onExpandedChange, onAction, loadChildren, selectionMode = 'single' } = options
  const { directionAt } = useNavigationEnvironment(options)
  const base = `hz-${useId().replace(/:/g, '')}`
  const nodes = useRef(new Map<string, HTMLElement>())
  const [fetched, setFetched] = useState<ReadonlyMap<string, readonly (string | TreeViewItem)[]>>(new Map())

  const { collection, lazy } = useMemo(() => {
    const toNode = (entry: string | TreeViewItem): TreeNode<TreeViewItem> => {
      const item = itemOf(entry)
      const children = item.children ?? fetched.get(item.key)
      return {
        key: item.key,
        textValue: item.textValue ?? (typeof item.label === 'string' ? item.label : item.key),
        value: item,
        disabled: item.disabled,
        ...(children ? { children: children.map(toNode) } : null),
        hasChildren: item.hasChildren,
      }
    }
    return buildTreeCollection(items.map(toNode))
  }, [items, fetched])

  const [inner, setInner] = useState<TreeState>(() => ({
    ...EMPTY_TREE,
    expanded: new Set(expanded ?? defaultExpanded ?? []),
    selection: { selected: new Set(listOf(options.value) ?? listOf(options.defaultValue) ?? []), anchor: null },
  }))
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  const contextFor = (element: Element | null): TreeContext => ({ collection, lazy, selectionMode, dir: element ? directionAt(element) : 'rtl' })
  const context = contextFor(null)
  const chosen = listOf(options.value)
  // The parent's lists win; focus on a row that went away is dropped by the engine's own `sync`.
  let state: TreeState = { ...inner, ...(expanded ? { expanded: new Set(expanded) } : null), ...(chosen ? { selection: { ...inner.selection, selected: new Set(chosen) } } : null) }
  const tidy = treeReducer(state, { type: 'sync' }, context).state
  state = { ...state, focused: tidy.focused }
  const latest = useRef(state)
  latest.current = state
  const selectedOf = (from: TreeState): ReadonlySet<string> => (from.selection.selected === 'all' ? new Set() : from.selection.selected)

  // Written each render: an answer that arrives later must see the tree as it is then.
  const live = useRef({ context, options })
  live.current = { context, options }

  const apply = (action: TreeAction, ctx: TreeContext) => {
    const before = latest.current
    const { state: next, effects } = treeReducer(before, action, ctx)
    latest.current = next
    setInner(next)
    redraw() // A controlled parent that says no gets its own lists back on screen.
    for (const effect of effects) {
      if (effect.type === 'focus') nodes.current.get(effect.key)?.focus()
      else if (effect.type === 'activate') onAction?.(effect.key)
      else load(effect.key)
    }
    if (!sameKeys(before.expanded, next.expanded)) onExpandedChange?.([...next.expanded])
    const selected = selectedOf(next)
    if (!sameKeys(selectedOf(before), selected)) {
      if (options.selectionMode === 'multiple') options.onValueChange?.([...selected])
      else options.onValueChange?.([...selected][0] ?? null)
    }
  }

  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => void (mounted.current = false)
  }, [])
  const [arrived, setArrived] = useState<readonly { key: string; ok: boolean }[]>([])
  const load = (key: string) => {
    const settle = (ok: boolean) => mounted.current && setArrived((list) => [...list, { key, ok }])
    // Nothing to ask: the branch has no children to show. The engine turns it into a leaf.
    if (!loadChildren) return settle(true)
    Promise.resolve()
      .then(() => loadChildren(key))
      .then(
        (children) => {
          if (!mounted.current) return
          setFetched((all) => new Map(all).set(key, children))
          settle(true)
        },
        () => settle(false),
      )
  }
  // The engine is told once the children are in the collection it is given: one render later.
  useEffect(() => {
    if (arrived.length === 0) return
    setArrived([])
    for (const { key, ok } of arrived) apply({ type: ok ? 'loadSucceeded' : 'loadFailed', key }, live.current.context)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrived])

  const rows = treeRows(state, context).map((row): TreeViewRow => ({ ...row, item: (collection.get(row.key) as CollectionItem<TreeViewItem>).value as TreeViewItem }))
  const dispatch = (action: TreeAction) => apply(action, context)

  // The engine asks for children when a person opens a branch. One that is open from the start, or that the parent
  // opened, was never asked for and would stay open and empty.
  useEffect(() => {
    if (!loadChildren) return
    const asked = rows.filter((row) => row.expanded && lazy.has(row.key) && !latest.current.loading.has(row.key)).map((row) => row.key)
    if (asked.length === 0) return
    latest.current = { ...latest.current, loading: new Map([...latest.current.loading, ...asked.map((key) => [key, 'loading'] as const)]) }
    setInner(latest.current)
    asked.forEach(load)
  })

  return {
    rows,
    expanded: [...state.expanded],
    selected: [...selectedOf(state)],
    dispatch,
    expandAll: () => dispatch({ type: 'expandAll' }),
    collapseAll: () => dispatch({ type: 'collapseAll' }),
    getTreeProps: () => ({
      role: 'tree',
      'aria-multiselectable': selectionMode === 'multiple' ? true : undefined,
      onKeyDown: (event) => {
        // A control inside a row keeps its own keys.
        if (event.nativeEvent.isComposing || !(event.target as Element).matches('[role="treeitem"]')) return
        const ctx = contextFor(event.currentTarget)
        const action = treeKeyAction(keyInputFromEvent(event), latest.current, ctx, Date.now())
        if (action === null) return
        event.preventDefault()
        apply(action, ctx)
      },
      onBlur: () => {
        if (latest.current.typeahead.length > 0) dispatch({ type: 'blur' })
      },
    }),
    getItemProps: (key) => {
      const row = rows.find((candidate) => candidate.key === key)
      if (!row) throw new Error(`[hayzo/tree-view] "${key}" is not a visible row. Call getItemProps for the keys in \`rows\` only.`)
      return {
        ref: (node) => {
          if (node) nodes.current.set(key, node)
          else nodes.current.delete(key)
        },
        id: `${base}-${idPart(key)}`,
        role: 'treeitem',
        tabIndex: row.tabStop ? 0 : -1,
        'aria-level': row.level,
        'aria-posinset': row.posInSet,
        'aria-setsize': row.setSize,
        'aria-expanded': row.expanded ?? undefined,
        'aria-selected': selectionMode === 'none' || row.disabled ? undefined : row.selected,
        'aria-disabled': row.disabled ? true : undefined,
        'aria-busy': row.loadStatus === 'loading' ? true : undefined,
        onFocus: () => {
          if (latest.current.focused !== key) dispatch({ type: 'focus', key })
        },
        onClick: (event) => {
          if (row.disabled) return
          dispatch({ type: 'focus', key })
          if (selectionMode === 'none') dispatch({ type: 'toggleExpanded', key })
          else if (selectionMode === 'multiple') dispatch({ type: event.shiftKey ? 'extendSelectionTo' : 'toggleSelected', key })
          else dispatch({ type: 'selectOnly', key })
        },
        onDoubleClick: () => {
          if (!row.disabled) onAction?.(key)
        },
      }
    },
    getToggleProps: (key) => ({
      'aria-hidden': true,
      onClick: (event) => {
        event.stopPropagation()
        dispatch({ type: 'toggleExpanded', key })
        if (!rows.find((row) => row.key === key)?.disabled) dispatch({ type: 'focus', key })
      },
      // Opening and closing quickly is not a double click on the item.
      onDoubleClick: (event) => event.stopPropagation(),
    }),
  }
}
