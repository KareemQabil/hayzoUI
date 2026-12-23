/**
 * F3 molecule: Accordion — atomic.accordion@0.1.0. Contract: ./contract.ts (ACCORDION_CONTRACT).
 * Sections with a heading that opens and closes them, one at a time or several. Behaviour: `useAccordion`.
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/accordion/accordion.css'
import { Chevron, content } from '../../internal/nav-kit'
import { useAccordion, type AccordionMultipleOptions, type AccordionSingleOptions } from './use-accordion'

export interface AccordionItem {
  value: string
  label: ReactNode
  /** A second line inside the header button. */
  description?: ReactNode
  content: ReactNode
  /** Beside the header button, at the inline end: a badge, a menu. It may hold controls of its own. */
  extra?: ReactNode
  disabled?: boolean
}

interface AccordionBaseProps {
  items: readonly AccordionItem[]
  /** The open section may be closed. Default true. */
  collapsible?: boolean
  /** Level of the headings in the page outline. Default 3. */
  headingLevel?: 2 | 3 | 4 | 5 | 6
  /** `outline` (default) frames the group; `plain` only divides the sections. */
  variant?: 'outline' | 'plain'
  id?: string
  ref?: Ref<HTMLDivElement>
}
type AccordionOwn = AccordionBaseProps & (AccordionSingleOptions | AccordionMultipleOptions)
export type AccordionProps = AccordionOwn & RootDomProps<'div', AccordionBaseProps & AccordionMultipleOptions>

export function Accordion(props: AccordionProps) {
  const { items, collapsible: _c, headingLevel = 3, variant = 'outline', id, multiple, value: _v, defaultValue: _d, onValueChange: _o, ref, ...rest } = props
  useExperience()
  const { sections, getTriggerProps, getPanelProps } = useAccordion(props)
  const Heading = `h${headingLevel}` as const
  return (
    <div {...rest} ref={ref} id={id} data-hz="accordion" data-variant={variant} data-multiple={multiple ? '' : undefined}>
      {items.map((item, index) => (
        <div key={item.value} data-slot="item" data-state={sections[index]?.open ? 'open' : 'closed'} data-disabled={item.disabled ? '' : undefined}>
          <div data-slot="header">
            <Heading data-slot="heading">
              <button {...getTriggerProps(item.value)} data-slot="trigger">
                <span data-slot="text">
                  <span data-slot="label">{content(item.label)}</span>
                  {item.description ? <span data-slot="description">{content(item.description)}</span> : null}
                </span>
                <Chevron slot="indicator" point="down" />
              </button>
            </Heading>
            {item.extra ? <div data-slot="extra">{item.extra}</div> : null}
          </div>
          <div {...getPanelProps(item.value)} data-slot="panel">{item.content}</div>
        </div>
      ))}
    </div>
  )
}
