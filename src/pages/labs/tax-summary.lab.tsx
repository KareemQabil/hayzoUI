import { useExperience } from '@hayzo/react'
import { TaxSummary } from '@hayzo/react/components/tax-summary'
import { money } from '@hayzo/arabic/money'

function TaxSummaryLab() {
  const { locale, defaultCurrency } = useExperience()
  const ar = locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  const m = (minor: number) => money(minor, defaultCurrency ?? 'EGP')
  const box = { display: 'grid', gap: 8 }
  // The rates below are examples typed into this page, not facts about any country.
  return (
    <div style={{ display: 'grid', gap: 32, inlineSize: '100%', maxInlineSize: 420 }}>
      <div style={box}>
        <strong>{t('السعر قبل الضريبة', 'Price before tax')}</strong>
        <TaxSummary amount={m(10000)} rate={14} />
      </div>
      <div style={box}>
        <strong>{t('السعر شامل الضريبة', 'Price including tax')}</strong>
        <TaxSummary amount={m(9999)} rate="2.5" amountIs="gross" taxLabel={t('ضريبة VAT', 'VAT')} />
      </div>
      <div style={box}>
        <strong>{t('أكثر من نسبة', 'Several rates')}</strong>
        <TaxSummary groups={[{ amount: m(1234550), rate: 14 }, { amount: m(80000), rate: 5 }, { amount: m(1500), rate: null }]} />
      </div>
      <div style={box}>
        <strong>{t('مرتجع', 'A return')}</strong>
        <TaxSummary amount={m(-10000)} rate={14} />
      </div>
      <div style={box}>
        <strong>{t('بلا ضريبة', 'No tax')}</strong>
        <TaxSummary amount={m(10000)} />
      </div>
    </div>
  )
}

export const lab = { id: 'tax-summary', title: { ar: 'ملخص الضريبة', en: 'Tax summary' }, component: TaxSummaryLab }
