/** The amount typed in the hero, written in three digit systems. Each strip slides over the last until one value is left. */
import { formatNumber, type DecimalInput, type NumberNumerals } from '@hayzo/arabic/number'
import { useSite, type Bi } from '../prefs'
import { T } from '../ui/text'

const WAYS: readonly { numerals: NumberNumerals; ground: '0' | '1' | '2'; name: Bi }[] = [
  { numerals: 'arab', ground: '2', name: { ar: 'أرقام عربية مشرقية', en: 'Arabic-Indic digits' } },
  { numerals: 'arabext', ground: '0', name: { ar: 'أرقام فارسية وأردية', en: 'Persian and Urdu digits' } },
  { numerals: 'latn', ground: '1', name: { ar: 'أرقام لاتينية', en: 'Latin digits' } },
]

export function ThreeWays({ value, canonical }: { value: DecimalInput | null; canonical: string | null }) {
  const { t } = useSite()
  const stored = canonical ?? t({ ar: 'لا قيمة', en: 'No value' })
  const shown = WAYS.map((w) => ({ ...w, text: value === null ? '—' : formatNumber(value, { numerals: w.numerals }) }))
  // One size for all four lines, from the longest of them, so a long amount still fits.
  const longest = Math.max(7, stored.length, ...shown.map((x) => x.text.length))
  return (
    <section className="hzs-ways3" aria-label={t({ ar: 'المبلغ نفسه بثلاث كتابات', en: 'The same amount written three ways' })} style={{ '--chars': longest } as React.CSSProperties}>
      {shown.map((w, i) => (
        <div key={w.numerals} className="hzs-way" data-ground={w.ground} style={{ '--i': i } as React.CSSProperties}>
          <p><T text={w.name} /></p>
          <bdi dir="ltr" data-verbatim="">{w.text}</bdi>
        </div>
      ))}
      <div className="hzs-way" data-stored="" style={{ '--i': 3 } as React.CSSProperties}>
        <p><T text={{ ar: 'القيمة المخزّنة واحدة', en: 'One stored value' }} /></p>
        <bdi data-canonical={canonical ?? 'null'} data-verbatim="">{stored}</bdi>
      </div>
    </section>
  )
}
