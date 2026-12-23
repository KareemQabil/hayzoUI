/**
 * F1 platform adapter: a portal that keeps the experience scope.
 *
 * A panel portaled into document.body leaves the <ExperienceScope> element, so it would lose the scope's dir, lang,
 * numerals, density, motion and CSS variables. `useScopeSnapshot` reads the nearest `[data-hz-experience]` ancestor
 * of a render point when the overlay opens; `ScopedPortal` wraps the portaled content in an element carrying copies
 * of them. The wrapper itself carries data-hz-experience, so an overlay opened from inside a portal finds it as its
 * scope (nesting works). The React context needs nothing: it flows through portals on its own.
 *
 * This module imports no CSS. The wrapper is `display: contents` through an inline style, so it never creates a box
 * whatever recipes are loaded.
 *
 * Limits: the snapshot is taken once per open (a selection change while open is not followed); only inline custom
 * properties are copied.
 */
import { useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { readExperienceScope, type ExperienceScopeSnapshot } from '../behavior/overlay/layers'
import { useExperience } from './experience'

export type { ExperienceScopeSnapshot }

/** Snapshot of the experience scope around `ref`, taken when `open` becomes true; null while closed or not yet read. */
export function useScopeSnapshot(ref: RefObject<Element | null>, open: boolean): ExperienceScopeSnapshot | null {
  const { direction, locale } = useExperience()
  const [snapshot, setSnapshot] = useState<ExperienceScopeSnapshot | null>(null)
  useLayoutEffect(() => {
    setSnapshot(open ? (readExperienceScope(ref.current) ?? { attributes: { dir: direction, lang: locale }, variables: {} }) : null)
  }, [open, ref, direction, locale])
  return open ? snapshot : null
}

export interface ScopedPortalProps {
  snapshot: ExperienceScopeSnapshot
  children: ReactNode
  /** Where to portal. Default: document.body. */
  container?: Element | null
}

/** Portal (into document.body by default), wrapped in an element that re-creates the captured experience scope. */
export function ScopedPortal({ snapshot, children, container }: ScopedPortalProps) {
  return createPortal(
    <div data-hz-portal="" {...snapshot.attributes} style={{ display: 'contents', ...snapshot.variables } as CSSProperties}>
      {children}
    </div>,
    container ?? document.body,
  )
}
