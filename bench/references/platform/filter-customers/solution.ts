export interface Customer {
  id: number
  name: string
}

function key(text: string): string {
  return text
    .replace(/[\ufb50-\ufdff\ufe70-\ufefc]+/g, (shapes) => shapes.normalize('NFKC'))
    .normalize('NFD')
    .replace(/[\p{Mn}\u0640]/gu, '')
    .replace(/[\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/[ٱ]/g, 'ا')
    .replace(/[ىی]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function filterCustomers(customers: Customer[], query: string): Customer[] {
  const wanted = key(query)
  return customers.filter((c) => {
    const name = key(c.name)
    return name.includes(wanted) || name.replace(/ /g, '').includes(wanted.replace(/ /g, ''))
  })
}
