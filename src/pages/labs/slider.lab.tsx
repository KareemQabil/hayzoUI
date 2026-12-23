import { formatNumber } from '@hayzo/arabic/number'
import { useExperience } from '@hayzo/react'
import { RangeSlider, Slider } from '@hayzo/react/components/slider'

function SliderLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  return (
    <div style={{ display: 'grid', gap: 32, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', alignItems: 'start' }}>
      <Slider label={t('مستوى الصوت', 'Volume')} defaultValue={40} />
      <RangeSlider label={t('السعر', 'Price')} min={0} max={5000} step={50} defaultValue={[750, 3200]} formatValue={(value, numerals) => `${formatNumber(value, { numerals })} ${t('ج.م', 'EGP')}`} description={t('الأسعار شاملة الضريبة.', 'Prices include tax.')} />
      <Slider label={t('نسبة الخصم', 'Discount')} max={50} step={5} defaultValue={15} marks={[0, 10, 25, 50].map((value) => ({ value, label: ar ? `${formatNumber(value, { numerals: 'arab' })}٪` : `${value}%` }))} formatValue={(value, numerals) => formatNumber(value, { numerals, percent: true })} />
      <Slider label={t('درجة حرارة المخزن', 'Store temperature')} min={-20} max={20} step={0.5} defaultValue={-4.5} error={t('أدفأ مما يسمح به هذا الصنف.', 'Warmer than this item allows.')} />
      <Slider label={t('الإضاءة', 'Lighting')} disabled defaultValue={70} />
      <Slider label={t('توازن السماعتين', 'Speaker balance')} contentDirection="ltr" min={-50} max={50} defaultValue={0} marks={[{ value: -50, label: 'L' }, { value: 0 }, { value: 50, label: 'R' }]} showValue={false} />
      <div style={{ display: 'flex', gap: 48 }}>
        <Slider orientation="vertical" label={t('الارتفاع', 'Height')} defaultValue={30} marks={[{ value: 0, label: t('أرض', 'Floor') }, { value: 100, label: t('سقف', 'Ceiling') }]} />
        <RangeSlider orientation="vertical" label={t('الأدوار', 'Floors')} min={1} max={12} defaultValue={[3, 8]} />
      </div>
    </div>
  )
}

export const lab = { id: 'slider', title: { ar: 'منزلق', en: 'Slider' }, component: SliderLab }
