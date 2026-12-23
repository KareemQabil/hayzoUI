/**
 * F3 atom: Separator — atomic.separator@0.1.0. Contract: ./contract.ts (SEPARATOR_CONTRACT).
 * A line between two groups of content, optionally with a short label. No behaviour of its own: semantics and
 * data-* hooks only; the line, colours and sizes come from separator.css through component tokens.
 *
 * Root passthrough: the <div> is root and primary element — `ref`, `className`, `style`, `id`, `data-*` and other
 * DOM attributes reach it; its own role, ARIA and data-* hooks are written last.
 */
import { useId, type ReactNode, type Ref } from 'react'
import { MixedText } from '../../internal/mixed-text'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/separator/separator.css'

export type SeparatorOrientation = 'horizontal' | 'vertical'

interface SeparatorOwnProps {
  /** `horizontal` (default) divides stacked content; `vertical` divides content laid out in a row. */
  orientation?: SeparatorOrientation
  /** Short text shown in the middle of the line. A string may mix scripts; it is bidi-isolated for you. */
  label?: ReactNode
  /** Purely visual: hidden from assistive technology as a separator (role="none"). Default false. */
  decorative?: boolean
  ref?: Ref<HTMLDivElement>
}

export type SeparatorProps = SeparatorOwnProps & RootDomProps<'div', SeparatorOwnProps>

export function Separator({ orientation = 'horizontal', label, decorative = false, ref, ...rest }: SeparatorProps) {
  useExperience() // must render inside a scope: direction and tokens come from it, never from a prop
  const labelId = `hz-${useId().replace(/:/g, '')}-label`
  const labelled = label !== undefined && label !== null && label !== false && label !== ''
  return (
    <div
      {...rest}
      ref={ref}
      data-hz="separator"
      data-orientation={orientation}
      data-labelled={labelled ? '' : undefined}
      role={decorative ? 'none' : 'separator'}
      aria-orientation={!decorative && orientation === 'vertical' ? 'vertical' : undefined}
      // A caller's aria-labelledby (an external name for a plain line) is kept when the component writes none.
      aria-labelledby={!decorative && labelled ? labelId : rest['aria-labelledby']}
    >
      {labelled ? (
        <span data-slot="label" id={labelId}>
          {typeof label === 'string' ? <MixedText text={label} /> : label}
        </span>
      ) : null}
    </div>
  )
}
