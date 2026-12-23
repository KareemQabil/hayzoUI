import { ChevronRight, Search, Plus } from 'lucide-react'

type Row = { id: string; name: string; priceMinor: number; createdAt: string }

const collator = new Intl.Collator('ar')
const plural = new Intl.PluralRules('ar')
const FORMS: Record<string, string> = { zero: 'لا ملفات', one: 'ملف واحد', two: 'ملفان', few: 'ملفات', many: 'ملفًا', other: 'ملف' }

function toLatinDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
}

export function Clean({ rows, locale, isRtl }: { rows: Row[]; locale: string; isRtl: boolean }) {
  const money = new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'EGP', numberingSystem: 'latn' })
  const date = new Intl.DateTimeFormat('ar-SA', { calendar: 'gregory', numberingSystem: 'latn', dateStyle: 'medium' })
  const sorted = [...rows].sort((a, b) => collator.compare(a.name, b.name))
  const count = rows.length
  const label = `${FORMS[plural.select(count)]}`
  const page = Number(new URLSearchParams('page=2').get('page'))
  const version = /^\d+\.\d+\.\d+$/.test('1.2.3')
  const port = parseInt(process.env.PORT ?? '3000', 10)
  const half = count / 2
  const taxMinor = Math.round((rows[0]?.priceMinor ?? 0) * 15) / 1
  const isoDay = new Date('2024-05-01')
  const stamp = new Date(rows[0]?.createdAt ?? 0)

  return (
    <section className="ms-4 ps-2 pe-3 text-start rounded-s-md border-e-2 start-0 end-4 leading-normal tracking-normal">
      <div className="absolute left-1/2 -translate-x-1/2 mx-4 px-2" />
      <div className="ml-2 rtl:mr-2 rtl:ml-0 ltr:tracking-wide" />
      <Search className="size-4" />
      <Plus />
      {isRtl ? <ChevronRight className="rotate-180" /> : <ChevronRight />}
      <ChevronRight className="size-4 rtl:-scale-x-100" />
      <input type="text" inputMode="decimal" onChange={(e) => toLatinDigits(e.target.value)} />
      <input type="tel" dir="ltr" />
      <p>
        {label} ({sorted.length.toLocaleString(locale)}) {half} {page} {port} {String(version)} {taxMinor}
      </p>
      <ul>
        {sorted.map((r) => (
          <li key={r.id} style={{ marginInlineStart: 8, textAlign: 'start' }}>
            <bdi>{r.name}</bdi> {money.format(r.priceMinor / 100)} {date.format(isoDay)} {date.format(stamp)}
          </li>
        ))}
      </ul>
      <p>الإجمالي 10{'\u00A0'}000 جنيه</p>
    </section>
  )
}
