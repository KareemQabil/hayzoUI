/**
 * SearchField — atomic.search-field@0.1.0. Contract: ./contract.ts. Behaviour: useSearchField; style: search-field.css.
 *
 *   <SearchField label="بحث في الأصناف" onSearch={run} resultCount={rows.length} />
 *
 * Root passthrough: `ref` → the <input>; `className`, `style`, `id`, `data-*` → the root; every other attribute
 * (`name`, `autoFocus`, `maxLength`, `aria-*`, `onFocus`, …) → the <input>.
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { pickLabels } from '../../internal/locale'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/search-field/search-field.css'
import { FieldShell, splitRest } from '../phone-field/field-kit'
import { SEARCH_FIELD_LABELS, useSearchField, type SearchFieldLabels, type UseSearchFieldOptions } from './use-search-field'

interface SearchFieldOwnProps extends Omit<UseSearchFieldOptions, 'locale' | 'numerals'> {
  label: ReactNode
  /** Keep the label for assistive technology only. The magnifier shows sighted people what the field is. */
  hideLabel?: boolean
  ref?: Ref<HTMLInputElement>
}

export type SearchFieldProps = SearchFieldOwnProps & RootDomProps<'input', SearchFieldOwnProps>

export function SearchField({ label, hideLabel, value, defaultValue, onValueChange, onSearch, searchDelay, scheduler, resultCount, loading, placeholder, labels, id, description, error, invalid, required, disabled, readOnly, ref, ...rest }: SearchFieldProps) {
  const { locale } = useExperience()
  const options: UseSearchFieldOptions = { value, defaultValue, onValueChange, onSearch, searchDelay, scheduler, resultCount, loading, placeholder, labels, id, description, error, invalid, required, disabled, readOnly }
  const search = useSearchField(options)
  const text = { ...pickLabels<SearchFieldLabels>(locale, SEARCH_FIELD_LABELS), ...labels }
  const { root, control } = splitRest(rest)
  return (
    <FieldShell name="search-field" id={id} chrome={search} label={label} hideLabel={hideLabel} requiredLabel={text.required} description={description} options={options} root={root} hooks={{ 'data-loading': loading ? '' : undefined }}>
      <div data-slot="control">
        <svg data-slot="icon" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="8.75" cy="8.75" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="m12.75 12.75 4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
        <input {...search.getInputProps({ ...control, ref })} data-slot="input" />
        {search.canClear ? (
          <button {...search.getClearButtonProps()} data-slot="clear">
            <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false">
              <path d="m5.5 5.5 9 9m0-9-9 9" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </button>
        ) : null}
      </div>
      <VisuallyHidden {...search.getStatusProps()} data-slot="status">{search.status}</VisuallyHidden>
    </FieldShell>
  )
}
