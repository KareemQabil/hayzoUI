/**
 * Money as one unit in the scope's language and digits. Internal to the point-of-sale components (OrderLine,
 * OrderSummary, TaxSummary, Receipt), which never format or add an amount themselves.
 */
import type { ComponentPropsWithoutRef } from 'react'
import type { DisplayNumerals } from '@hayzo/arabic'
import { formatMoney, type Money, type MoneyLocale } from '@hayzo/arabic/money'
import { decimal, formatNumber, type DecimalInput } from '@hayzo/arabic/number'
import { displayNumerals, labelLanguage, type LabelLanguage } from '../../internal/locale'
import { useExperience } from '../../platform/experience'

export interface MoneyEnvironment {
  language: LabelLanguage
  locale: MoneyLocale
  numerals: DisplayNumerals
}

export function useMoneyEnvironment(): MoneyEnvironment {
  const context = useExperience()
  const language = labelLanguage(context.locale)
  // An amount is written the same way in every Arabic locale the money module supports, so another one reads ar-EG.
  return { language, locale: language === 'en' ? 'en-US' : /^ar[-_]sa$/i.test(context.locale) ? 'ar-SA' : 'ar-EG', numerals: displayNumerals(context) }
}

export function Amount({ value, symbol = 'symbol', ...rest }: { value: Money; symbol?: 'symbol' | 'none' } & Omit<ComponentPropsWithoutRef<'bdi'>, 'dir' | 'children'>) {
  const { language, locale, numerals } = useMoneyEnvironment()
  return (
    <bdi {...rest} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {formatMoney(value, { locale, numerals, symbol })}
    </bdi>
  )
}

/** A quantity and its unit. The minus of a returned item stays on the side where the amounts beside it have theirs. */
export function Quantity({ value, unit }: { value: DecimalInput; unit?: string | undefined }) {
  const { language, numerals } = useMoneyEnvironment()
  return (
    <bdi>
      <bdi dir={language === 'ar' && numerals === 'arab' ? 'rtl' : 'ltr'}>{formatNumber(decimal(value), { numerals })}</bdi>
      {unit ? `\u00a0${unit}` : null}
    </bdi>
  )
}
