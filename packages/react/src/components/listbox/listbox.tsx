/**
 * Listbox — atomic.listbox. Contract: ./contract.ts. A visible list with single or multiple choice.
 *
 *   <Listbox label="المدينة" options={['القاهرة', 'الرياض', 'جدة']} />
 *
 * A thin shell over `useListbox`. Focus stays on the list and `aria-activedescendant` names the active option.
 * Root passthrough: `ref` → the role="listbox" element; `aria-*`, `autoFocus` and key/focus handlers → the same
 * element; everything else → the root [data-hz='listbox'].
 */
import { useEffect, type ReactElement, type ReactNode, type Ref } from 'react'
import { mergeProps, useMergedRefs, type RootDomProps } from '../../internal/props'
import { RequiredMark } from '../../internal/required-mark'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/listbox/listbox.css'
import type { ListboxMultipleValue, ListboxSingleValue, ListboxValueProps } from './core'
import { FieldMessages } from './field-view'
import { listboxLabels, type ListboxLabels } from './labels'
import { ListboxOptionsView } from './options-view'
import { joinIds, splitRootProps } from '../../internal/root-props'
import { useListboxInternals, type UseListboxBaseOptions } from './use-listbox'

interface ListboxOwnProps<V extends string = string> extends Omit<UseListboxBaseOptions<V>, 'locale' | 'numerals' | 'direction' | 'autoComplete'> {
  /** Visible name of the list. */
  label: ReactNode
  labels?: Partial<ListboxLabels>
  /** The `role="listbox"` element. */
  ref?: Ref<HTMLElement>
}

type ListboxCommonProps<V extends string> = ListboxOwnProps<V> & RootDomProps<'div', ListboxOwnProps & ListboxValueProps>
export type ListboxProps<V extends string = string> = ListboxCommonProps<V> & ListboxValueProps<V>

// Two overloads and the union: inferred together, a `string[]` would also be offered to the single value's `V`.
export function Listbox<V extends string = string>(props: ListboxCommonProps<V> & ListboxSingleValue<V>): ReactElement
export function Listbox<V extends string = string>(props: ListboxCommonProps<V> & ListboxMultipleValue<V>): ReactElement
export function Listbox<V extends string = string>(props: ListboxProps<V>): ReactElement
export function Listbox<V extends string = string>(props: ListboxProps<V>): ReactElement {
  const {
    label, labels, ref, options, multiple, value, defaultValue, onValueChange, loading = false, clearable, selectOnFocus, orientation = 'vertical',
    name, form, required = false, disabled = false, readOnly = false, invalid, description, error, id, ...rest
  } = props
  const { result: listbox, core, environment } = useListboxInternals<V>({
    options, multiple, value, defaultValue, onValueChange, loading, clearable, selectOnFocus, orientation,
    name, form, required, disabled, readOnly, invalid, description, error, id,
  } as Parameters<typeof useListboxInternals<V>>[0])
  const text = listboxLabels(environment.locale, labels)
  const { root, control: { autoFocus, ...control } } = splitRootProps(rest)
  const own = listbox.getListboxProps()
  const listRef = useMergedRefs(own.ref, ref)
  // React focuses `autoFocus` on form elements only; the list is not one.
  useEffect(() => {
    if (autoFocus) core.listRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div
      {...root}
      id={id}
      data-hz="listbox"
      data-orientation={orientation}
      data-multiple={multiple ? '' : undefined}
      data-invalid={listbox.invalid ? '' : undefined}
      data-disabled={disabled ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
    >
      <span data-slot="label" {...listbox.getLabelProps()}>
        {label}
        <RequiredMark required={required} text={text.required} />
      </span>
      <div data-slot="control">
        <ListboxOptionsView
          listProps={{ ...mergeProps(control, { ...own, ref: undefined, 'aria-describedby': joinIds(own['aria-describedby'], control['aria-describedby']) }), id: own.id, ref: listRef }}
          nodes={listbox.nodes}
          getOptionProps={listbox.getOptionProps}
        />
        <div data-slot="status" role="status">{listbox.status === 'loading' ? text.loading : listbox.status === 'empty' ? text.empty : null}</div>
        <input data-slot="input" {...listbox.getInputProps()} />
        {listbox.hiddenInputs.map((entry) => <input key={entry.value} {...entry} />)}
      </div>
      <FieldMessages error={listbox.error} description={description} errorProps={listbox.getErrorProps()} descriptionProps={listbox.getDescriptionProps()} />
    </div>
  )
}
