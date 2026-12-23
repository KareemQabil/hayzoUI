/**
 * useAccordion — which sections are open (the disclosure engine of @hayzo/headless) with prop-getters for any button.
 *
 *   const { sections, getTriggerProps, getPanelProps } = useAccordion({ items: ['shipping', 'returns'] })
 *   <button {...getTriggerProps('shipping')}>الشحن</button> <div {...getPanelProps('shipping')}>…</div>
 */
import { useId, useReducer, useRef, type KeyboardEvent } from 'react'
import { disclosureItems, disclosureKeyTarget, disclosureReducer, type DisclosureItem } from '@hayzo/headless/disclosure'
import { keyInputFromEvent } from '@hayzo/headless/keyboard'
import { useControllableState } from '../../platform/controllable'

interface AccordionBaseOptions {
  items: readonly (string | { value: string; disabled?: boolean })[]
  /** The open section may be closed. Default true. With false one section stays open once one was opened. */
  collapsible?: boolean
  /** Base id. A trigger is `<id>-trigger-<n>`, its panel `<id>-panel-<n>`. */
  id?: string
}
export interface AccordionSingleOptions {
  multiple?: false
  /** The open section; `null` is none and is controlled. */
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (value: string | null) => void
}
export interface AccordionMultipleOptions {
  multiple: true
  value?: readonly string[]
  defaultValue?: readonly string[]
  /** In the order the sections were opened. */
  onValueChange?: (value: string[]) => void
}
export type UseAccordionOptions = AccordionBaseOptions & (AccordionSingleOptions | AccordionMultipleOptions)

export interface AccordionTriggerProps {
  type: 'button'
  id: string
  disabled: boolean
  'aria-expanded': boolean
  'aria-controls': string
  'aria-disabled'?: true
  onClick: () => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
  ref: (node: HTMLElement | null) => void
}

export interface AccordionPanelProps {
  id: string
  role?: 'region'
  'aria-labelledby'?: string
  hidden: boolean
}

export interface AccordionState {
  /** Per section: open, disabled, and `locked` (open and not allowed to close). */
  sections: readonly DisclosureItem[]
  toggle: (value: string) => void
  getTriggerProps: (value: string) => AccordionTriggerProps
  getPanelProps: (value: string) => AccordionPanelProps
}

/** More landmarks than this drown the page's own (APG). */
const MAX_REGIONS = 6

export function useAccordion(options: UseAccordionOptions): AccordionState {
  const { items, collapsible, id } = options
  const auto = `hz-${useId().replace(/:/g, '')}`
  const base = id ?? auto
  const keys = items.map((item) => (typeof item === 'string' ? item : item.value))
  const disabled = items.flatMap((item) => (typeof item !== 'string' && item.disabled ? [item.value] : []))
  const rules = { multiple: options.multiple === true, collapsible, disabled }
  const nodes = useRef(new Map<string, HTMLElement>())

  // The single form speaks of one value, the engine of a list. The parent's value itself is what is compared, so a
  // list written inline does not look like a new one: `emit` below only runs for a user's change.
  const listOf = (value: string | null | readonly string[] | undefined): readonly string[] | undefined => (value === undefined ? undefined : value === null ? [] : typeof value === 'string' ? [value] : value)
  const [open, setOpen] = useControllableState<readonly string[]>(listOf(options.value), listOf(options.defaultValue) ?? [], (next) => {
    if (options.multiple) options.onValueChange?.([...next])
    else options.onValueChange?.(next[0] ?? null)
  })

  // Two toggles before the next render: the second starts from what the first left, not from what is still on screen.
  const latest = useRef(open)
  latest.current = open
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const toggle = (value: string) => {
    const next = disclosureReducer(latest.current, { type: 'toggle', key: value }, rules)
    if (next === latest.current) return
    latest.current = next
    setOpen(next, undefined)
    redraw() // A controlled parent that says no: the next toggle starts from its value again.
  }
  const sections = disclosureItems(open, keys, rules)
  const at = (value: string) => keys.indexOf(value)

  return {
    sections,
    toggle,
    getTriggerProps: (value) => {
      const section = sections[at(value)]
      return {
        type: 'button',
        id: `${base}-trigger-${at(value)}`,
        disabled: section?.disabled ?? false,
        'aria-expanded': section?.open ?? false,
        'aria-controls': `${base}-panel-${at(value)}`,
        'aria-disabled': section?.locked ? true : undefined,
        onClick: () => toggle(value),
        onKeyDown: (event) => {
          const target = disclosureKeyTarget(keyInputFromEvent(event), keys, value, rules)
          if (target === null) return
          event.preventDefault()
          nodes.current.get(target)?.focus()
        },
        ref: (node) => {
          if (node) nodes.current.set(value, node)
          else nodes.current.delete(value)
        },
      }
    },
    getPanelProps: (value) => ({
      id: `${base}-panel-${at(value)}`,
      ...(keys.length <= MAX_REGIONS ? { role: 'region', 'aria-labelledby': `${base}-trigger-${at(value)}` } : null),
      hidden: !(sections[at(value)]?.open ?? false),
    }),
  }
}
