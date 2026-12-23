import { useExperience } from '@hayzo/react'
import { Icon, ICON_NAMES, ICONS } from '@hayzo/react/components/icon'
import { Text } from '@hayzo/react/components/text'

function IconLab() {
  const ar = useExperience().locale.startsWith('ar')
  const t = (a: string, e: string) => (ar ? a : e)
  return (
    <div style={{ display: 'grid', gap: 24, inlineSize: '100%' }}>
      <Text as="div">
        {t('التالي ', 'Next ')}<Icon name="chevron-end" />{t(' · تراجع ', ' · Undo ')}<Icon name="undo" />{t(' · بحث ', ' · Search ')}<Icon name="search" />{t(' · مقفل ', ' · Locked ')}<Icon name="lock" label={t('مقفل', 'Locked')} />
      </Text>
      <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 16 }}>
        <Icon name="receipt" size="sm" /><Icon name="receipt" size="md" /><Icon name="receipt" size="lg" />
        <Icon name="settings" size="sm" /><Icon name="settings" size="md" /><Icon name="settings" size="lg" />
        <Icon size="lg" mirror="auto"><path d="M3.5 6.5h11L20.5 12l-6 5.5h-11z" /></Icon>
      </p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: 8 }}>
        {ICON_NAMES.map((name) => (
          <li key={name} title={ICONS[name].reason} style={{ display: 'grid', justifyItems: 'center', gap: 6, padding: 12, border: '1px solid color-mix(in srgb, currentColor 15%, transparent)', borderRadius: 8 }}>
            <Icon name={name} width="28" height="28" style={{ inlineSize: 28, blockSize: 28 }} />
            <code dir="ltr" style={{ fontSize: 12 }}>{name}</code>
            <small>{ICONS[name].mirror === 'auto' ? t('تنعكس', 'mirrors') : t('ثابتة', 'fixed')}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}

export const lab = { id: 'icon', title: { ar: 'الأيقونات', en: 'Icons' }, component: IconLab }
