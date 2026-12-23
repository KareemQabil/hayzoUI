/**
 * What a numeric field needs to know about where it is: language, direction and display numerals.
 *
 * Inside an ExperienceScope it comes from the scope. A hook used on a bare `<input>` in a shadcn / MUI / Ant Design
 * app has no scope, so every fact can be passed as an option and otherwise falls back to the default experience
 * (Arabic, `ar-EG`). `useExperience` throws outside a scope; the hook inside it (`useContext`) has already run by
 * then, so catching the error keeps the hook order the same on every render.
 */
import type { NumberNumerals } from '@hayzo/arabic/number'
import { displayNumerals, isArabicLocale, labelLanguage, type LabelLanguage } from '../../internal/locale'
import { useExperience, type ExperienceValue } from '../../platform/experience'

export interface NumericEnvironmentOptions {
  /** Default: the scope's locale, or `ar-EG` without a scope. Decides the language of messages and labels. */
  locale?: string
  /** Digits the value is displayed in. Default: the scope's; without a scope `arab` for ar-EG / ar-SA, else `latn`. Typing accepts all three. */
  numerals?: NumberNumerals
  /** Interface direction, used only to align the number. Default: the scope's, or the direction of `locale`. */
  direction?: 'rtl' | 'ltr'
}

export interface NumericEnvironment {
  locale: string
  language: LabelLanguage
  numerals: NumberNumerals
  /** The same preference in the two systems the message catalogue can write. */
  messageNumerals: 'latn' | 'arab'
  /** Physical, because the number's own direction is always left to right: the side of the interface's line start. */
  align: 'left' | 'right' | 'center'
  currency: string | undefined
  inScope: boolean
}

export function useOptionalExperience(): ExperienceValue | null {
  try {
    return useExperience()
  } catch {
    return null
  }
}

const SYSTEMS: readonly string[] = ['latn', 'arab', 'arabext'] satisfies NumberNumerals[]

export function useNumericEnvironment(options: NumericEnvironmentOptions): NumericEnvironment {
  const scope = useOptionalExperience()
  const locale = options.locale ?? scope?.locale ?? 'ar-EG'
  const system = scope?.numberingSystem ?? (/^ar[-_](eg|sa)$/i.test(locale) ? 'arab' : 'latn')
  const numerals = options.numerals ?? (SYSTEMS.includes(system) ? (system as NumberNumerals) : 'latn')
  const direction = options.direction ?? scope?.direction ?? (isArabicLocale(locale) ? 'rtl' : 'ltr')
  return {
    locale,
    language: labelLanguage(locale),
    numerals,
    messageNumerals: displayNumerals({ numberingSystem: numerals }),
    align: direction === 'rtl' && scope?.mixedScriptAlignment !== 'content' ? 'right' : 'left',
    currency: scope?.defaultCurrency,
    inScope: scope !== null,
  }
}
