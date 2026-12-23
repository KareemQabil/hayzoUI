/**
 * Icon — atomic.icon@0.1.0. Contract: ./contract.ts (ICON_CONTRACT). Glyphs and mirroring rules: ./icons.ts.
 *
 *   <Icon name="chevron-end" />                 // decorative; points left in RTL, right in LTR
 *   <Icon name="lock" label="مقفل" />           // role="img" with that name
 *   <Icon mirror="auto"><path d="…" /></Icon>   // your own drawing on the 24 grid
 *
 * The flip is a `transform` attribute on the inner <g>, taken from the scope's direction: no stylesheet is needed for
 * it, and CSS `transform` on the <svg> stays free for the caller (a rotating chevron, for example).
 */
import type { ReactNode, Ref } from 'react'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/icon/icon.css'
import { ICONS, type IconMirror, type IconName } from './icons'

interface IconOwnProps {
  /** An icon of the set. Leave it out and pass `children` to draw your own. */
  name?: IconName
  /** SVG content on a 24 × 24 grid, drawn for a left-to-right interface. Used when there is no `name`. */
  children?: ReactNode
  /** Says what the icon means when nothing beside it does. Without it the icon is hidden from assistive technology. */
  label?: string
  /** Default: 1.25 × the text beside it. `sm`, `md` and `lg` are fixed by the context. */
  size?: 'sm' | 'md' | 'lg'
  /** Whether the drawing flips in RTL. Default: the rule of the named icon; `never` for your own drawing. */
  mirror?: IconMirror
  ref?: Ref<SVGSVGElement>
}

export type IconProps = IconOwnProps & RootDomProps<'svg', IconOwnProps>

export function Icon({ name, children, label, size, mirror, ref, ...rest }: IconProps) {
  const { direction } = useExperience()
  // A name that came from data may be unknown at runtime: an empty box, not a crash.
  const glyph = name !== undefined && Object.hasOwn(ICONS, name) ? ICONS[name] : undefined
  const rule = mirror ?? glyph?.mirror ?? 'never'
  const labelled = label !== undefined && label.trim() !== ''
  // `aria-label` and `aria-labelledby` are the ARIA way to say the same thing: they name the icon too.
  const spoken = labelled ? label : rest['aria-label']
  const named = Boolean(spoken?.trim()) || Boolean(rest['aria-labelledby'])
  return (
    <svg
      viewBox="0 0 24 24"
      width="1.25em"
      height="1.25em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
      ref={ref}
      focusable="false"
      data-hz="icon"
      data-icon={name}
      data-size={size}
      data-mirror={rule}
      role={named ? (rest.role ?? 'img') : undefined}
      aria-label={named ? spoken : undefined}
      aria-hidden={named ? undefined : true}
    >
      <g transform={rule === 'auto' && direction === 'rtl' ? 'matrix(-1 0 0 1 24 0)' : undefined}>
        {glyph ? (
          <>
            {glyph.d ? <path d={glyph.d} /> : null}
            {glyph.dots ? <path d={glyph.dots} fill="currentColor" strokeWidth={0.5} /> : null}
          </>
        ) : (
          children
        )}
      </g>
    </svg>
  )
}
