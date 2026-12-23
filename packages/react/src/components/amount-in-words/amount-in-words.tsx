/**
 * AmountInWords — atomic.amount-in-words@0.1.0. Contract: ./contract.ts. An amount written out (التفقيط).
 *
 *   <AmountInWords amount={money(150050, 'EGP')} />     ألف وخمسمائة جنيه مصري وخمسون قرشًا
 *
 * The grammar is `amountInWords` of @hayzo/arabic/money; this file only places the text and its language.
 */
import type { ReactNode, Ref } from 'react'
import { MoneyError, amountInWords, type AmountInWordsOptions, type Money } from '@hayzo/arabic/money'
import { labelLanguage, type LabelLanguage } from '../../internal/locale'
import type { RootDomProps } from '../../internal/props'
import { useExperience } from '../../platform/experience'
import '@hayzo/styles/recipes/layer.css'
import '@hayzo/styles/components/amount-in-words/amount-in-words.css'

interface AmountInWordsOwnProps extends Omit<AmountInWordsOptions, 'locale'> {
  /** `null` is no amount: nothing is rendered. */
  amount: Money | null | undefined
  /** Written before the words («المبلغ بالحروف»). */
  label?: ReactNode
  /** Language of the words. Default: the scope's. A bilingual invoice shows two, one of each. */
  language?: LabelLanguage
  /** Shown when the amount cannot be put in words: a currency without word forms here, or an amount beyond 999 trillion. */
  fallback?: ReactNode
  ref?: Ref<HTMLParagraphElement>
}
export type AmountInWordsProps = AmountInWordsOwnProps & RootDomProps<'p', AmountInWordsOwnProps>

const UNAVAILABLE = { ar: 'لا تتوفر كتابة هذا المبلغ بالحروف', en: 'This amount is not available in words' }
const reported = new Set<string>()

/** The words, or the reason there are none. Only the two "cannot be said" errors are caught; misuse still throws. */
function write(amount: Money, options: AmountInWordsOptions): string | null {
  try {
    return amountInWords(amount, options)
  } catch (error) {
    if (!(error instanceof MoneyError) || (error.code !== 'words-unsupported-currency' && error.code !== 'words-out-of-range')) throw error
    if (!reported.has(error.message)) {
      reported.add(error.message)
      console.warn(`[hz] AmountInWords: ${error.message}`)
    }
    return null
  }
}

export function AmountInWords({ amount, label, language, fallback, closing, currencyName, explicitTwo, nouns, hundred, hundreds, billion, tanween, and, ref, ...rest }: AmountInWordsProps) {
  const scope = labelLanguage(useExperience().locale)
  if (!amount) return null
  const locale = language ?? scope
  const options: AmountInWordsOptions = { locale }
  // Only what was stated: the module's own defaults hold for the rest.
  for (const [key, value] of Object.entries({ closing, currencyName, explicitTwo, nouns, hundred, hundreds, billion, tanween, and })) if (value !== undefined) Object.assign(options, { [key]: value })
  const words = write(amount, options)
  return (
    <p {...rest} ref={ref} data-hz="amount-in-words" data-unavailable={words === null ? '' : undefined}>
      {label ? <span data-slot="label">{label} </span> : null}
      {words === null ? (
        <span data-slot="words">{fallback ?? UNAVAILABLE[scope]}</span>
      ) : (
        <bdi data-slot="words" lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
          {words}
        </bdi>
      )}
    </p>
  )
}
