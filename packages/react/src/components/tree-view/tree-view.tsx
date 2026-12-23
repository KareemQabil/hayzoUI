/**
 * F3 molecule: TreeView — atomic.tree-view@0.1.0. Contract: ./contract.ts (TREE_VIEW_CONTRACT).
 * A hierarchy that opens and closes: folders, a chart of accounts, categories. Behaviour: `useTreeView`.
 */
import { useId, type CSSProperties, type ReactNode, type Ref } from 'react'
import { hasMessage } from '../../behavior/field'
import { pickLabels } from '../../internal/locale'
import { mergeProps, type RootDomProps } from '../../internal/props'
import { VisuallyHidden, visuallyHiddenStyle } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/tree-view/tree-view.css'
import { Chevron, content, joinIds, splitRootProps } from '../../internal/nav-kit'
import { useTreeView, type TreeViewMultipleOptions, type TreeViewSingleOptions, type UseTreeViewOptions } from './use-tree-view'

/** Internal strings of TreeView. Override any of them through `labels`. */
export const TREE_VIEW_LABELS = {
  ar: { empty: 'لا توجد عناصر', loading: 'جارٍ التحميل…', loadError: 'تعذّر التحميل. افتحه مرة أخرى للمحاولة.' },
  en: { empty: 'No items', loading: 'Loading…', loadError: 'Could not load. Open it again to retry.' },
}
export type TreeViewLabels = (typeof TREE_VIEW_LABELS)['ar']

type TreeViewBase = Omit<UseTreeViewOptions, keyof TreeViewMultipleOptions | 'direction'> & {
  label: ReactNode
  /** Keeps the label for assistive technology only. */
  hideLabel?: boolean
  description?: ReactNode
  labels?: Partial<TreeViewLabels>
  id?: string
  /** The `role="tree"` element. */
  ref?: Ref<HTMLDivElement>
}
export type TreeViewProps = TreeViewBase & (TreeViewSingleOptions | TreeViewMultipleOptions) & RootDomProps<'div', TreeViewBase & TreeViewMultipleOptions>

export function TreeView(props: TreeViewProps) {
  const {
    label, hideLabel = false, description, labels, id, ref, selectionMode = 'single',
    items: _items, expanded: _expanded, defaultExpanded: _defaultExpanded, onExpandedChange: _onExpanded, onAction: _onAction, loadChildren: _load, value: _value, defaultValue: _defaultValue, onValueChange: _onValue, ...rest
  } = props
  const { locale, direction } = useExperience()
  const text = { ...pickLabels(locale, TREE_VIEW_LABELS), ...labels }
  const auto = `hz-${useId().replace(/:/g, '')}`
  const base = id ?? auto
  const { rows, getTreeProps, getItemProps, getToggleProps } = useTreeView(props)
  const { root, control } = splitRootProps(rest)

  return (
    <div {...root} id={id} data-hz="tree-view" data-selection={selectionMode}>
      <span data-slot="label" id={`${base}-label`} style={hideLabel ? visuallyHiddenStyle : undefined}>{content(label)}</span>
      <div {...mergeProps(control, { ...getTreeProps() })} ref={ref} data-slot="tree" aria-labelledby={`${base}-label`} aria-describedby={joinIds(hasMessage(description) && `${base}-description`, control['aria-describedby'])}>
        {rows.map((row) => (
          <div key={row.key} {...getItemProps(row.key)} data-slot="item" data-selected={row.selected ? '' : undefined} data-disabled={row.disabled ? '' : undefined} data-load={row.loadStatus === 'loading' || row.loadStatus === 'error' ? row.loadStatus : undefined} style={{ '--_level': row.level - 1 } as CSSProperties}>
            {row.branch ? (
              <span {...getToggleProps(row.key)} data-slot="toggle"><Chevron slot="toggle-icon" point={row.expanded ? 'down' : direction === 'rtl' ? 'left' : 'right'} /></span>
            ) : (
              <span data-slot="toggle" data-leaf="" aria-hidden="true" />
            )}
            {selectionMode === 'multiple' ? (
              <span data-slot="indicator" aria-hidden="true">
                <svg data-slot="check" width="1em" height="1em" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d="m3.5 8.5 3 3 6-7" /></svg>
              </span>
            ) : null}
            {row.item.icon ? <span data-slot="icon" aria-hidden="true">{row.item.icon}</span> : null}
            <span data-slot="item-label">{content(row.item.label)}</span>
            {row.loadStatus === 'loading' ? <span data-slot="status">{text.loading}</span> : null}
            {row.loadStatus === 'error' ? <span data-slot="error">{text.loadError}</span> : null}
          </div>
        ))}
      </div>
      {rows.length === 0 ? <p data-slot="empty">{text.empty}</p> : null}
      {hasMessage(description) ? <p data-slot="description" id={`${base}-description`}>{description}</p> : null}
      {/* A fetch that fails after the person has moved on is still said. */}
      <VisuallyHidden role="status">{rows.some((row) => row.loadStatus === 'error') ? text.loadError : ''}</VisuallyHidden>
    </div>
  )
}
