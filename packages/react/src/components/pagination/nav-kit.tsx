/**
 * Shared pieces of the navigation family (pagination, breadcrumb, accordion, segmented control, stepper, slider, tree
 * view). Internal: nothing here is exported from the package. It lives in this folder because the family has no folder
 * of its own; its natural home is `src/internal/`.
 */
import type { ReactNode } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { labelLanguage, type LabelLanguage } from '../../internal/locale'
import { MixedText } from '../../internal/mixed-text'
import { directionOf, useListboxEnvironment, type ListboxDirection } from '../listbox/environment'

export { joinIds, splitRootProps } from '../listbox/root-props'

export type NavigationDirection = ListboxDirection

/** What a hook of this family needs to know about the interface. All optional: the scope answers, or Arabic (`ar-EG`). */
export interface NavigationEnvironmentOptions {
  /** Language of the built-in strings. Default: the scope's locale, or `ar-EG` without a scope. */
  locale?: string
  /** Digits of everything displayed. Default: the scope's; without a scope `arab` for ar-EG and ar-SA, else `latn`. */
  numerals?: DisplayNumerals
  /** Default: the scope's direction; without a scope, the direction of the element on the page. */
  direction?: NavigationDirection
}

export interface NavigationEnvironment {
  locale: string
  language: LabelLanguage
  numerals: DisplayNumerals
  /** The stated direction, or the one of the element an event happened on. */
  directionAt: (element: Element) => NavigationDirection
  /** For what is drawn before there is an element (chevrons). Without a scope or an option it follows the language. */
  drawn: NavigationDirection
}

export function useNavigationEnvironment(options: NavigationEnvironmentOptions): NavigationEnvironment {
  const { locale, numerals, direction } = useListboxEnvironment(options)
  const language = labelLanguage(locale)
  return { locale, language, numerals, directionAt: (element) => direction ?? directionOf(element), drawn: direction ?? (language === 'ar' ? 'rtl' : 'ltr') }
}

/** Text a developer passed: a string may mix scripts and is isolated run by run; a node is rendered as given. */
export function content(node: ReactNode): ReactNode {
  return typeof node === 'string' ? <MixedText text={node} /> : node
}

const CHEVRONS = { left: 'M10 3 5 8l5 5', right: 'M6 3l5 5-5 5', down: 'M3 6l5 5 5-5' } as const

/** The path is chosen from the direction, never flipped by CSS: a nested scope of another direction stays right. */
export function Chevron({ point, slot }: { point: keyof typeof CHEVRONS; slot: string }) {
  return (
    <svg data-slot={slot} aria-hidden="true" focusable="false" width="1em" height="1em" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={CHEVRONS[point]} />
    </svg>
  )
}

/** The page's direction as `directionOf` reads it, for hooks that only need it in an event. */
export { directionOf }
