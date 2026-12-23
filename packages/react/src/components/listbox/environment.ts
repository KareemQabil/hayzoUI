/**
 * Language, numerals and direction for the listbox hooks. Inside an ExperienceScope they come from the scope; a hook
 * used in an application without one falls back to the default experience (Arabic, `ar-EG`), and direction is then read
 * from the page itself (the nearest `dir`), because direction is not language.
 */
import type { DisplayNumerals } from '@hayzo/arabic'
import { displayNumerals } from '../../internal/locale'
import { useExperience, type ExperienceValue } from '../../platform/experience'

export type ListboxDirection = 'rtl' | 'ltr'

export interface ListboxEnvironmentOptions {
  /** Default: the scope's locale, or `ar-EG` without a scope. Decides the language of the built-in strings. */
  locale?: string
  /** Digits of the built-in strings. Default: the scope's; without a scope `arab` for ar-EG and ar-SA, else `latn`. */
  numerals?: DisplayNumerals
  /** Default: the scope's, or the direction of the element on the page. Decides horizontal arrows and popup alignment. */
  direction?: ListboxDirection
}

export interface ListboxEnvironment {
  locale: string
  numerals: DisplayNumerals
  /** Undefined without a scope or an option: read it from the element with `directionOf`. */
  direction: ListboxDirection | undefined
}

/** `useExperience` throws outside a scope, after its only hook has run, so catching keeps the hook order the same. */
function useOptionalExperience(): ExperienceValue | null {
  try {
    return useExperience()
  } catch {
    return null
  }
}

export function useListboxEnvironment(options: ListboxEnvironmentOptions): ListboxEnvironment {
  const scope = useOptionalExperience()
  const locale = options.locale ?? scope?.locale ?? 'ar-EG'
  const numerals = options.numerals ?? (scope ? displayNumerals(scope) : /^ar[-_](eg|sa)$/i.test(locale) ? 'arab' : 'latn')
  return { locale, numerals, direction: options.direction ?? scope?.direction }
}

/** The direction an element is laid out in: the nearest explicit `dir`, else the computed style. */
export function directionOf(element: Element | null | undefined): ListboxDirection {
  if (!element) return 'rtl'
  const stated = element.closest('[dir]')?.getAttribute('dir')?.toLowerCase()
  if (stated === 'rtl' || stated === 'ltr') return stated
  return getComputedStyle(element).direction === 'rtl' ? 'rtl' : 'ltr'
}
