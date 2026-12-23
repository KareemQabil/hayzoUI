/**
 * Combobox — atomic.combobox@0.1.0. Contract: ./contract.ts (COMBOBOX_CONTRACT).
 * A thin shell over useCombobox: markup, icons and the floating list. Every rule of behaviour is in the hook.
 *
 * Root passthrough: `ref` goes to the <input>; `className`, `style`, `id` and `data-*` go to the root
 * [data-hz='combobox']; every other DOM attribute and event handler (`maxLength`, `autoFocus`, `aria-*`, `onBlur`, …)
 * belongs to the control and goes to the <input>. The list is portaled into document.body inside a copy of the scope.
 */
import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type CSSProperties, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react'
import { useAnchoredPosition, useLayer } from '../../behavior/overlay'
import { hasMessage } from '../../behavior/field'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useMergedRefs } from '../../internal/props'
import { RequiredMark } from '../../internal/required-mark'
import { useExperience } from '../../platform/experience'
import { ScopedPortal, useScopeSnapshot } from '../../platform/portal'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/combobox/combobox.css'
import { HighlightedText } from './highlighted-text'
import { useCombobox, type ComboboxCreateRow, type ComboboxGroupRow, type ComboboxOptionRow, type ComboboxRow, type UseComboboxOptions, type UseComboboxResult } from './use-combobox'

export type ComboboxSize = 'sm' | 'md' | 'lg'

interface ComboboxOwnProps extends Omit<UseComboboxOptions, 'locale' | 'direction' | 'numerals'> {
  /** Visible label and accessible name. */
  label: ReactNode
  placeholder?: string
  size?: ComboboxSize
  className?: string
  style?: CSSProperties
  /** The `<input>`. */
  ref?: Ref<HTMLInputElement>
}

type ControlAttributes = Omit<ComponentPropsWithoutRef<'input'>, keyof ComboboxOwnProps | 'dir' | 'children' | 'type' | 'role' | 'list' | 'multiple' | 'checked' | 'defaultChecked'>
export type ComboboxProps = ComboboxOwnProps & ControlAttributes & { [data: `data-${string}`]: unknown }

/** Tallest list, in CSS pixels; the room on the screen may make it shorter. */
const LIST_MAX_HEIGHT = 320

