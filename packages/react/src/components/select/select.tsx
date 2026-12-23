/**
 * Select — atomic.select. Contract: ./contract.ts. A trigger showing the choice, and a popup list to change it.
 *
 *   <Select label="المدينة" options={['القاهرة', 'الرياض', 'جدة']} />
 *
 * A thin shell over `useSelect`. In a touch experience on a narrow screen the same popup is laid out as a sheet at the
 * bottom of the screen, by CSS alone: the DOM never changes.
 * Root passthrough: `ref` → the trigger; `aria-*`, `autoFocus` and key/focus handlers → the trigger; everything else →
 * the root [data-hz='select'].
 */
import { useId, type ReactElement, type ReactNode, type Ref } from 'react'
import { MixedText } from '../../internal/mixed-text'
import { mergeProps, useMergedRefs, type RootDomProps } from '../../internal/props'
import { RequiredMark } from '../../internal/required-mark'
import { ScopedPortal, useScopeSnapshot } from '../../platform/portal'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/listbox/listbox.css'
import '@hayzo/styles/components/select/select.css'
import type { ListboxMultipleValue, ListboxSingleValue, ListboxValueProps } from '../listbox/core'
import { FieldMessages } from '../listbox/field-view'
import { ListboxOptionsView } from '../listbox/options-view'
import { joinIds, splitRootProps } from '../../internal/root-props'
import { useSelect, type UseSelectBaseOptions, type UseSelectOptions } from './use-select'

export type SelectSize = 'sm' | 'md' | 'lg'

interface SelectOwnProps<V extends string = string> extends Omit<UseSelectBaseOptions<V>, 'locale' | 'numerals' | 'direction'> {
  /** Visible label and accessible name. */
  label: ReactNode
  /** Height of the trigger, relative to the experience's density. Default `md`. */
  size?: SelectSize
  /** The trigger. */
  ref?: Ref<HTMLButtonElement>
}

type SelectCommonProps<V extends string> = SelectOwnProps<V> & RootDomProps<'div', SelectOwnProps & ListboxValueProps>
export type SelectProps<V extends string = string> = SelectCommonProps<V> & ListboxValueProps<V>

// Two overloads and the union: inferred together, a `string[]` would also be offered to the single value's `V`.
export function Select<V extends string = string>(props: SelectCommonProps<V> & ListboxSingleValue<V>): ReactElement
export function Select<V extends string = string>(props: SelectCommonProps<V> & ListboxMultipleValue<V>): ReactElement
export function Select<V extends string = string>(props: SelectProps<V>): ReactElement
export function Select<V extends string = string>(props: SelectProps<V>): ReactElement {
  const {
    label, size = 'md', ref, options, multiple, value, defaultValue, onValueChange, open, defaultOpen, onOpenChange, placeholder, loading, clearable, commitOnTab, placement, maxPopupHeight,
    name, form, autoComplete, required = false, disabled = false, readOnly = false, invalid, description, error, labels, id, ...rest
  } = props
  const select = useSelect<V>({
    options, multiple, value, defaultValue, onValueChange, open, defaultOpen, onOpenChange, placeholder, loading, clearable, commitOnTab, placement, maxPopupHeight,
    name, form, autoComplete, required, disabled, readOnly, invalid, description, error, labels, id,
  } as UseSelectOptions<V>)
  const { root, control } = splitRootProps(rest)
  const trigger = select.getTriggerProps()
  const triggerRef = useMergedRefs<HTMLButtonElement>(trigger.ref, ref)
  const snapshot = useScopeSnapshot(select.triggerRef, select.open)
  const clearId = useId()
  const { text } = select

  return (
    <div
      {...root}
      id={id}
      data-hz="select"
      data-size={size}
      data-state={trigger['data-state']}
      data-multiple={multiple ? '' : undefined}
      data-invalid={select.invalid ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
    >
      <label data-slot="label" {...select.getLabelProps()}>
        {label}
        <RequiredMark required={required} text={text.required} />
      </label>
      <div data-slot="control" data-clearable={select.canClear ? '' : undefined}>
        <button
          {...mergeProps(control, { ...trigger, ref: undefined, 'aria-describedby': joinIds(trigger['aria-describedby'], control['aria-describedby']) })}
          type="button"
          ref={triggerRef}
          data-slot="trigger"
        >
          <span data-slot="value">
            <MixedText text={select.valueText ?? select.placeholder} />
          </span>
          <svg data-slot="icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {select.canClear ? (
          <button type="button" data-slot="clear" id={clearId} aria-label={text.clear} aria-labelledby={`${clearId} ${select.ids.label}`} onClick={select.clear}>
            <svg data-slot="clear-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
        <input data-slot="input" {...select.getInputProps()} />
        {select.hiddenInputs.map((entry) => <input key={entry.value} {...entry} />)}
      </div>
      <FieldMessages error={select.error} description={description} errorProps={select.getErrorProps()} descriptionProps={select.getDescriptionProps()} />
      {select.open && snapshot ? (
        <ScopedPortal snapshot={snapshot}>
          <div data-hz="select-popup" {...select.getPopupProps()}>
            <div data-slot="panel">
              <ListboxOptionsView listProps={{ ...select.getListboxProps() }} nodes={select.nodes} getOptionProps={select.getOptionProps} />
              <div data-slot="status" role="status">{select.status === 'loading' ? text.loading : select.status === 'empty' ? text.empty : null}</div>
            </div>
          </div>
        </ScopedPortal>
      ) : null}
    </div>
  )
}
