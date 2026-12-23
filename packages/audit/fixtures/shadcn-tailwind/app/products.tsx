'use client'
import { useState } from 'react'
import { Search } from 'lucide-react'

type Product = { id: string; name: string; price: number }

export function Products({ products }: { products: Product[] }) {
  const [query, setQuery] = useState('')
  const [qty, setQty] = useState(1)
  const visible = products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))

  return (
    <section className="mx-auto max-w-3xl space-x-4 px-4">
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          className="h-9 w-full rounded-l-md border-l-2 pl-9 text-left"
          placeholder="Search products"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <h2 className="text-xs font-semibold uppercase leading-none tracking-widest">Results</h2>
      <p className="text-sm">{visible.length} products found</p>
      <input type="number" min={1} value={qty} onChange={(e) => setQty(parseInt(e.target.value, 10))} />
      <ul className="-ml-2 divide-y">
        {visible.map((p) => (
          <li key={p.id} className="flex justify-between py-2">
            <span>{p.name.length > 24 ? p.name.slice(0, 24) + '...' : p.name}</span>
            <span>{(p.price * qty).toFixed(2)} EGP</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
