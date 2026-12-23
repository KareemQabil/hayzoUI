import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export default async function Page({ searchParams }: { searchParams: { page?: string } }) {
  const page = Number(searchParams.page ?? 1)
  const res = await fetch(`https://example.test/api/invoices?page=${page}`)
  const data: { invoices: { id: string; amount: number; dueDate: string }[]; total: number } = await res.json()

  return (
    <main className="ps-4 text-start">
      <h1 className="text-2xl leading-tight">الفواتير</h1>
      <p dir="rtl">{data.total} فواتير</p>
      <ul>
        {data.invoices.map((inv) => (
          <li key={inv.id}>
            {new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium' }).format(new Date(inv.dueDate))}
            {' — '}
            {inv.amount.toLocaleString('ar-EG')}
          </li>
        ))}
      </ul>
      <Link href={`/?page=${page + 1}`} className="inline-flex items-center gap-1">
        التالي <ArrowRight className="size-4" />
      </Link>
    </main>
  )
}
