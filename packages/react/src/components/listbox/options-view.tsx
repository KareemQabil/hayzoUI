/**
 * The list itself — `role="listbox"` with its options and groups — rendered the same way in Listbox and in the
 * popup of Select. Internal: it is given everything by one of the two hooks.
 */
import type { Ref } from 'react'
import { MixedText } from '../../internal/mixed-text'
import type { ListboxOptionProps } from './core'
import type { ListboxNode, ListboxOptionNode } from './options'

interface OptionsViewProps<V extends string> {
  listProps: { id: string; ref: Ref<HTMLElement> } & Record<string, unknown>
  nodes: readonly ListboxNode<V>[]
  getOptionProps: (value: V) => ListboxOptionProps
}

export function ListboxOptionsView<V extends string>({ listProps, nodes, getOptionProps }: OptionsViewProps<V>) {
  const { ref, ...props } = listProps
  const option = ({ option: { value, label, description }, index }: ListboxOptionNode<V>) => {
    const id = `${listProps.id}-text-${index}`
    return (
      <div key={value} data-slot="option" {...getOptionProps(value)} aria-labelledby={`${id}-label`} aria-describedby={description ? `${id}-description` : undefined}>
        <span data-slot="indicator" aria-hidden="true">
          <svg data-slot="check" viewBox="0 0 16 16" focusable="false">
            <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span data-slot="text">
          <MixedText data-slot="option-label" id={`${id}-label`} text={label} />
          {description ? <MixedText data-slot="option-description" id={`${id}-description`} text={description} /> : null}
        </span>
      </div>
    )
  }
  return (
    <div {...props} ref={ref as Ref<HTMLDivElement>} data-hz="listbox-options">
      {nodes.map((node) =>
        node.kind === 'option' ? (
          option(node)
        ) : (
          <div key={`group-${node.index}`} data-slot="group" role="group" aria-labelledby={`${listProps.id}-group-${node.index}`}>
            <div data-slot="group-label" role="presentation" id={`${listProps.id}-group-${node.index}`}>
              <MixedText text={node.label} />
            </div>
            {node.options.map(option)}
          </div>
        ),
      )}
    </div>
  )
}
