/**
 * Link — atomic.link@0.1.0. Contract: ./contract.ts (LINK_CONTRACT).
 *
 *   <Link href="/invoices">الفواتير</Link>
 *   <Link href="https://eta.gov.eg" target="_blank">موقع الضرائب</Link>          // icon, announced, rel="noopener"
 *   <Link href="/invoices" render={(p) => <RouterLink {...p} to="/invoices" />}>الفواتير</Link>
 *
 * Root passthrough: the <a> is root and primary element. With `render`, those same props (ref included) are handed to
 * the caller's element, which must spread them.
 */
import type { ComponentPropsWithRef, ReactElement, ReactNode, Ref } from 'react'
import { listSeparator, pickLabels } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { VisuallyHidden } from '../../internal/visually-hidden'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/link/link.css'
import { Icon } from '../icon/icon'
import { bidiContent, plainText } from '../text/bidi-content'

export const LINK_LABELS = {
  ar: { external: 'رابط خارجي', newTab: 'يفتح في تبويب جديد' },
  en: { external: 'external link', newTab: 'opens in a new tab' },
} as const
export type LinkLabels = { [K in keyof (typeof LINK_LABELS)['ar']]: string }

/** What `render` receives: every prop of the <a>, its `ref`, its content and the data hooks the recipe reads. */
export type LinkRenderProps = ComponentPropsWithRef<'a'>

interface LinkOwnProps {
  href?: string
  /** Text may mix scripts; it is isolated for you, `فاتورة {number}` included. Elements are rendered as given. */
  children: ReactNode
  /** The destination is another site: shows the icon and announces it. `target="_blank"` shows the icon by itself. */
  external?: boolean
  /** `accent` (default), or `neutral` for lists and navigation where every item is a link. */
  tone?: 'accent' | 'neutral'
  /** `always` (default). `hover` only where the position already says it is a link; inside a paragraph keep `always`. */
  underline?: 'always' | 'hover'
  /** Announced as an unavailable link: no address, not focusable, no clicks. */
  disabled?: boolean
  /** Renders a router's link instead of <a>. Spread every prop you are given. */
  render?: (props: LinkRenderProps) => ReactElement
  labels?: Partial<LinkLabels>
  ref?: Ref<HTMLAnchorElement>
}

export type LinkProps = LinkOwnProps & RootDomProps<'a', LinkOwnProps>

export function Link({ href, children, external = false, tone = 'accent', underline = 'always', disabled = false, render, labels, target, rel, onClick, ref, ...rest }: LinkProps) {
  const { locale } = useExperience()
  const text = { ...pickLabels<LinkLabels>(locale, LINK_LABELS), ...labels }
  const newTab = target?.toLowerCase() === '_blank'
  const written = plainText(children)
  const bidi = written ? bidiContent(written) : null
  const notes = [external ? text.external : '', newTab ? text.newTab : ''].filter(Boolean)
  // `noopener` is added to whatever the caller wrote, never in place of it.
  const relation = newTab ? [...new Set([...(rel ?? '').split(/\s+/).filter(Boolean), 'noopener'])].join(' ') : rel

  const props: LinkRenderProps = {
    ...rest,
    ref,
    href: disabled ? undefined : href,
    target: disabled ? undefined : target,
    rel: relation,
    onClick: disabled ? undefined : onClick,
    role: disabled ? 'link' : rest.role,
    'aria-disabled': disabled ? true : rest['aria-disabled'],
    children: (
      <>
        {bidi ? <bdi dir={bidi.dir ?? undefined}>{bidi.content}</bdi> : children}
        {notes.length > 0 ? (
          <>
            <VisuallyHidden>{` (${notes.join(listSeparator(locale))})`}</VisuallyHidden>
            {/* U+2060 (word joiner) keeps the glyph on the line of the last word; a space here would be underlined. */}
            <span data-slot="icon" aria-hidden="true">{'\u2060'}<Icon name="external-link" /></span>
          </>
        ) : null}
      </>
    ),
  }
  const hooks = { 'data-hz': 'link', 'data-tone': tone, 'data-underline': underline, 'data-disabled': disabled ? '' : undefined }
  // A disabled link never reaches the router: its own destination would keep it alive.
  if (render && !disabled) return render({ ...props, ...hooks } as LinkRenderProps)
  return <a {...props} {...hooks} />
}
