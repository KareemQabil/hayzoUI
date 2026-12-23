import { useExperience } from '@hayzo/react'
import { AmountInWords } from '@hayzo/react/components/amount-in-words'
import { money } from '@hayzo/arabic/money'

function AmountInWordsLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (arabic: string, english: string) => (ar ? arabic : english)
  return (
    <div style={{ display: 'grid', gap: 20, inlineSize: '100%', maxInlineSize: 480 }}>
      <AmountInWords amount={money(150050, 'EGP')} />
      <AmountInWords amount={money(115075, 'SAR')} label={t('المبلغ بالحروف:', 'Amount in words:')} closing="wrap" />
      <AmountInWords amount={money(200, 'EGP')} closing />
      <AmountInWords amount={money(98765432199, 'EGP')} label={t('مبلغ طويل:', 'A long amount:')} closing />
      {/* A bilingual invoice: each phrase in its own language and direction. */}
      <div>
        <AmountInWords amount={money(300000, 'SAR')} language="ar" closing="wrap" />
        <AmountInWords amount={money(300000, 'SAR')} language="en" closing />
      </div>
      <AmountInWords amount={money(-1350, 'EGP')} label={t('مرتجع:', 'Return:')} />
      <AmountInWords amount={money(5000, 'KWD')} label={t('عملة بلا صيغ هنا:', 'A currency without word forms here:')} />
    </div>
  )
}

export const lab = { id: 'amount-in-words', title: { ar: 'المبلغ بالحروف', en: 'Amount in words' }, component: AmountInWordsLab }