export function Combobox(props: ComboboxProps) {
  const {
    label, placeholder, size = 'md', className, style, ref,
    options, loadOptions, loadDelay, selectedOption, value, defaultValue, onValueChange, onInputValueChange, open, defaultOpen, onOpenChange,
    filter, allowCustomValue, onCreate, clearable, blurBehavior, autoHighlight, openOnFocus,
    disabled, readOnly, required, invalid, error, description, loading, name, id, labels,
    ...rest
  } = props
  useExperience() // must render inside a scope: direction and tokens come from it, never from a prop
  const box = useCombobox({ options, loadOptions, loadDelay, selectedOption, value, defaultValue, onValueChange, onInputValueChange, open, defaultOpen, onOpenChange, filter, allowCustomValue, onCreate, clearable, blurBehavior, autoHighlight, openOnFocus, disabled, readOnly, required, invalid, error, description, loading, name, id, labels })

  const rootData: Record<string, unknown> = {}
  const control: Record<string, unknown> = {}
  for (const [key, attribute] of Object.entries(rest)) (key.startsWith('data-') ? rootData : control)[key] = attribute

  const root = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const inputRef = useMergedRefs(input, ref)
  const snapshot = useScopeSnapshot(root, box.open)
  // Pressing the padding of the field focuses the input, as a native field does.
  const focusInput = (event: MouseEvent) => {
    if (event.target !== event.currentTarget || disabled) return
    event.preventDefault()
    input.current?.focus()
  }

  return (
    <div
      {...rootData}
      ref={root}
      id={id}
      className={className}
      style={style}
      data-hz="combobox"
      data-size={size}
      data-state={box.open ? 'open' : 'closed'}
      data-invalid={box.invalid ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
      data-loading={box.loading ? '' : undefined}
    >
      <label data-slot="label" {...box.getLabelProps()}>
        {label}
        <RequiredMark required={required} text={box.labels.required} />
      </label>
      <div data-slot="control" ref={anchor} onMouseDown={focusInput}>
        <input {...box.getInputProps({ ...control, placeholder, ref: inputRef })} data-slot="input" />
        {box.loading ? <span data-slot="spinner" aria-hidden="true" /> : null}
        {box.canClear ? (
          <button {...box.getClearProps()} data-slot="clear">
            <svg data-slot="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" /></svg>
          </button>
        ) : null}
        <button {...box.getTriggerProps()} data-slot="trigger">
          <svg data-slot="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 8l5 5 5-5" /></svg>
        </button>
      </div>
      {hasMessage(error) ? (
        <p data-slot="error" {...box.getErrorProps()}>
          <svg data-slot="error-icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8" /><path d="M10 5.5v5.5M10 13.6v.9" /></svg>
          <span>{error}</span>
        </p>
      ) : null}
      {hasMessage(description) ? <p data-slot="description" {...box.getDescriptionProps()}>{description}</p> : null}
      <VisuallyHidden data-slot="status" {...box.getStatusProps()} />
      {name !== undefined ? <input {...box.getHiddenInputProps()} form={rest.form} /> : null}
      {box.open && snapshot ? (
        <ScopedPortal snapshot={snapshot}>
          <ComboboxPopup box={box} root={root} anchor={anchor} size={size} />
        </ScopedPortal>
      ) : null}
    </div>
  )
}

interface ComboboxPopupProps {
  box: UseComboboxResult
  root: RefObject<HTMLElement | null>
  anchor: RefObject<HTMLElement | null>
  size: ComboboxSize
}

function ComboboxPopup({ box, root, anchor, size }: ComboboxPopupProps) {
  const popup = useRef<HTMLDivElement>(null)
  const { position, style } = useAnchoredPosition(anchor, popup, { placement: 'block-end-start', dir: box.direction, offset: 6, matchAnchorWidth: true, maxHeight: LIST_MAX_HEIGHT })
  // On top of a dialog that contains the field: its outside-press and inert rules must not apply to this list. Escape
  // is handled by the input before it reaches the layer stack.
  useLayer(true, {
    element: () => popup.current,
    ignore: () => [root.current],
    onEscape: () => box.setOpen(false, 'escape'),
    // With focus in the field, its blur closes the list. A list opened by code has no blur to wait for.
    onOutsidePress: () => { if (!root.current?.contains(document.activeElement)) box.setOpen(false, 'outside') },
  })
  const positioned = position !== null
  useLayoutEffect(() => {
    // The list only has its height, and can scroll, once it is placed.
    if (positioned) popup.current?.querySelector('[data-active]')?.scrollIntoView?.({ block: 'nearest' })
  }, [positioned])

  const message = box.statusMessage ?? (box.loadError ? box.labels.loadError : null)
  return (
    <div ref={popup} data-hz="combobox-popup" data-size={size} data-state="open" data-positioned={positioned ? '' : undefined} style={style} onMouseDown={(event) => event.preventDefault()}>
      <div {...box.getListProps()} data-slot="list" data-empty={box.rows.length === 0 ? '' : undefined}>
        {nest(box.rows).map((entry) =>
          'heading' in entry ? (
            <div key={`group:${entry.heading.label}`} role="group" aria-labelledby={entry.heading.id} data-slot="group">
              <div id={entry.heading.id} data-slot="group-label" role="presentation"><HighlightedText parts={[{ text: entry.heading.label, match: false }]} /></div>
              {entry.rows.map((row) => <ComboboxItem key={row.id} box={box} row={row} />)}
            </div>
          ) : (
            <ComboboxItem key={entry.id} box={box} row={entry} />
          ),
        )}
      </div>
      {message !== null ? <div data-slot="message" data-status={box.status === 'ready' ? 'error' : box.status}>{message}</div> : null}
    </div>
  )
}

type ItemRow = ComboboxOptionRow | ComboboxCreateRow

/** Flat rows → groups with their options; ungrouped options and the create row stay at the top level. */
function nest(rows: readonly ComboboxRow[]): Array<ItemRow | { heading: ComboboxGroupRow; rows: ItemRow[] }> {
  const out: Array<ItemRow | { heading: ComboboxGroupRow; rows: ItemRow[] }> = []
  let group: { heading: ComboboxGroupRow; rows: ItemRow[] } | null = null
  for (const row of rows) {
    if (row.kind === 'group') out.push((group = { heading: row, rows: [] }))
    else if (group && row.kind === 'option' && row.group === group.heading.label) group.rows.push(row)
    else out.push(row)
  }
  return out
}

function ComboboxItem({ box, row }: { box: UseComboboxResult; row: ItemRow }) {
  if (row.kind === 'create') {
    const [before, after = ''] = box.labels.create.split('{text}')
    return (
      <div {...box.getOptionProps(row)} data-slot="create">
        <svg data-slot="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M10 4.5v11M4.5 10h11" /></svg>
        <span data-slot="option-label">{before}<bdi>{row.text}</bdi>{after}</span>
      </div>
    )
  }
  const labelId = `${row.id}-label`
  const descriptionId = `${row.id}-description`
  return (
    <div {...box.getOptionProps(row)} data-slot="option" aria-labelledby={row.description === null ? undefined : `${labelId} ${descriptionId}`}>
      <span data-slot="option-text">
        <span data-slot="option-label" id={labelId}><HighlightedText parts={row.labelParts} /></span>
        {row.description === null ? null : <span data-slot="option-description" id={descriptionId}><HighlightedText parts={row.descriptionParts} /></span>}
      </span>
      {row.selected ? <svg data-slot="check" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg> : null}
    </div>
  )
}
