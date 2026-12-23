/**
 * F3 molecule: Breadcrumb — atomic.breadcrumb@0.1.0. Contract: ./contract.ts (BREADCRUMB_CONTRACT).
 * The path from the root to the current page: a named `<nav>` around an ordered list of links. The last item is the
 * current page. A long path can hide its middle behind one button that opens it in place.
 */
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { pickLabels } from '../../internal/locale'
import { useMergedRefs, type RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/breadcrumb/breadcrumb.css'
import { Chevron, content } from '../../internal/nav-kit'

export interface BreadcrumbItem {
  /** Default: the position and the address. */
  key?: string
  label: ReactNode
  /** Without an address the item is plain text. The last item is the current page and is never a link. */
  href?: string
  /** Decorative. */
  icon?: ReactNode
}

/** Internal strings of Breadcrumb. Override any of them through `labels`. */
export const BREADCRUMB_LABELS = {
  ar: { navigation: 'مسار التنقل', expand: 'إظهار المستويات المخفية' },
  en: { navigation: 'Breadcrumb', expand: 'Show hidden levels' },
}
export type BreadcrumbLabels = (typeof BREADCRUMB_LABELS)['ar']

export interface BreadcrumbLinkProps {
  href: string
  'data-slot': 'link'
  children: ReactNode
}

interface BreadcrumbOwnProps {
  /** From the root to the current page. A string is an item without an address. */
  items: readonly (string | BreadcrumbItem)[]
  /** Hides the middle when there are more items than this: the first item and the last `maxItems - 1` stay. At least 2. */
  maxItems?: number
  /** Default: a chevron that points along the path in the direction of the interface. */
  separator?: ReactNode
  /** For a router: `renderLink={({ href, ...link }) => <Link to={href} {...link} />}`. */
  renderLink?: (link: BreadcrumbLinkProps, item: BreadcrumbItem) => ReactNode
  labels?: Partial<BreadcrumbLabels>
  ref?: Ref<HTMLElement>
}
export type BreadcrumbProps = BreadcrumbOwnProps & RootDomProps<'nav', BreadcrumbOwnProps>

export function Breadcrumb({ items, maxItems, separator, renderLink, labels, ref, ...rest }: BreadcrumbProps) {
  const { locale, direction } = useExperience()
  const text = { ...pickLabels(locale, BREADCRUMB_LABELS), ...labels }
  const [expanded, setExpanded] = useState(false)
  const own = useRef<HTMLElement>(null)
  const merged = useMergedRefs(own, ref)
  const revealed = useRef(false)

  const path = items.map((item): BreadcrumbItem => (typeof item === 'string' ? { label: item } : item))
  const keep = Math.max(2, Math.trunc(maxItems ?? path.length)) || path.length
  // Hiding a single item would replace it with a button of the same size: only two or more are worth a button.
  const hidden = !expanded && path.length > keep + 1 ? path.length - keep : 0
  const isHidden = (index: number) => index >= 1 && index <= hidden

  // The button that was pressed is gone: focus goes to the first link it revealed, not to the top of the page.
  useEffect(() => {
    if (!revealed.current) return
    revealed.current = false
    const first = own.current?.querySelectorAll<HTMLElement>("[data-slot='item']")[1]
    ;(first?.querySelector<HTMLElement>('a[href], button') ?? first)?.focus()
  }, [expanded])

  const divider = <span data-slot="separator" aria-hidden="true">{separator ?? <Chevron slot="separator-icon" point={direction === 'rtl' ? 'left' : 'right'} />}</span>
  return (
    <nav {...rest} ref={merged} data-hz="breadcrumb" aria-label={rest['aria-label'] ?? text.navigation}>
      <ol data-slot="list" role="list">
        {path.map((item, index) => {
          if (isHidden(index)) {
            return index === 1 ? (
              <li key="hz-hidden" data-slot="item">
                {divider}
                <button data-slot="expand" type="button" aria-expanded={false} aria-label={text.expand} onClick={() => { revealed.current = true; setExpanded(true) }}>…</button>
              </li>
            ) : null
          }
          const current = index === path.length - 1
          const inner = (
            <>
              {item.icon ? <span data-slot="icon" aria-hidden="true">{item.icon}</span> : null}
              <span data-slot="label">{content(item.label)}</span>
            </>
          )
          const link: BreadcrumbLinkProps | null = item.href !== undefined && !current ? { href: item.href, 'data-slot': 'link', children: inner } : null
          return (
            // Focusable by script only, for a revealed level that has no address.
            <li key={item.key ?? `${index}:${item.href ?? ''}`} data-slot="item" tabIndex={expanded && index === 1 && !link ? -1 : undefined}>
              {index > 0 ? divider : null}
              {link ? (renderLink ? renderLink(link, item) : <a {...link} />) : <span data-slot={current ? 'current' : 'text'} aria-current={current ? 'page' : undefined}>{inner}</span>}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
